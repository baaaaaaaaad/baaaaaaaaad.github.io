// 首页逻辑：文章列表、时钟、搜索与页面切换。
// 详情页与管理页分别由 post.js、admin.js 加载，三者共享 config.js 与 gist.js。
import { CONFIG } from './config.js';
import { Gist, Util, fetchLatestIndex } from './gist.js';
import { watchCacheChanges } from './cache.js';
import { startRefreshFeedback, finishRefreshFeedback, updateRefreshTime } from './refresh-feedback.js';
import { initI18n, t, getLocale } from './i18n.js';

await initI18n();

const rainAudio = document.querySelector('#rain-audio');
const rainAudioToggle = document.querySelector('#rain-audio-toggle');
if (rainAudio && rainAudioToggle) {
  let playing = false;
  let generation = 0;
  let context;
  let bufferPromise;
  let source;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const updateAudioButton = () => {
    rainAudioToggle.textContent = playing ? '🔇' : '🔊';
    rainAudioToggle.setAttribute('aria-label', playing ? t('home.muteRain') : t('home.playRain'));
    rainAudioToggle.title = playing ? t('home.muteRain') : t('home.playRain');
    rainAudioToggle.setAttribute('aria-pressed', String(playing));
  };
  const stopRain = () => {
    generation++;
    playing = false;
    if (source) {
      source.stop();
      source.disconnect();
      source = null;
    }
    rainAudio.pause();
    updateAudioButton();
  };
  const playRain = async () => {
    const current = ++generation;
    playing = true;
    updateAudioButton();
    try {
      if (!AudioContextClass) {
        await rainAudio.play();
      } else {
        context ||= new AudioContextClass();
        const resumed = context.resume();
        bufferPromise ||= fetch(rainAudio.src).then(response => {
          if (!response.ok) throw new Error('音频加载失败');
          return response.arrayBuffer();
        }).then(data => context.decodeAudioData(data)).catch(error => {
          bufferPromise = null;
          throw error;
        });
        const [buffer] = await Promise.all([bufferPromise, resumed]);
        if (current !== generation) return;
        source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(context.destination);
        source.start();
      }
    } catch (error) {
      if (current === generation) stopRain();
    }
  };
  rainAudioToggle.addEventListener('click', () => {
    if (playing) stopRain();
    else playRain();
  });
  rainAudioToggle.addEventListener('language-change', () => updateAudioButton());
  // 首页默认静音，雨声仅在用户点击按钮后播放。
}

const musicAudio = document.querySelector('#music-audio');
const musicToggle = document.querySelector('#music-toggle');
if (musicAudio && musicToggle) {
  const updateMusicButton = () => {
    const playing = !musicAudio.paused && !musicAudio.ended;
    musicToggle.textContent = playing ? '⏸' : '🎵';
    musicToggle.setAttribute('aria-label', playing ? t('home.pauseMusic') : t('home.playMusic'));
    musicToggle.setAttribute('aria-pressed', String(playing));
  };
  musicToggle.addEventListener('click', async () => {
    if (musicAudio.paused) {
      try {
        await musicAudio.play();
      } catch (error) {
        musicAudio.pause();
      }
    } else {
      musicAudio.pause();
    }
    updateMusicButton();
  });
  ['play', 'pause', 'ended', 'error'].forEach(type => musicAudio.addEventListener(type, updateMusicButton));
  musicToggle.addEventListener('language-change', updateMusicButton);
  updateMusicButton();
}

const rainBackground = document.querySelector('#rain-background');

if (rainBackground) {
  let failed = false;
  const updateBackground = () => {
    if (document.hidden || failed) {
      rainBackground.pause();
      rainBackground.classList.remove('is-playing');
      return;
    }
    if (!rainBackground.getAttribute('src')) rainBackground.src = './res/video/rain.mp4';
    rainBackground.play().catch(() => {
      rainBackground.classList.remove('is-playing');
    });
  };
  rainBackground.addEventListener('playing', () => {
    if (!document.hidden && !failed) {
      rainBackground.classList.add('is-playing');
    }
  });
  rainBackground.addEventListener('error', () => {
    failed = true;
    rainBackground.classList.remove('is-playing');
  });
  document.addEventListener('visibilitychange', updateBackground);
  // 延迟到 load 后的空闲时段再加载视频，优先加载其它资源
  const startBackgroundLater = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(updateBackground, { timeout: 3000 });
    else window.setTimeout(updateBackground, 3000);
  };
  if (document.readyState === 'complete') startBackgroundLater();
  else window.addEventListener('load', startBackgroundLater, { once: true });
}

// 页面状态（内存中即可）
const state = {
  all: [],        // 所有文章（来自 index.json）
  filtered: [],   // 经过标签/搜索过滤后的文章
  tag: 'all',     // 当前筛选标签
  q: '',          // 当前搜索关键词（简单包含匹配）
  page: 1,        // 当前页码（从 1 开始）
  showDrafts: false // 是否显示草稿（仅在配置 PAT 时可用）
};

