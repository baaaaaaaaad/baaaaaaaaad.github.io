import { t, getLang } from './i18n.js';

// 全站共享导航渲染器：详情页使用 floating 图标导航。
const PAGES = {
  post: { items: ['theme', 'language'] }
};

function themeButton(title) {
  return `<button id="theme-toggle" class="navigation-icon" aria-label="${t('nav.switchTheme')}" aria-pressed="false" title="${title}"><span class="light-icon">🌞</span><span class="dark-icon">🌙</span></button>`;
}

function languageButton() {
  const label = t(getLang() === 'zh' ? 'language.targetEn' : 'language.targetZh');
  return `<button id="language-toggle" class="navigation-icon" aria-label="${t('nav.switchLanguage')}" title="${t('nav.switchLanguage')}"><span data-lang-label>${label}</span></button>`;
}

function floatingItem(name, page) {
  if (name === 'theme') {
    return themeButton(PAGES[page].themeTitle || t('nav.clickSwitchTheme'));
  }
  if (name === 'language') {
    return languageButton();
  }
  return '';
}

function renderFloating(page) {
  const config = PAGES[page];
  const classes = ['navigation-container'];
  if (config.horizontal) classes.push('nav--horizontal');
  const items = config.items.map(name => floatingItem(name, page)).join('');
  return `<nav class="${classes.join(' ')}" aria-label="${t('nav.siteNav')}">${items}</nav>`;
}

/** 按页面渲染导航，需在初始化主题前调用 */
export function renderNav(page) {
  const root = document.getElementById('site-nav');
  if (!root || !PAGES[page]) return;
  root.innerHTML = renderFloating(page);
}
