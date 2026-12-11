// 封装与 GitHub Gist 的交互：
// - 读：匿名 GET，无需 token（走 gist.files[].raw_url 更省配额）
// - 写：PATCH /gists/:id，需要在请求头带 Authorization: token <PAT>
// - 统一错误处理：尽量返回清晰的错误信息（含 HTTP 状态码与 GitHub 的 message）
// - 工具方法：slug 生成、时间戳、Front Matter 组装
// - Mock 数据：本地测试时使用，避免频繁请求 API
// 安全注意：不要在源码里硬编码 token，管理页会让用户粘贴 PAT 到 localStorage。
import { CONFIG } from './config.js';
import { t } from './i18n.js';
import {
  getIndexCache,
  setIndexCache,
  getPostCache,
  setPostCache,
  touchPostCache,
  invalidateIndexCache,
  deletePostCache,
  reconcilePostCaches,
  notifyCacheChanged,
  watchCacheChanges
} from './cache.js';

const API_BASE = 'https://api.github.com';

// Gist 响应会话内缓存：减少 GET /gists/:id 的重复请求与匿名限流压力
const GIST_CACHE_TTL = 60 * 1000; // 60 秒
let gistCache = null;
let gistCacheTime = 0;

function setGistCache(gist) {
  gistCache = gist;
  gistCacheTime = Date.now();
}

function rawUrl(filename) {
  return `https://gist.githubusercontent.com/${encodeURIComponent(CONFIG.OWNER)}/${encodeURIComponent(CONFIG.GIST_ID)}/raw/${encodeURIComponent(filename)}`;
}

function freshFetchOptions(nocache = false) {
  return nocache ? { cache: 'no-store', headers: { pragma: 'no-cache' } } : {};
}

// Mock 数据开关 - 设置为 true 时使用本地模拟数据
export const USE_MOCK_DATA = false;

// Mock 数据定义
const MOCK_DATA = {
  index: {
    posts: [
      {
        title: "Hello World",
        slug: "hello-world",
        filename: "2025-01-01--hello-world.md",
        tags: ["intro", "test"],
        summary: "这是我的第一篇博客文章",
        created_at: "2025-01-01T00:00:00Z",
        updated_at: "2025-01-01T00:00:00Z",
        status: "published"
      },
      {
        title: "测试文章二",
        slug: "test-post-2",
        filename: "2025-01-02--test-post-2.md",
        tags: ["test", "demo"],
        summary: "这是第二篇测试文章",
        created_at: "2025-01-02T00:00:00Z",
        updated_at: "2025-01-02T00:00:00Z",
        status: "published"
      },
      {
        title: "关于博客",
        slug: "about-this-blog",
        filename: "2025-01-03--about-this-blog.md",
        tags: ["about", "blog"],
        summary: "介绍这个博客的搭建过程和使用方法",
        created_at: "2025-01-03T00:00:00Z",
        updated_at: "2025-01-03T00:00:00Z",
        status: "published"
      }
    ]
  },
  posts: {
    "2025-01-01--hello-world.md": "---\ntitle: Hello World\nslug: hello-world\ntags: [intro, test]\nsummary: 这是我的第一篇博客文章\ncreated_at: 2025-01-01T00:00:00Z\nupdated_at: 2025-01-01T00:00:00Z\nstatus: published\n---\n\n# Hello World\n\n欢迎来到我的博客！这是我的第一篇文章。",
    "2025-01-02--test-post-2.md": "---\ntitle: 测试文章二\nslug: test-post-2\ntags: [test, demo]\nsummary: 这是第二篇测试文章\ncreated_at: 2025-01-02T00:00:00Z\nupdated_at: 2025-01-02T00:00:00Z\nstatus: published\n---\n\n# 测试文章二\n\n这是第二篇用于测试的文章内容。",
    "2025-01-03--about-this-blog.md": "---\ntitle: 关于博客\nslug: about-this-blog\ntags: [about, blog]\nsummary: 介绍这个博客的搭建过程和使用方法\ncreated_at: 2025-01-03T00:00:00Z\nupdated_at: 2025-01-03T00:00:00Z\nstatus: published\n---\n\n# 关于这个博客\n\n这个博客是使用 GitHub Gist 搭建的静态博客系统..."
  }
};