/** 将 ISO 时间格式化为 YYYY.MM.DD HH:MM（本地时间） */
function formatDateTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(getLocale(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

/** 生成卡片底部时间信息：创建时间始终显示，更新时间仅在编辑过后显示 */
function buildPostTime(post) {
  const created = formatDateTime(post.created_at);
  const updated = formatDateTime(post.updated_at);
  const parts = [];
  if (updated && updated !== created) parts.push(t('posts.updated', { time: updated }));
  if (created) parts.push(t('posts.created', { time: created }));
  return parts.join(' · ');
}

/** 创建文章卡片 */
function createPostCard(post, index) {
  const li = document.createElement('li');
  li.className = 'post-card';
  li.style.setProperty('--i', index);

  const head = document.createElement('div');
  head.className = 'post-card-head';

  const link = document.createElement('a');
  link.className = 'post-card-title';
  link.href = Util.postUrl(post);
  link.textContent = post.title || '';
  head.append(link);

  const headActions = document.createElement('div');
  headActions.className = 'post-card-head-actions';

  if (post.status !== 'published') {
    const badge = document.createElement('span');
    badge.className = 'draft-badge';
    badge.textContent = t('posts.draftBadge');
    headActions.append(badge);
  }

  if (hasPat()) {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'panel-icon-button';
    editBtn.dataset.act = 'edit';
    editBtn.dataset.file = post.filename || '';
    editBtn.setAttribute('aria-label', t('posts.editAria', { title: post.title || '' }));
    editBtn.title = t('posts.edit');
    editBtn.textContent = '✏️';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'panel-icon-button';
    delBtn.dataset.act = 'del';
    delBtn.dataset.file = post.filename || '';
    delBtn.setAttribute('aria-label', t('posts.deleteAria', { title: post.title || '' }));
    delBtn.title = t('posts.delete');
    delBtn.textContent = '🗑️';

    headActions.append(editBtn, delBtn);
  }

  if (headActions.childElementCount) head.append(headActions);

  const summary = document.createElement('p');
  summary.className = 'post-card-summary';
  summary.textContent = post.summary || '';

  const tags = document.createElement('div');
  tags.className = 'post-card-tags';
  (post.tags || []).forEach(tag => {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = tag;
    tags.append(chip);
  });

  li.append(head, summary);

  const footer = document.createElement('div');
  footer.className = 'post-card-footer';
  if (tags.childElementCount) footer.append(tags);
  const timeText = buildPostTime(post);
  if (timeText) {
    const timeEl = document.createElement('div');
    timeEl.className = 'post-card-time';
    timeEl.textContent = timeText;
    footer.append(timeEl);
  }
  if (footer.childElementCount) li.append(footer);

  return li;
}

/** 当前浏览器是否已配置 PAT */
function hasPat() {
  return !!localStorage.getItem('gh_pat');
}

/** 列表级轻提示（删除成功/失败等） */
let listToastTimer = null;
function showListToastKey(key, params = {}) {
  listToastKey = key;
  listToastParams = params;
  const el = document.querySelector('#list-toast');
  if (!el) return;
  const message = t(key, params);
  el.textContent = message;
  el.style.opacity = message ? '1' : '0';
  clearTimeout(listToastTimer);
  listToastTimer = setTimeout(() => { el.style.opacity = '0'; }, 2000);
}

/** 根据 PAT 状态更新草稿开关可见性；未配置 PAT 时强制关闭草稿显示 */
function updateDraftToggle() {
  const label = document.querySelector('#draft-toggle');
  const cb = document.querySelector('#show-drafts');
  const show = hasPat();
  if (label) label.hidden = !show;
  if (!show) {
    state.showDrafts = false;
    if (cb) cb.checked = false;
  }
}

/** 更新全屏按钮的状态与文案 */
function updateFullscreenButton() {
  const fullscreenButton = document.querySelector('#fullscreen-toggle');
  if (!fullscreenButton) return;
  const active = Boolean(document.fullscreenElement);
  fullscreenButton.setAttribute('aria-pressed', String(active));
  fullscreenButton.setAttribute('aria-label', active ? t('home.exitFullscreen') : t('home.enterFullscreen'));
}

/** 语言切换后，重渲染已缓存的文章数据和受状态影响的动态文案 */
function updateLanguageContent() {
  refreshLocaleContent();
  listStatusKey = null;
  if (listLoadPromise && !listRendered && !listFailed) {
    renderListStatusKey('posts.loading');
    document.querySelector('#post-list .post-list-status')?.classList.add('is-loading');
  } else if (!listLoadPromise && listLoaded) {
    rebuildFilters();
    applyFilter(false, true);
  } else if (!listLoadPromise && listFailed && !listRendered) {
    listStatusKey = 'posts.loadFailed';
    listStatusParams = { message: listLoadErrorMessage || '' };
    renderListStatus(t('posts.loadFailed', { message: listLoadErrorMessage || '' }));
    const message = document.querySelector('#post-list .post-list-status');
    if (message) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'panel-icon-button';
      retry.setAttribute('aria-label', t('posts.retry'));
      retry.title = t('posts.retry');
      const span = document.createElement('span');
      span.setAttribute('aria-hidden', 'true');
      span.textContent = '↻';
      retry.append(span);
      retry.addEventListener('click', () => loadPosts(true));
      message.append(retry);
    }
  }
  updateDraftToggle();
  const refreshInfo = document.querySelector('#refresh-info');
  if (refreshInfo && !listLoadPromise) {
    if (listFailed && listRendered) refreshInfo.textContent = t('posts.refreshFailed');
    else if (listRendered) updateRefreshTime(refreshInfo);
  }
  updateFullscreenButton();
  if (listToastKey) showListToastKey(listToastKey, listToastParams);
}

function renderListStatusKey(key, params = {}) {
  listStatusKey = key;
  listStatusParams = params;
  renderListStatus(t(key, params));
}

document.addEventListener('language-change', updateLanguageContent);

/** 文章卡片上的“编辑/删除”按钮点击处理 */
async function handlePostAction(e) {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const post = state.all.find(p => p.filename === btn.dataset.file);
  if (!post) return;

  if (btn.dataset.act === 'edit') {
    try {
      togglePage('admin-page');
      const { openEditor } = await import('./admin.js');
      await openEditor(post);
    } catch (err) {
      showListToastKey('posts.editFailed', { message: err.message || err });
    }
  } else if (btn.dataset.act === 'del') {
    if (!confirm(t('posts.confirmDelete', { title: post.title }))) return;
    try {
      await Gist.deletePost({
        filename: post.filename,
        indexUpdater(index) {
          index.posts = (index.posts || []).filter(p => p.filename !== post.filename);
          return index;
        }
      });
      showListToastKey('posts.deleted');
      loadPosts(true);
    } catch (err) {
      showListToastKey('posts.deleteFailed', { message: err.message || err });
    }
  }
}

/** 渲染加载 / 空列表提示 */
function renderListStatus(message) {
  const ul = document.querySelector('#post-list');
  if (!ul) return;
  ul.classList.remove('animate-in');
  const li = document.createElement('li');
  li.className = 'post-list-status';
  li.textContent = message;
  ul.replaceChildren(li);
}

/** 渲染可视页的文章列表与分页信息 */
function renderList(animate = false) {
  const start = (state.page - 1) * CONFIG.PAGE_SIZE;
  const end = start + CONFIG.PAGE_SIZE;
  const pageItems = state.filtered.slice(start, end);

  const ul = document.querySelector('#post-list');
  if (ul) {
    ul.classList.toggle('animate-in', animate && pageItems.length > 0);
    if (!pageItems.length) {
      const hasAny = state.all.length > 0;
      const li = document.createElement('li');
      li.className = 'post-list-status';
      li.textContent = hasAny ? t('posts.noMatch') : t('posts.empty');
      ul.replaceChildren(li);
    } else {
      const fragment = document.createDocumentFragment();
      pageItems.forEach((post, index) => fragment.append(createPostCard(post, index)));
      ul.replaceChildren(fragment);
    }
  }

  const totalPages = Math.max(1, Math.ceil(state.filtered.length / CONFIG.PAGE_SIZE));
  const paginationEl = document.querySelector('#pagination');
  // 检查元素是否存在，避免 TypeError
  if (paginationEl) {
    paginationEl.textContent = t('posts.pagination', { page: state.page, total: totalPages });
  }
}

/** 根据所有文章数据重建标签下拉框 */
function rebuildFilters() {
  const tagSet = new Set(['all']);
  state.all.forEach(p => (p.tags || []).forEach(t => tagSet.add(t)));

  const sel = document.querySelector('#tag');
  // 检查元素是否存在，避免 TypeError
  if (sel) {
    sel.innerHTML = '';
    for (const t of [...tagSet]) {
      const opt = document.createElement('option');
      opt.value = t; opt.textContent = t;
      sel.appendChild(opt);
    }
    if (!tagSet.has(state.tag)) state.tag = 'all';
    sel.value = state.tag;
  }
}

/** 应用当前筛选条件（标签 + 关键词），并按创建时间倒序排序 */
function applyFilter(animate = false, preservePage = false) {
  const { tag, q } = state;
  state.filtered = state.all.filter(p => {
    if (!state.showDrafts && p.status !== 'published') return false; // 默认仅展示已发布
    const okTag = tag === 'all' || (p.tags || []).includes(tag);
    const text = `${p.title} ${p.summary} ${(p.tags || []).join(' ')}`.toLowerCase();
    const okQ = !q || text.includes(q.toLowerCase());
    return okTag && okQ;
  }).sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));

  state.page = preservePage ? Math.min(state.page, Math.max(1, Math.ceil(state.filtered.length / CONFIG.PAGE_SIZE))) : 1;
  renderList(animate);
}

