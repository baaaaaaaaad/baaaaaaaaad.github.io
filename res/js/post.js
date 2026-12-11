// 文章详情页逻辑：
// 1) 通过 URL ?id=... 找到对应文章（未迁移的旧文章暂兼容 ?slug=...）
// 2) 读取对应 Markdown 文件（通过 Gist raw_url）
// 3) 移除 Front Matter，提取正文
// 4) 使用 marked + DOMPurify 渲染安全的 HTML
import { Gist, Util } from './gist.js';
import { setupThemeToggle } from './theme.js';
import { renderNav } from './nav.js';
import { initI18n, t, getLang, getLocale, getGiscusLang } from './i18n.js';

const GISCUS_ORIGIN = 'https://giscus.app';

await initI18n();
renderNav('post');

/** 返回首页文章列表，保留当前界面语言 */
function goBackToList() {
  const params = new URLSearchParams({ view: 'article', lang: getLang() });
  location.href = `index.html?${params}`;
}

/** 存在时跳转到 #prev-post / #next-post 链接，返回是否成功 */
function gotoAdjacentPost(selector) {
  const el = document.querySelector(selector);
  if (!el || el.hidden || !el.href) return false;
  location.href = el.href;
  return true;
}

function setupBackButton() {
  const btn = document.querySelector('#back-button');
  if (btn) btn.addEventListener('click', goBackToList);
  // 上方向键 / Esc / 左方向键（无上一篇时）与返回按钮等效；
  // 左方向键跳上一篇，右方向键跳下一篇（无下一篇时不动作）
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'Escape' || event.key === 'ArrowUp') {
      event.preventDefault();
      goBackToList();
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (!gotoAdjacentPost('#prev-post')) goBackToList();
      return;
    }
    if (event.key === 'ArrowRight') {
      if (gotoAdjacentPost('#next-post')) event.preventDefault();
    }
  });
}

setupBackButton();

/** 读取 URL 查询参数 */
function getQuery(name) {
  const u = new URL(location.href);
  return u.searchParams.get(name) || '';
}