/** 从 localStorage 取出 PAT，拼装成 Authorization 头 */
function authHeaders() {
  const pat = localStorage.getItem('gh_pat') || '';
  return pat ? { 'Authorization': `token ${pat}` } : {};
}

/** 将 fetch 错误转换为更友好的 Error（含状态码与响应体） */
async function asJSONorText(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return text; }
}
async function ensureOK(res) {
  if (!res.ok) {
    const body = await asJSONorText(res);
    const msg = typeof body === 'string' ? body : (body.message || JSON.stringify(body));
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }
  return res;
}

/** GET JSON，自动附带 Accept 头 */
async function fetchJSON(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'Accept': 'application/vnd.github+json',
      ...(opts.headers || {}),
    }
  });
  await ensureOK(res);
  return res.json();
}

/** GET 文本，通常用来拿 gist.files[].raw_url 的 Markdown 内容 */
async function fetchText(url, opts = {}) {
  const res = await fetch(url, opts);
  await ensureOK(res);
  return res.text();
}

/** GET raw JSON：fetch + ensureOK + parse，用于 raw_url 的 index.json */
async function fetchRawJSON(url, nocache = false) {
  const res = await fetch(url, freshFetchOptions(nocache));
  await ensureOK(res);
  return res.json();
}

async function fetchFreshIndex(nocache = false) {
  return fetchRawJSON(rawUrl('index.json'), nocache);
}

async function fetchFreshPost(filename) {
  return fetchText(rawUrl(filename), freshFetchOptions());
}

/** 写入前或手动刷新使用：绕过阅读缓存，直接读取最新索引 */
export async function fetchLatestIndex() {
  const cache = await getIndexCache(CONFIG.GIST_ID);
  const index = await fetchFreshIndex(true);
  await reconcilePostCaches(CONFIG.GIST_ID, cache?.index, index);
  await setIndexCache(CONFIG.GIST_ID, index);
  return index;
}

/** 阅读入口：有效缓存直接返回；过期或缺失时联网，网络失败则回退可用缓存并标记 */
async function loadIndex({ staleIfError = true } = {}) {
  const cached = await getIndexCache(CONFIG.GIST_ID);
  if (cached && !cached.expired) return { index: cached.index, stale: false };
  try {
    const index = await fetchFreshIndex();
    await reconcilePostCaches(CONFIG.GIST_ID, cached?.index, index);
    await setIndexCache(CONFIG.GIST_ID, index);
    return { index, stale: false };
  } catch (error) {
    if (staleIfError && cached?.index) return { index: cached.index, stale: true };
    throw error;
  }
}

/** 阅读入口：正文版本和 TTL 均有效才命中；否则联网，网络失败可显示最近副本 */
async function loadPost(post, { staleIfError = true } = {}) {
  const cached = await getPostCache(CONFIG.GIST_ID, post.filename);
  const versionMatches = cached && (cached.updatedAt || '') === (post.updated_at || '');
  if (cached && !cached.expired && versionMatches) {
    await touchPostCache(CONFIG.GIST_ID, post.filename);
    return { content: cached.content, stale: false };
  }
  try {
    const content = await fetchFreshPost(post.filename);
    await setPostCache(CONFIG.GIST_ID, post.filename, content, post.updated_at);
    return { content, stale: false };
  } catch (error) {
    if (staleIfError && cached?.content) return { content: cached.content, stale: true };
    throw error;
  }
}

