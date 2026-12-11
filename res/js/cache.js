// 文章缓存模块 - 使用 IndexedDB 存储
// 目标：首次未命中时请求网络，成功后写入缓存；缓存有效时直接显示，不在每次打开时后台请求
// 索引有效期 5 分钟，正文有效期 24 小时；正文最多 20 篇且总量不超过约 5 MB，淘汰最久未使用的条目

const CACHE_DB_NAME = 'gist-blog-cache';
const CACHE_DB_VERSION = 1;
const INDEX_STORE = 'index';
const POST_STORE = 'posts';

const INDEX_TTL = 5 * 60 * 1000; // 5 分钟
const POST_TTL = 24 * 60 * 60 * 1000; // 24 小时
const MAX_POSTS = 20;
const MAX_TOTAL_SIZE = 5 * 1024 * 1024; // 5 MB

let dbPromise = null;

/** 初始化 IndexedDB */
function initDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(INDEX_STORE)) {
        const indexStore = db.createObjectStore(INDEX_STORE, { keyPath: 'gistId' });
        indexStore.createIndex('cachedAt', 'cachedAt');
      }
      if (!db.objectStoreNames.contains(POST_STORE)) {
        const postStore = db.createObjectStore(POST_STORE, { keyPath: 'key' });
        postStore.createIndex('gistId', 'gistId');
        postStore.createIndex('lastUsed', 'lastUsed');
        postStore.createIndex('cachedAt', 'cachedAt');
      }
    };
  });
  return dbPromise;
}

/** 计算字符串大致字节数 */
function getByteSize(str) {
  return new Blob([str]).size;
}

/** 检查存储是否可用 */
async function isStorageAvailable() {
  try {
    await initDB();
    return true;
  } catch {
    return false;
  }
}

/** 获取索引缓存 */
export async function getIndexCache(gistId) {
  if (!(await isStorageAvailable())) return null;
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INDEX_STORE, 'readonly');
    const store = tx.objectStore(INDEX_STORE);
    const request = store.get(gistId);
    request.onsuccess = () => {
      const data = request.result;
      if (!data) return resolve(null);
      const now = Date.now();
      if (now - data.cachedAt > INDEX_TTL) {
        // 索引过期，标记为需刷新但仍返回数据供离线使用
        resolve({ ...data, expired: true });
      } else {
        resolve(data);
      }
    };
    request.onerror = () => reject(request.error);
  });
}

/** 设置索引缓存 */
export async function setIndexCache(gistId, indexData) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  const data = {
    gistId,
    index: indexData,
    cachedAt: Date.now()
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INDEX_STORE, 'readwrite');
    const store = tx.objectStore(INDEX_STORE);
    const request = store.put(data);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** 使索引缓存失效 */
export async function invalidateIndexCache(gistId) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INDEX_STORE, 'readwrite');
    const store = tx.objectStore(INDEX_STORE);
    const request = store.delete(gistId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** 获取正文缓存 */
export async function getPostCache(gistId, filename) {
  if (!(await isStorageAvailable())) return null;
  const db = await initDB();
  const key = gistId + ':' + filename;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readonly');
    const store = tx.objectStore(POST_STORE);
    const request = store.get(key);
    request.onsuccess = () => {
      const data = request.result;
      if (!data) return resolve(null);
      const now = Date.now();
      if (now - data.cachedAt > POST_TTL) {
        // 正文过期，标记为需刷新但仍返回数据供离线使用
        resolve({ ...data, expired: true });
      } else {
        // 更新最后使用时间（LRU）
        updatePostLastUsed(key, now);
        resolve(data);
      }
    };
    request.onerror = () => reject(request.error);
  });
}

/** 更新正文最后使用时间 */
async function updatePostLastUsed(key, lastUsed) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const getRequest = store.get(key);
    getRequest.onsuccess = () => {
      const data = getRequest.result;
      if (data) {
        data.lastUsed = lastUsed;
        const putRequest = store.put(data);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => reject(putRequest.error);
      } else {
        resolve();
      }
    };
    getRequest.onerror = () => reject(getRequest.error);
  });
}