/** 移除开头的 YAML Front Matter，只保留正文 */
function stripFrontMatter(md) {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

/** 处理正文开头的 H1：与标题重复时移除，否则降级为 H2，避免一页两个 H1 */
function normalizeLeadingTitle(body, title) {
  const match = body.match(/^(\s*)#\s+(.+?)\s*(?:\r?\n|$)/);
  if (!match) return body;
  if (match[2].trim() === title.trim()) {
    return body.slice(match[0].length);
  }
  return body.replace(/^(\s*)#(?=\s)/, '$1##');
}

function getThemeName() {
  const storedTheme = localStorage.getItem('theme');
  if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme;
  return document.body.classList.contains('dark-mode') ? 'dark' : 'light';
}

function syncGiscusTheme(theme = getThemeName()) {
  const iframe = document.querySelector('iframe.giscus-frame');
  iframe?.contentWindow?.postMessage({
    giscus: { setConfig: { theme } }
  }, GISCUS_ORIGIN);
}

function setupGiscusThemeSync() {
  document.addEventListener('theme-change', (event) => {
    syncGiscusTheme(event.detail?.theme || getThemeName());
  });

  const container = document.querySelector('#giscus-container');
  if (!container) return;
  const observer = new MutationObserver(() => {
    const iframe = container.querySelector('iframe.giscus-frame');
    if (!iframe) return;
    iframe.addEventListener('load', () => syncGiscusTheme(), { once: true });
    syncGiscusTheme();
    observer.disconnect();
  });
  observer.observe(container, { childList: true, subtree: true });
}

/** 将 ISO 时间格式化为 YYYY.MM.DD */
function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(getLocale(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(d);
}

/** 统一的错误/空状态展示 */
function showError(title, message) {
  document.title = `${title} - ${t('meta.siteTitle')}`;
  const titleEl = document.querySelector('#post-title');
  if (titleEl) titleEl.textContent = title;

  const metaEl = document.querySelector('#meta');
  if (metaEl) metaEl.textContent = '';

  const contentEl = document.querySelector('#content');
  if (contentEl) {
    contentEl.removeAttribute('aria-busy');
    contentEl.textContent = message;
  }

  const navEl = document.querySelector('#navigation');
  if (navEl) navEl.hidden = true;
  const commentsEl = document.querySelector('#comments');
  if (commentsEl) commentsEl.hidden = true;
}

function showCacheNotice() {
  const notice = document.querySelector('#cache-notice');
  if (!notice) return;
  notice.textContent = t('post.cacheNotice');
  notice.hidden = false;
}

/** 每篇文章由永久 ID 对应一个 Discussion；第三方组件异常不影响正文。 */
function initGiscus(id) {
  const section = document.querySelector('#comments');
  const container = document.querySelector('#giscus-container');
  const error = document.querySelector('#comments-error');
  const titleEl = document.querySelector('#comments-title');
  if (!section || !container) return;

  try {
    const script = document.createElement('script');
    script.src = 'https://giscus.app/client.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    Object.assign(script.dataset, {
      repo: 'baaaaaaaaad/giscus',
      repoId: 'R_kgDOWI51uw',
      category: 'General',
      categoryId: 'DIC_kwDOWI51u84DMzaJ',
      mapping: 'specific',
      term: `post:${id}`,
      strict: '1',
      reactionsEnabled: '1',
      emitMetadata: '0',
      inputPosition: 'bottom',
      theme: getThemeName(),
      lang: getGiscusLang()
    });

    // 完成判定：iframe 触发 load 即恢复标题文案；error 或超时未创建组件则隐藏标题并提示。
    // 加载完成后不再显示标题，评论组件自身承担语义。
    const settle = () => {
      if (titleEl) titleEl.hidden = true;
    };
    const showFailure = () => {
      if (titleEl) titleEl.hidden = true;
      if (error) error.hidden = false;
    };
    script.addEventListener('error', showFailure, { once: true });
    const settleObserver = new MutationObserver(() => {
      const iframe = container.querySelector('iframe.giscus-frame');
      if (!iframe) return;
      iframe.addEventListener('load', settle, { once: true });
      settleObserver.disconnect();
    });
    settleObserver.observe(container, { childList: true });
    const timer = setTimeout(() => {
      if (!container.querySelector('iframe.giscus-frame')) showFailure();
    }, 15000);
    window.addEventListener('pagehide', () => { clearTimeout(timer); settleObserver.disconnect(); }, { once: true });
    container.append(script);
    setupGiscusThemeSync();
    section.hidden = false;
  } catch (err) {
    console.warn('评论组件初始化失败', err);
    if (error) error.hidden = false;
    section.hidden = false;
  }
}

async function main() {
  const contentEl = document.querySelector('#content');
  if (!contentEl) return;

  const id = getQuery('id');
  const slug = getQuery('slug');
  if (!id && !slug) {
    showError(t('post.missingParamTitle'), t('post.missingParamBody'));
    return;
  }

  if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') {
    showError(t('post.loadErrorTitle'), t('post.loadErrorBody'));
    return;
  }

  const { index, stale } = await Gist.getIndexSnapshot();
  if (stale) showCacheNotice();
  const allPosts = index.posts || [];
  const post = id ? allPosts.find(p => p.id === id) : allPosts.find(p => !p.id && p.slug === slug);
  if (!post) {
    showError(t('post.notFoundTitle'), t('post.notFoundBody'));
    return;
  }

  // 仅规范化带 ID 的链接；旧 slug-only 链接不自动映射到同名新文章。
  if (id && slug !== (post.slug || '')) {
    history.replaceState(null, '', Util.postUrl(post));
  }

  const title = post.title || t('post.unnamed');
  document.title = `${title} - ${t('meta.siteTitle')}`;
  const titleEl = document.querySelector('#post-title');
  if (titleEl) titleEl.textContent = title;

  const metaEl = document.querySelector('#meta');
  if (metaEl) {
    metaEl.replaceChildren();
    const dateText = formatDate(post.created_at);
    if (dateText) {
      const time = document.createElement('time');
      time.dateTime = post.created_at || '';
      time.textContent = dateText;
      metaEl.append(time);
    }
    const tags = post.tags || [];
    if (tags.length) {
      if (metaEl.childNodes.length) metaEl.append(' · ');
      metaEl.append(tags.join(', '));
    }
  }

  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute('content', post.summary || t('meta.siteDescription'));

  const result = await Gist.getArticleContent(post);
  const md = result.content;
  if (result.stale) showCacheNotice();
  const body = normalizeLeadingTitle(stripFrontMatter(md), title);
  contentEl.innerHTML = DOMPurify.sanitize(marked.parse(body));
  contentEl.removeAttribute('aria-busy');

  // 评论不参与文章渲染链路；第三方加载失败也不影响正文和导航。
  if (post.id) initGiscus(post.id);

  // 上一篇/下一篇只使用已发布文章，并按创建时间升序排列
  const published = allPosts
    .filter(p => p.status === 'published')
    .sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0));
  const navIndex = published.findIndex(p => p === post);
  const prevPost = navIndex > 0 ? published[navIndex - 1] : null;
  const nextPost = navIndex >= 0 && navIndex < published.length - 1 ? published[navIndex + 1] : null;

  const navEl = document.querySelector('#navigation');
  const prevPostEl = document.querySelector('#prev-post');
  const nextPostEl = document.querySelector('#next-post');

  if (prevPost && prevPostEl) {
    prevPostEl.href = Util.postUrl(prevPost);
    prevPostEl.textContent = `← ${prevPost.title}`;
    prevPostEl.hidden = false;
  }

  if (nextPost && nextPostEl) {
    nextPostEl.href = Util.postUrl(nextPost);
    nextPostEl.textContent = `→ ${nextPost.title}`;
    nextPostEl.hidden = false;
  }

  if (navEl) navEl.hidden = !(prevPost || nextPost);
}

// 顶层 await 可能让 DOMContentLoaded 已经触发，这里同时兜底
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setupThemeToggle(), { once: true });
} else {
  setupThemeToggle();
}

main().catch(err => {
  console.error(err);
  showError(t('post.failTitle'), t('post.failBody'));
});