/** 键盘聚焦列表内某张卡片的标题链接，并滚动到可见位置 */
function focusPostTitle(card) {
  const link = card?.querySelector('.post-card-title');
  if (!link) return;
  link.focus({ preventScroll: true });
  link.scrollIntoView({ block: 'nearest' });
}

/** 列表页翻页：向指定方向换页并聚焦目标卡片（first 聚焦首张，last 聚焦末张）；没有下一页/上一页时返回 false */
function changeListPage(delta, focusEdge) {
  const targetPage = state.page + delta;
  if (targetPage < 1 || targetPage * CONFIG.PAGE_SIZE - CONFIG.PAGE_SIZE >= state.filtered.length) return false;
  state.page = targetPage;
  renderList(true);
  document.getElementById('article-page')?.scrollTo({ top: 0, behavior: 'instant' });
  const cards = document.querySelectorAll('#post-list li.post-card');
  focusPostTitle(focusEdge === 'last' ? cards[cards.length - 1] : cards[0]);
  return true;
}

/** 列表页上下键导航：↑/↓ 在卡片间移动；第一张按 ↑ 有上一页时翻页并聚焦末张，否则交回原规则；最后一张按 ↓ 翻下一页并聚焦首张 */
function navigateListCards(direction) {
  const list = document.querySelector('#post-list');
  const cards = [...list.querySelectorAll('li.post-card')];
  if (!cards.length) return false;
  const current = document.activeElement?.closest('li.post-card') || null;
  const index = current ? cards.indexOf(current) : -1;
  if (direction < 0 && index <= 0) {
    // 第一张（或未聚焦）按 ↑：优先翻上一页并聚焦末张，没有上一页时沿用滚动到顶回首页的规则
    return changeListPage(-1, 'last');
  }
  if (direction > 0 && index === cards.length - 1) {
    // 直接看下一页首条是否存在，空结果或无下一页时不再动作
    const nextPageFirst = state.filtered[state.page * CONFIG.PAGE_SIZE];
    if (nextPageFirst) return changeListPage(1, 'first');
    return false;
  }
  const target = direction > 0 ? cards[index + 1] : cards[Math.max(index - 1, 0)];
  focusPostTitle(target);
  return true;
}

