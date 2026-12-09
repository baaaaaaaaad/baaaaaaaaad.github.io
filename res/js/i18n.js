const LANGUAGE_KEY = 'lang';
const DEFAULT_LANG = 'zh';

let lang = DEFAULT_LANG;
let messages = {};
let initPromise = null;
let switchAttached = false;
let switching = null;
const messageCache = new Map();

function normalize(value) {
  const v = String(value || '').toLowerCase();
  return v.startsWith('zh') ? 'zh' : v.startsWith('en') ? 'en' : DEFAULT_LANG;
}

function readInitialLang() {
  /** 读取语言优先级：查询参数 > localStorage > 默认中文 */
  const query = new URL(location.href).searchParams.get('lang');
  if (query) {
    // 查询参数优先，同步到 localStorage 以保持一致
    localStorage.setItem(LANGUAGE_KEY, normalize(query));
    return normalize(query);
  }
  const stored = localStorage.getItem(LANGUAGE_KEY);
  if (stored) return normalize(stored);
  return DEFAULT_LANG;
}

async function loadMessages(target) {
  if (messageCache.has(target)) return messageCache.get(target);
  const response = await fetch(`res/lang/${target}.json`);
  if (!response.ok) throw new Error(`Failed to load locale: ${target}`);
  const messages = await response.json();
  messageCache.set(target, messages);
  return messages;
}

function applyStatic(root) {
  // 语言包加载失败时保留 HTML 里的原文，避免用键名覆盖可读文案。
  if (!Object.keys(messages).length) return;
  root.querySelectorAll('[data-i18n]').forEach(el => {
    if (el.tagName === 'TITLE' || el.children.length === 0) {
      el.textContent = t(el.dataset.i18n);
    }
  });
  root.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  });
  root.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.dataset.i18nTitle);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  root.querySelectorAll('[data-i18n-content]').forEach(el => {
    el.setAttribute('content', t(el.dataset.i18nContent));
  });
  root.querySelectorAll('[data-i18n-alt]').forEach(el => {
    el.alt = t(el.dataset.i18nAlt);
  });
}

function updateToggleLabels() {
  if (!Object.keys(messages).length) return;
  document.querySelectorAll('#language-toggle').forEach(btn => {
    const label = btn.querySelector('[data-lang-label]');
    const text = t(lang === 'zh' ? 'language.targetEn' : 'language.targetZh');
    if (label) label.textContent = text;
    else if (!btn.children.length) btn.textContent = text;
  });
}

function attachLanguageSwitch() {
  if (switchAttached) return;
  switchAttached = true;
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const btn = event.target.closest('#language-toggle');
    if (!btn) return;
    const next = lang === 'zh' ? 'en' : 'zh';
    setLang(next);
  });
}

export function getLang() {
  return lang;
}

export function getLocale() {
  return lang === 'zh' ? 'zh-CN' : 'en';
}

export function getGiscusLang() {
  return lang === 'zh' ? 'zh-CN' : 'en';
}

export function t(key, params = {}) {
  const keys = key.split('.');
  let value = keys.reduce((node, part) => node?.[part], messages);
  if (typeof value !== 'string') return key;
  return Object.entries(params).reduce(
    (text, [name, replacement]) => text.replaceAll(`{${name}}`, String(replacement)),
    value
  );
}

export async function initI18n() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    lang = readInitialLang();
    // ?lang= 分享链接只影响本次浏览，不覆盖接收者已保存的语言偏好；
    // 偏好仅在用户显式点击切换按钮时写入（见 attachLanguageSwitch）。

    const url = new URL(location.href);
    if (url.searchParams.get('lang') !== lang) {
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url.toString());
    }

    try {
      messages = await loadMessages(lang);
    } catch (error) {
      console.warn(error);
      messages = {};
    }

    document.documentElement.lang = getLocale();
    applyStatic(document);
    updateToggleLabels();
    attachLanguageSwitch();
    return lang;
  })();
  return initPromise;
}

export async function setLang(target) {
  const next = normalize(target);
  if (next === lang || switching) return switching;

  const current = lang;
  switching = (async () => {
    try {
      const [loadedMessages] = await Promise.all([
        loadMessages(next),
        new Promise(resolve => requestAnimationFrame(resolve))
      ]);

      messages = loadedMessages;
      lang = next;
      localStorage.setItem(LANGUAGE_KEY, next);
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      history.replaceState(null, '', url.toString());

      document.documentElement.lang = getLocale();
      applyStatic(document);
      updateToggleLabels();
      document.dispatchEvent(new CustomEvent('language-change', {
        detail: { language: next, previous: current }
      }));
    } finally {
      switching = null;
    }
  })();

  return switching;
}