/** 设置正文缓存 */
export async function setPostCache(gistId, filename, content, updatedAt) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  const key = gistId + ':' + filename;
  const size = getByteSize(content);
  const now = Date.now();
  const data = {
    key,
    gistId,
    filename,
    content,
    updatedAt, // 来自 index.json 的 updated_at，用于版本比对
    size,
    cachedAt: now,
    lastUsed: now
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const request = store.put(data);
    request.onsuccess = () => {
      // 写入后检查是否需要淘汰
      evictIfNeeded();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

/** 删除正文缓存 */
export async function deletePostCache(gistId, filename) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  const key = gistId + ':' + filename;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const request = store.delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** 淘汰策略：超过数量或大小限制时，移除最久未使用的条目 */
async function evictIfNeeded() {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const index = store.index('lastUsed');
    const countRequest = store.count();
    const sizeRequest = store.getAll();
    countRequest.onsuccess = () => {
      const count = countRequest.result;
      sizeRequest.onsuccess = () => {
        const all = sizeRequest.result;
        const totalSize = all.reduce((sum, item) => sum + (item.size || 0), 0);
        if (count > MAX_POSTS || totalSize > MAX_TOTAL_SIZE) {
          // 按 lastUsed 升序（最旧在前），移除多余项
          const sorted = [...all].sort((a, b) => (a.lastUsed || 0) - (b.lastUsed || 0));
          const toRemove = count > MAX_POSTS ? count - MAX_POSTS : sorted.length;
          let removed = 0;
          let removedSize = 0;
          for (const item of sorted) {
            if (count - removed <= MAX_POSTS && totalSize - removedSize <= MAX_TOTAL_SIZE) break;
            store.delete(item.key);
            removed++;
            removedSize += item.size || 0;
          }
        }
        resolve();
      };
      sizeRequest.onerror = () => reject(sizeRequest.error);
    };
    countRequest.onerror = () => reject(countRequest.error);
  });
}

/** 使指定 Gist 的所有正文缓存失效（用于索引过期后刷新） */
export async function invalidatePostCachesByGist(gistId) {
  if (!(await isStorageAvailable())) return;
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(POST_STORE, 'readwrite');
    const store = tx.objectStore(POST_STORE);
    const index = store.index('gistId');
    const request = index.getAllKeys(gistId);
    request.onsuccess = () => {
      const keys = request.result;
      for (const key of keys) {
        store.delete(key);
      }
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

/** 后台刷新索引：比对 updated_at，版本变化则重新获取正文，文章已删除则清除旧副本 */
export async function refreshIndexIfNeeded(gistId, fetchIndexFn, fetchPostFn) {
  const cached = await getIndexCache(gistId);
  if (!cached || !cached.expired) return cached?.index || null;

  try {
    const freshIndex = await fetchIndexFn();
    await setIndexCache(gistId, freshIndex);

    // 比对 posts 列表，处理版本变化和删除
    const oldPosts = new Map((cached.index?.posts || []).map(p => [p.filename, p]));
    const newPosts = new Map((freshIndex.posts || []).map(p => [p.filename, p]));

    // 检查每个新/更新的文章
    for (const [filename, post] of newPosts) {
      const oldPost = oldPosts.get(filename);
      if (!oldPost || oldPost.updated_at !== post.updated_at) {
        // 版本变化或新文章，重新获取正文
        const content = await fetchPostFn(filename);
        await setPostCache(gistId, filename, content, post.updated_at);
      }
    }

    // 检查被删除的文章
    for (const [filename] of oldPosts) {
      if (!newPosts.has(filename)) {
        await deletePostCache(gistId, filename);
      }
    }

    return freshIndex;
  } catch (error) {
    console.warn('后台刷新索引失败:', error);
    // 网络失败但有可用副本时，返回旧数据
    return cached.index || null;
  }
}