let listLoadPromise = null;
let listLoaded = false;
let listRendered = false;
let listFailed = false;
let listGeneration = 0;
let listToastKey = null;
let listToastParams = {};
let listStatusKey = null;
let listStatusParams = {};
let listLoadErrorMessage = null;
let prevTimeStr = '';
let prevDateStr = '';
let prevDateLocale = '';

document.addEventListener('admin-posts-changed', () => {
  listGeneration++;
  listLoaded = false;
  listFailed = false;
});

watchCacheChanges(() => {
  listGeneration++;
  listLoaded = false;
  listFailed = false;
  if (document.querySelector('#slide-stage')?.dataset.view === 'article') loadPosts();
});

function loadPosts(force = false) {
  if (listLoadPromise) return listLoadPromise;
  if (listLoaded && !force) return null;
  listFailed = false;
  const hadList = listRendered;
  const list = document.querySelector('#post-list');
  const refresh = document.querySelector('#refresh-posts');
  const refreshInfo = document.querySelector('#refresh-info');
  const refreshDeadline = startRefreshFeedback(refresh, force);
  if (refreshInfo && (hadList || force)) refreshInfo.textContent = t('posts.refreshing');
  if (!hadList) {
    renderListStatusKey('posts.loading');
    list?.querySelector('.post-list-status')?.classList.add('is-loading');
  }
  list?.setAttribute('aria-busy', 'true');
  const generation = listGeneration;
  listLoadPromise = Promise.resolve().then(() => force ? fetchLatestIndex() : Gist.getIndex()).then(idx => {
    if (generation !== listGeneration) return;
    const previous = { ...state };
    try {
      state.all = idx.posts || [];
      rebuildFilters();
      applyFilter(!hadList, hadList);
    } catch (error) {
      Object.assign(state, previous);
      if (hadList) {
        rebuildFilters();
        renderList();
      }
      throw error;
    }
    listLoaded = true;
    listRendered = true;
    updateRefreshTime(refreshInfo);
  }).catch(err => {
    if (generation !== listGeneration) return;
    listFailed = true;
    if (hadList) {
      if (refreshInfo) refreshInfo.textContent = t('posts.refreshFailed');
    } else {
      listLoaded = false;
      listLoadErrorMessage = err.message;
      renderListStatusKey('posts.loadFailed', { message: err.message });
      const message = list?.querySelector('.post-list-status');
      if (message) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'panel-icon-button';
        retry.setAttribute('aria-label', t('posts.retry'));
        retry.title = t('posts.retry');
        const span = document.createElement('span');
        span.setAttribute('aria-hidden', 'true');
        span.textContent = '↻';
        retry.append(span);
        retry.addEventListener('click', () => loadPosts(true));
        message.append(retry);
      }
    }
  }).finally(async () => {
    await finishRefreshFeedback(refresh, refreshDeadline);
    list?.removeAttribute('aria-busy');
    listLoadPromise = null;
    if (generation !== listGeneration && document.querySelector('#slide-stage')?.dataset.view === 'article') loadPosts();
  });
  return listLoadPromise;
}

