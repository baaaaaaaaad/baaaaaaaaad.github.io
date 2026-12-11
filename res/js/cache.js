// 文章缓存模块 - 使用 IndexedDB 存储
// 阅读有效时直接显示缓存；索引或正文版本变化时才联网；管理页写入使用独立的最新数据读取。
// 索引有效期 5 分钟，正文有效期 24 小时；正文最多 20 篇且总量不超过约 5 MB，淘汰最久未使用的条目。

const CACHE_DB_NAME = 'gist-blog-cache';
const CACHE_DB_VERSION = 2;
const INDEX_STORE = 'index';
const POST_STORE = 'posts';

export const INDEX_TTL = 5 * 60 * 1000;
export const POST_TTL = 24 * 60 * 60 * 1000;
export const MAX_POSTS = 20;
export const MAX_TOTAL_SIZE = 5 * 1024 * 1024;

let dbPromise = null;

async function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(INDEX_STORE)) db.createObjectStore(INDEX_STORE, { keyPath: 'gistId' });
      if (!db.objectStoreNames.contains(POST_STORE)) {
        const store = db.createObjectStore(POST_STORE, { keyPath: 'key' });
        store.createIndex('gistId', 'gistId');
        store.createIndex('lastUsed', 'lastUsed');
      }
    };
  });
}

async function getDatabase() {
  if (!dbPromise) dbPromise = openDatabase().catch(error => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

async function getOptionalDatabase() {
  try {
    return await getDatabase();
  } catch {
    return null;
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

function getByteSize(str) {
  return new Blob([str]).size;
}

function postKey(gistId, filename) {
  return `${gistId}:${filename}`;
}

/** 返回索引缓存及有效性标记；不主动刷新网络内容 */
export async function getIndexCache(gistId) {
  const db = await getOptionalDatabase();
  if (!db) return null;
  try {
    const tx = db.transaction(INDEX_STORE, 'readonly');
    const data = await requestResult(tx.objectStore(INDEX_STORE).get(gistId));
    return data ? { ...data, expired: Date.now() - data.cachedAt > INDEX_TTL } : null;
  } catch {
    return null;
  }
}

export async function setIndexCache(gistId, index, rawUrl = '') {
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(INDEX_STORE, 'readwrite');
    tx.objectStore(INDEX_STORE).put({ gistId, index, rawUrl, cachedAt: Date.now() });
    await transactionDone(tx);
  } catch {
    // 缓存不可用时继续在线阅读。
  }
}

export async function invalidateIndexCache(gistId) {
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(INDEX_STORE, 'readwrite');
    tx.objectStore(INDEX_STORE).delete(gistId);
    await transactionDone(tx);
  } catch {
    // 失效失败不应把成功的远端写入报告成失败。
  }
}

export async function getPostCache(gistId, filename) {
  const db = await getOptionalDatabase();
  if (!db) return null;
  try {
    const tx = db.transaction(POST_STORE, 'readonly');
    const data = await requestResult(tx.objectStore(POST_STORE).get(postKey(gistId, filename)));
    return data ? { ...data, expired: Date.now() - data.cachedAt > POST_TTL } : null;
  } catch {
    return null;
  }
}

export async function setPostCache(gistId, filename, content, updatedAt) {
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const now = Date.now();
    const tx = db.transaction(POST_STORE, 'readwrite');
    tx.objectStore(POST_STORE).put({
      key: postKey(gistId, filename),
      gistId,
      filename,
      content,
      updatedAt: updatedAt || '',
      size: getByteSize(content),
      cachedAt: now,
      lastUsed: now
    });
    await transactionDone(tx);
    await evictIfNeeded(db);
  } catch {
    // 淘汰失败不影响本次已经返回的网络正文。
  }
}

export async function touchPostCache(gistId, filename) {
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const data = await requestResult(store.get(postKey(gistId, filename)));
    if (data) {
      data.lastUsed = Date.now();
      store.put(data);
    }
    await transactionDone(tx);
  } catch {
    // LRU 时间更新失败不影响正文显示。
  }
}

export async function deletePostCache(gistId, filename) {
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(POST_STORE, 'readwrite');
    tx.objectStore(POST_STORE).delete(postKey(gistId, filename));
    await transactionDone(tx);
  } catch {
    // 删除缓存失败不应把成功的远端删除报告成失败。
  }
}

/** 按 lastUsed 淘汰最久未使用的条目，直到数量和大小都回到限额内 */
async function evictIfNeeded(db) {
  const tx = db.transaction(POST_STORE, 'readwrite');
  const store = tx.objectStore(POST_STORE);
  const all = await requestResult(store.getAll());
  const sorted = all.sort((a, b) => (a.lastUsed || 0) - (b.lastUsed || 0));
  let count = sorted.length;
  let totalSize = sorted.reduce((sum, item) => sum + (item.size || 0), 0);
  for (const item of sorted) {
    if (count <= MAX_POSTS && totalSize <= MAX_TOTAL_SIZE) break;
    store.delete(item.key);
    count--;
    totalSize -= item.size || 0;
  }
  await transactionDone(tx);
}

/** 索引变化后清除已删除文章的正文，并让版本变化的正文在下次打开时重新获取 */
export async function reconcilePostCaches(gistId, oldIndex, newIndex) {
  const oldPosts = new Map((oldIndex?.posts || []).map(post => [post.filename, post]));
  const newPosts = new Map((newIndex?.posts || []).map(post => [post.filename, post]));
  const db = await getOptionalDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const keys = await requestResult(store.index('gistId').getAllKeys(gistId));
    for (const key of keys) {
      const filename = String(key).slice(gistId.length + 1);
      const post = newPosts.get(filename);
      if (!post || post.updated_at !== oldPosts.get(filename)?.updated_at) store.delete(key);
    }
    await transactionDone(tx);
  } catch {
    // 索引与正文缓存不一致时仍可将新索引写入缓存。
  }
}

/** 广播本地写入结果，让同一浏览器的其他标签页立即失效索引缓存 */
export function notifyCacheChanged() {
  try {
    localStorage.setItem('cacheInvalidationAt', String(Date.now()));
  } catch {
    // localStorage 不可用时退化为 BroadcastChannel。
  }
  try {
    const channel = new BroadcastChannel('gist-blog-cache');
    channel.postMessage('invalidate');
    channel.close();
  } catch {
    // 不支持 BroadcastChannel 时保持当前标签页行为。
  }
}

export function watchCacheChanges(onChange) {
  const local = event => {
    if (event.key === 'cacheInvalidationAt') onChange();
  };
  window.addEventListener('storage', local);
  try {
    const channel = new BroadcastChannel('gist-blog-cache');
    channel.onmessage = () => onChange();
  } catch {
    // 不支持 BroadcastChannel 时只监听 storage 事件。
  }
}