export const Gist = {
  /** 拉取 Gist 的完整结构（含 files 列表与 raw_url） */
  async getGist() {
    if (USE_MOCK_DATA) {
      // 返回模拟的 gist 结构
      return {
        id: CONFIG.GIST_ID,
        description: 'blog data',
        files: {
          'index.json': {
            filename: 'index.json',
            raw_url: 'mock-url/index.json'
          },
          ...Object.keys(MOCK_DATA.posts).reduce((acc, filename) => {
            acc[filename] = {
              filename: filename,
              raw_url: `mock-url/${filename}`
            };
            return acc;
          }, {})
        }
      };
    }
    const now = Date.now();
    if (gistCache && now - gistCacheTime < GIST_CACHE_TTL) return gistCache;
    const gist = await fetchJSON(`${API_BASE}/gists/${CONFIG.GIST_ID}`);
    setGistCache(gist);
    return gist;
  },

  /** 阅读入口：索引缓存有效时零网络请求，失效时联网并允许旧索引回退 */
  async getIndexSnapshot() {
    return loadIndex();
  },

  /** 阅读入口：正文版本和 TTL 均有效才命中；否则联网并允许旧正文回退 */
  async getArticleContent(post) {
    return loadPost(post);
  },

  /** 读取 index.json 的内容（优先用 raw_url 减少 API 配额消耗） */
  async getIndex(options = {}) {
    if (USE_MOCK_DATA) {
      return MOCK_DATA.index;
    }
    if (options.force) return fetchLatestIndex();
    return (await loadIndex()).index;
  },

  /** 根据文件名读取 Markdown 原文 */
  async getPostFile(filename, post = null) {
    if (USE_MOCK_DATA) {
      if (!MOCK_DATA.posts[filename]) {
        throw new Error(t('errors.postFileMissing', { filename }));
      }
      return MOCK_DATA.posts[filename];
    }
    const meta = post || (await this.getIndex()).posts?.find(item => item.filename === filename);
    if (!meta) throw new Error(t('errors.postFileMissing', { filename }));
    return (await loadPost(meta)).content;
  },

  /**
   * 新建/更新一篇文章：
   * - 写入（或覆盖）对应的 .md 文件
   * - 同时把 index.json 用 indexUpdater(index) 变换后回写
   */
  async upsertPost({ filename, markdown, indexUpdater, gist = null }) {
    if (USE_MOCK_DATA) {
      // 更新模拟数据
      MOCK_DATA.posts[filename] = markdown;
      const newIndex = indexUpdater(MOCK_DATA.index);
      MOCK_DATA.index = newIndex;

      // 返回模拟的响应
      return {
        id: CONFIG.GIST_ID,
        description: 'blog data',
        files: {
          'index.json': {
            filename: 'index.json'
          },
          [filename]: {
            filename: filename
          }
        }
      };
    }
    gist = gist || await this.getGist();
    const idxFile = gist.files['index.json'];
    if (!idxFile) throw new Error(t('errors.indexMissing'));

    const currentIndex = await fetchLatestIndex();
    const newIndex = indexUpdater(currentIndex);

    const body = {
      description: gist.description || 'blog data',
      files: {
        [filename]: { content: markdown },
        'index.json': { content: JSON.stringify(newIndex, null, 2) }
      }
    };

    const res = await fetch(`${API_BASE}/gists/${CONFIG.GIST_ID}`, {
      method: 'PATCH',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: JSON.stringify(body)
    });
    await ensureOK(res);
    setGistCache(await res.json());
    await invalidateIndexCache(CONFIG.GIST_ID);
    await deletePostCache(CONFIG.GIST_ID, filename);
    notifyCacheChanged();
    return gistCache;
  },

  /**
   * 删除一篇文章：
   * - 在 PATCH body.files 中把该文件名设为 null
   * - 同时把 index.json 按 indexUpdater(index) 变换后回写
   */
  async deletePost({ filename, indexUpdater, gist = null }) {
    if (USE_MOCK_DATA) {
      // 删除模拟数据
      delete MOCK_DATA.posts[filename];
      const newIndex = indexUpdater(MOCK_DATA.index);
      MOCK_DATA.index = newIndex;

      // 返回模拟的响应
      return {
        id: CONFIG.GIST_ID,
        description: 'blog data',
        files: {
          'index.json': {
            filename: 'index.json'
          }
        }
      };
    }
    gist = gist || await this.getGist();
    const idxFile = gist.files['index.json'];
    if (!idxFile) throw new Error(t('errors.indexMissing'));

    const currentIndex = await fetchLatestIndex();
    const newIndex = indexUpdater(currentIndex);

    const body = {
      files: {
        [filename]: null, // 表示删除该文件
        'index.json': { content: JSON.stringify(newIndex, null, 2) }
      }
    };

    const res = await fetch(`${API_BASE}/gists/${CONFIG.GIST_ID}`, {
      method: 'PATCH',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: JSON.stringify(body)
    });
    await ensureOK(res);
    setGistCache(await res.json());
    await invalidateIndexCache(CONFIG.GIST_ID);
    await deletePostCache(CONFIG.GIST_ID, filename);
    notifyCacheChanged();
    return gistCache;
  }
};