async function main() {
  // 等待 DOM 加载完成
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve));
  }

  // 列表页不存在时直接返回，避免在非首页误执行
  if (!document.querySelector('#post-list')) return;

  // 基本站点信息
  document.title = t('meta.siteTitle');

  renderListStatusKey('posts.loading');
  document.querySelector('#post-list .post-list-status')?.classList.add('is-loading');

  // 绑定交互
  document.querySelector('#refresh-posts')?.addEventListener('click', () => loadPosts(true));
  const tagEl = document.querySelector('#tag');
  if (tagEl) {
    tagEl.addEventListener('change', e => {
      state.tag = e.target.value;
      if (listLoaded) applyFilter();
    });
  }

  const qEl = document.querySelector('#q');
  if (qEl) {
    qEl.addEventListener('input', e => {
      state.q = e.target.value;
      if (listLoaded) applyFilter();
    });
  }

  const draftCb = document.querySelector('#show-drafts');
  if (draftCb) {
    draftCb.addEventListener('change', e => {
      state.showDrafts = e.target.checked;
      if (listLoaded) applyFilter();
    });
  }

  document.querySelector('#post-list')?.addEventListener('click', handlePostAction);

  document.addEventListener('pat-changed', () => {
    updateDraftToggle();
    if (listLoaded) applyFilter();
  });

  updateDraftToggle();

  const prevEl = document.querySelector('#prev');
  if (prevEl) {
    prevEl.addEventListener('click', event => {
      if (state.page > 1) {
        state.page--;
        renderList(true);
        document.querySelector('#article-page')?.scrollTo({ top: 0, behavior: 'instant' });
        if (event.detail === 0) document.querySelector('#post-list a')?.focus({ preventScroll: true });
      }
    });
  }

  const nextEl = document.querySelector('#next');
  if (nextEl) {
    nextEl.addEventListener('click', event => {
      const totalPages = Math.max(1, Math.ceil(state.filtered.length / CONFIG.PAGE_SIZE));
      if (state.page < totalPages) {
        state.page++;
        renderList(true);
        document.querySelector('#article-page')?.scrollTo({ top: 0, behavior: 'instant' });
        if (event.detail === 0) document.querySelector('#post-list a')?.focus({ preventScroll: true });
      }
    });
  }

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => { if (!listFailed) loadPosts(); }, { timeout: 3000 });
  } else {
    window.setTimeout(() => { if (!listFailed) loadPosts(); }, 1000);
  }
}

main().catch(err => {
  console.error(err);
  const list = document.querySelector('#post-list');
  if (list) {
    listLoadErrorMessage = err.message;
    listFailed = true;
    renderListStatusKey('posts.loadFailed', { message: err.message });
  }
});

/**
 * 实时更新时间并拆分字符进行动画处理
 * 将时间字符串拆分为单个字符，对变化的字符应用动画效果
 */
function updateClock() {
  const now = new Date();
  updateDayProgress(now);

  // 格式化时间为 HH:MM:SS 格式
  const hours = String(now.getHours()).padStart(2, '0');  // 小时补零
  const minutes = String(now.getMinutes()).padStart(2, '0');  // 分钟补零
  const seconds = String(now.getSeconds()).padStart(2, '0');  // 秒钟补零
  const timeStr = `${hours}:${minutes}:${seconds}`;

  // 获取时钟显示元素
  const clockEl = document.getElementById('clock');

  // 检查时钟元素是否存在
  if (!clockEl) return;

  clockEl.setAttribute('aria-label', t('time.clockAria', {
    hours: hours,
    minutes: minutes,
    seconds: seconds
  }));

  if (prevTimeStr === '' || clockEl.children.length !== timeStr.length) {
    clockEl.innerHTML = timeStr.split('').map(char => char === ':'
      ? '<span class="clock-separator">:</span>'
      : `<span class="clock-digit"><span class="clock-number">${char}</span></span>`
    ).join('');
  } else {
    [...clockEl.children].forEach((digit, index) => {
      const char = timeStr[index];
      if (char === ':' || char === prevTimeStr[index]) return;
      const previous = digit.lastElementChild;
      previous.getAnimations().forEach(animation => animation.cancel());
      digit.replaceChildren(previous);
      if (document.hidden) {
        previous.textContent = char;
        return;
      }
      const next = previous.cloneNode();
      next.textContent = char;
      digit.append(next);
      const animation = previous.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }],
        { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      const nextAnimation = next.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }],
        { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      animation.onfinish = () => {
        nextAnimation.cancel();
        digit.replaceChildren(next);
      };
    });
  }

  // 更新日期显示
  updateDate(now);

  // 更新上一次时间记录
  prevTimeStr = timeStr;
}

/**
 * 更新公历日期及另一种语言的悬停提示
 * @param {Date} date - 当前日期
 */
function updateDate(date) {
  const locale = getLocale();
  const options = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  };
  const dateStr = new Intl.DateTimeFormat(locale, options).format(date);

  // 只有当日期变化时才更新，避免不必要的DOM操作
  if (dateStr !== prevDateStr) {
    const dateEl = document.querySelector('#date');
    if (dateEl) {
      const tooltipLocale = locale === 'zh-CN' ? 'en' : 'zh-CN';
      dateEl.textContent = dateStr;
      dateEl.title = new Intl.DateTimeFormat(tooltipLocale, options).format(date);
      if (locale !== prevDateLocale) {
        dateEl.classList.remove('date-enter');
        void dateEl.offsetWidth;
        dateEl.classList.add('date-enter');
        prevDateLocale = locale;
      }
    }
    prevDateStr = dateStr;
  }
}

/** 更新「今日进度」文案与进度条 */
function updateDayProgress(date) {
  const elapsed = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
  const total = 86400;
  const percent = Math.min(100, (elapsed / total) * 100);
  const percentValue = percent.toFixed(2);

  const bar = document.getElementById('day-progress');
  const fill = document.getElementById('day-progress-fill');
  const text = document.getElementById('day-progress-text');

  if (fill) fill.style.width = `${percent.toFixed(2)}%`;
  if (text) text.textContent = t('time.dayProgress', { elapsed, total, percent: percentValue });
  if (bar) {
    bar.setAttribute('aria-valuenow', String(percentValue));
    bar.setAttribute('aria-valuetext', t('time.dayProgressValue', { elapsed, total, percent: percentValue }));
  }
}

/** 语言切换后立即刷新依赖当前 locale 的时间与进度文案 */
function refreshLocaleContent() {
  prevDateStr = '';
  updateClock();
}

/**
 * 初始化时钟
 * 首次更新并设置定时器每秒更新一次
 */
function initClock() {
  updateClock();  // 立即更新一次
  const progress = document.getElementById('day-progress');
  if (progress) progress.hidden = false;
  setInterval(updateClock, 1000);  // 设置每秒更新
}

/**
 * 设置搜索引擎图标拖拽排序功能
 * 允许用户拖动调整搜索引擎图标的顺序并保存
 */
function setupDragAndDrop() {
  const container = document.getElementById('searchEnginesContainer');
  if (!container) return; // 如果容器不存在，直接返回
  const items = container.querySelectorAll('.search-engine-icon');
  if (!items.length) return; // 如果没有可拖拽元素，直接返回
  let draggedItem = null; // 跟踪当前正在拖拽的元素

  // 加载保存的排序顺序
  const savedOrder = localStorage.getItem('searchEngineOrder');
  if (savedOrder) {
    const order = savedOrder.split(',');
    // 按照保存的顺序重新排列元素
    order.forEach(id => {
      const item = document.getElementById(id);
      if (item) container.appendChild(item);
    });
  }

  // 为每个可拖拽元素添加事件监听器
  items.forEach(item => {
    // 开始拖拽时触发
    item.addEventListener('dragstart', function(e) {
      // 搜索框有内容时禁用拖拽
      const searchInput = document.getElementById('search-input');
      if (searchInput && searchInput.value.trim() !== '') {
        e.preventDefault();
        return;
      }

      draggedItem = this; // 记录正在拖拽的元素
      // 使用setTimeout确保样式应用在拖拽开始后
      setTimeout(() => this.classList.add('dragging'), 0);
      // 设置拖拽数据
      e.dataTransfer.setData('text/plain', this.id);
    });

    // 结束拖拽时触发
    item.addEventListener('dragend', function() {
      // 移除拖拽相关样式
      this.classList.remove('dragging');
      draggedItem = null;
      // 移除所有元素的drag-over样式
      container.querySelectorAll('.search-engine-icon').forEach(el => {
        el.classList.remove('drag-over');
      });

      // 保存新的排序顺序到本地存储
      const order = Array.from(container.querySelectorAll('.search-engine-icon'))
        .map(item => item.id); // 提取所有图标的ID
      localStorage.setItem('searchEngineOrder', order.join(','));
    });

    // 拖拽经过元素时触发
    item.addEventListener('dragover', function(e) {
      e.preventDefault(); // 允许放置
      this.classList.add('drag-over'); // 添加拖拽经过样式

      // 如果拖拽的不是当前元素本身
      if (draggedItem !== this) {
        const rect = this.getBoundingClientRect(); // 获取元素位置和尺寸
        const nextSibling = this.nextElementSibling;
        // 判断拖拽元素是在当前元素之前还是之后
        const isDraggedAfter = draggedItem.compareDocumentPosition(this) & Node.DOCUMENT_POSITION_PRECEDING;
        // 计算鼠标在当前元素内的X坐标
        const mouseX = e.clientX - rect.left;

        // 根据鼠标位置和相对位置决定插入位置
        // 如果鼠标在左半部分且拖拽元素在当前元素之后，则插入到当前元素之前
        if (mouseX < rect.width / 2 && isDraggedAfter) {
          container.insertBefore(draggedItem, this);
        }
        // 如果鼠标在右半部分且拖拽元素在当前元素之前，则插入到下一个元素之前
        else if (mouseX >= rect.width / 2 && !isDraggedAfter) {
          container.insertBefore(draggedItem, nextSibling);
        }
      }
    });

    // 拖拽离开元素时触发
    item.addEventListener('dragleave', function() {
      this.classList.remove('drag-over'); // 移除拖拽经过样式
    });

    // 在元素上放置时触发
    item.addEventListener('drop', function(e) {
      e.preventDefault(); // 阻止默认行为
      this.classList.remove('drag-over'); // 移除拖拽经过样式
    });
  });
}