watchCacheChanges(() => invalidateIndexCache(CONFIG.GIST_ID));

/** 小工具集合：slug 化、ISO 时间、文件名、Front Matter 组装 */
export const Util = {
  /**
   * 将标题转为 URL 友好的 slug：
   * - 小写
   * - 去除无关符号（保留中文、英文、数字、空格、连字符）
   * - 空白替换为连字符
   * - 合并重复连字符
   */
  slugify(title) {
    return title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  },

  /** 新文章的永久 ID：毫秒时间戳 Base36；同一毫秒冲突时顺延 1ms，保证短且唯一 */
  newPostId(isTaken = () => false) {
    let stamp = Date.now();
    let id = stamp.toString(36);
    while (isTaken(id)) {
      stamp += 1;
      id = stamp.toString(36);
    }
    return id;
  },

  /** 当前时间的 ISO 字符串（用于 created_at/updated_at） */
  nowISO() {
    return new Date().toISOString();
  },

  /** 生成详情链接：新文章以 ID 定位，旧文章暂按原 slug 定位 */
  postUrl(post) {
    const lang = new URL(location.href).searchParams.get('lang');
    if (!post.id) {
      const legacy = new URLSearchParams({ slug: post.slug || '' });
      if (lang) legacy.set('lang', lang);
      return `post.html?${legacy}`;
    }
    const params = new URLSearchParams({ id: post.id });
    if (post.slug) params.set('slug', post.slug);
    if (lang) params.set('lang', lang);
    return `post.html?${params}`;
  },

  /** 以 UTC 日期 + 永久 ID 生成新文件名（旧文章保留原文件名） */
  buildFilename(dateISO, id) {
    const d = new Date(dateISO);
    const pad = n => n.toString().padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    const mm = pad(d.getUTCMonth() + 1);
    const dd = pad(d.getUTCDate());
    return `${yyyy}-${mm}-${dd}--${id}.md`;
  },

  /**
   * 生成包含 YAML Front Matter 的 Markdown：
   * - 冗余保存文章元信息，便于迁移/导出
   * - 主元数据仍以 index.json 为准
   */
  buildFrontMatter(meta) {
    const yaml = [
      '---',
      `title: ${meta.title}`,
      ...(meta.id ? [`id: ${meta.id}`] : []),
      `slug: ${meta.slug}`,
      `tags: [${(meta.tags || []).join(', ')}]`,
      `summary: ${meta.summary || ''}`,
      `created_at: ${meta.created_at}`,
      `updated_at: ${meta.updated_at}`,
      `status: ${meta.status || 'published'}`,
      '---',
      ''
    ].join('\n');
    return yaml + (meta.body || '');
  }
};