/**
 * 使用指定的搜索引擎进行搜索
 * @param {string} engine - 搜索引擎名称（google/bing/baidu）
 */
function searchWithEngine(engine) {
  const searchInput = document.querySelector('.search-input');
  if (!searchInput) return;
  // 选中搜索框文字，使用setTimeout确保元素可交互
  setTimeout(() => searchInput.select(), 0);
  // 编码搜索查询字符串
  const query = encodeURIComponent(searchInput.value.trim());

  if (!query) return; // 不执行空搜索

  // 根据搜索引擎构建搜索URL
  let url = '';
  switch(engine) {
    case 'google':
      url = `https://www.google.com/search?q=${query}`;
      break;
    case 'bing':
      url = `https://www.bing.com/search?q=${query}`;
      break;
    case 'baidu':
      url = `https://www.baidu.com/s?wd=${query}`;
      break;
  }

  // 在新标签页打开搜索结果
  window.open(url, '_blank');
}

/**
 * 初始化函数
 * 启动所有页面功能模块
 */
function init() {
  // 初始化时钟显示
  initClock();

  // 初始化拖拽排序功能
  setupDragAndDrop();

  // 添加搜索框回车事件监听 - 按回车时使用第一个搜索引擎搜索
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('keypress', function(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        const firstEngine = document.querySelector('#searchEnginesContainer .search-engine-icon');
        if (firstEngine) {
          // 从元素ID中提取搜索引擎名称
          const engineName = firstEngine.id.split('-')[0];
          searchWithEngine(engineName);
        }
      }
    });

    // 添加搜索框输入监听 - 根据是否有输入内容切换搜索图标光标样式
    searchInput.addEventListener('input', function() {
      const searchIcons = document.querySelectorAll('.search-engine-icon');
      const hasText = this.value.trim() !== '';

      // 有内容时显示手型光标，否则使用默认光标
      searchIcons.forEach(icon => {
        icon.style.cursor = hasText ? 'pointer' : '';
      });
    });
  }
}

/** DOM 就绪后执行；顶层 await 可能让 DOMContentLoaded 已经触发，这里同时兜底 */
function onReady(callback) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
  } else {
    callback();
  }
}

// 页面加载完成后初始化所有功能
onReady(init);


let adminPressCount = 0;
let adminPressTime = 0;

function resetAdminPresses() {
  adminPressCount = 0;
  adminPressTime = 0;
}

function activateAdmin() {
  if (localStorage.getItem('gh_pat')) {
    resetAdminPresses();
    togglePage('admin-page');
    return;
  }
  const now = Date.now();
  adminPressCount = now - adminPressTime <= 2000 ? adminPressCount + 1 : 1;
  adminPressTime = now;
  if (adminPressCount === 3) {
    resetAdminPresses();
    togglePage('admin-page');
  }
}

function updateSlideNavigation() {
  const nav = document.querySelector('.slide-navigation');
  const stage = document.querySelector('#slide-stage');
  if (!nav || !stage) return;
  const hidden = stage.dataset.view !== 'home' || Boolean(document.fullscreenElement);
  if (hidden && nav.contains(document.activeElement)) {
    document.querySelector(stage.dataset.view === 'home' ? '#main-page' : `#${stage.dataset.view}-page`)?.focus({ preventScroll: true });
  }
  nav.hidden = hidden;
  nav.inert = hidden;
}

// 页面切换功能
function togglePage(pageName, focus = true) {
  const views = { 'main-page': 'home', 'search-page': 'search', 'article-page': 'article', 'admin-page': 'admin' };
  const view = views[pageName];
  if (!view) return;
  if (view === 'article' && !listFailed) loadPosts();
  if (view === 'admin') import('./admin.js').then(({ initAdmin }) => initAdmin()).catch(err => alert(err.message));
  const stage = document.getElementById('slide-stage');
  const previousView = stage.dataset.view;
  if (stage.dataset.view !== view) resetAdminPresses();
  stage.dataset.view = view;
  Object.keys(views).forEach(id => {
    const page = document.getElementById(id);
    const active = id === pageName;
    page.inert = !active;
    page.setAttribute('aria-hidden', String(!active));
  });
  updateSlideNavigation();
  if (focus) {
    const target = view === 'home' && previousView === 'admin' && !document.fullscreenElement ? document.getElementById('admin-toggle') : document.getElementById(pageName);
    target.focus({ preventScroll: true });
  }
}

function setupSlides() {
  const stage = document.getElementById('slide-stage');
  const fullscreenButton = document.getElementById('fullscreen-toggle');
  const enterFullscreen = async () => {
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    try {
      await document.documentElement.requestFullscreen();
    } catch (error) {
      console.warn('无法进入全屏模式', error);
    }
  };
  fullscreenButton.addEventListener('click', enterFullscreen);
  document.querySelector('#admin-toggle')?.addEventListener('click', activateAdmin);
  window.addEventListener('blur', resetAdminPresses);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetAdminPresses();
  });
  document.addEventListener('fullscreenchange', () => {
    resetAdminPresses();
    updateFullscreenButton();
    updateSlideNavigation();
  });
  updateFullscreenButton();
  const pages = { home: 'main-page', search: 'search-page', article: 'article-page' };
  document.querySelectorAll('[data-slide]').forEach(button => {
    button.addEventListener('click', () => togglePage(pages[button.dataset.slide]));
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const view = stage.dataset.view;
    if (view === 'home' && event.key === 'ArrowUp') {
      event.preventDefault();
      enterFullscreen();
      return;
    }
  if (view === 'article') {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (navigateListCards(event.key === 'ArrowDown' ? 1 : -1)) {
        event.preventDefault();
        return;
      }
    }
    // 左右键整页翻页：→ 下一页（无下一页时不拦截），← 上一页
    if (event.key === 'ArrowRight') {
      if (changeListPage(1, 'first')) {
        event.preventDefault();
        return;
      }
    }
    if (event.key === 'ArrowLeft') {
      if (changeListPage(-1, 'first')) {
        event.preventDefault();
        return;
      }
    }
  }
    let target;
    if (view === 'home' && event.key === 'ArrowRight') target = 'search';
    if (view === 'home' && event.key === 'ArrowDown') target = 'article';
    if (view === 'home' && event.key === 'ArrowLeft') {
      event.preventDefault();
      if (!event.repeat) activateAdmin();
      return;
    }
    if ((view === 'search' && event.key === 'ArrowLeft') ||
        (view === 'admin' && event.key === 'ArrowRight') ||
        (view === 'article' && event.key === 'ArrowUp' && document.getElementById('article-page').scrollTop <= 0) ||
        (view !== 'home' && event.key === 'Escape')) target = 'home';
    if (!target) return;
    event.preventDefault();
    togglePage(pages[target]);
  });
}

// 初始页面加载处理
onReady(() => {
  setupSlides();

  const initialView = new URL(location.href).searchParams.get('view');
  const stage = document.getElementById('slide-stage');
  // 直接以文章列表打开时（如详情页返回），跳过首页→列表的滑动过渡，避免两段跳动。
  if (initialView === 'article' && stage) {
    stage.classList.add('no-transition');
  }
  togglePage(initialView === 'article' ? 'article-page' : 'main-page', false);
  if (stage && stage.classList.contains('no-transition')) {
    // 两帧后恢复过渡，保留后续手动切换的动画。
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('no-transition')));
  }

  // 搜索图标点击事件监听
  const searchIcons = document.querySelectorAll('.search-engine-icon');
  if (searchIcons.length) {
    searchIcons.forEach(icon => {
      icon.addEventListener('click', function() {
        const engineName = this.id.split('-')[0];
        searchWithEngine(engineName);
      });
      icon.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          icon.click();
        }
      });
    });
  }
});

onReady(() => {
  // 文章列表内的“返回首页”按钮
  const backHome = document.getElementById('back-home');
  if (backHome) {
    backHome.addEventListener('click', function() {
      togglePage('main-page');
    });
  }
});
