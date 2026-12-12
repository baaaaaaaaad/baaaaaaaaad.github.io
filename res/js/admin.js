// 管理页：PAT 凭据 + 新建/编辑文章。
// - 写操作需要 PAT（Personal Access Token，勾选 gist 权限即可）
// - PAT 只保存在浏览器 localStorage，提供保存/清除按钮
// - 新建：生成文件名 + Front Matter，更新 index.json
// - 编辑：由首页文章列表调用 openEditor() 回填表单，保存时覆盖同一文件名
import { Gist, Util, fetchLatestIndex } from './gist.js';
import { initI18n, t } from './i18n.js';

await initI18n();

/** DOM 快捷选择 */
function $(s) { return document.querySelector(s); }

/** 浮动标签：字段有内容时给 label 加 is-filled，标签上浮 */
function syncFieldState(field) {
  if (!field) return;
  const control = field.querySelector('input, select, textarea');
  const label = field.querySelector('.admin-field-label');
  if (!control || !label) return;
  const filled = control.value !== '' && control.value !== null;
  field.classList.toggle('is-filled', filled);
}

/** 同步所有浮动标签字段的状态 */
function syncAllFieldStates() {
  document.querySelectorAll('#admin-page .admin-field').forEach(syncFieldState);
}

function bindFieldStates() {
  document.querySelectorAll('#admin-page .admin-field').forEach(field => {
    const control = field.querySelector('input, select, textarea');
    if (!control) return;
    control.addEventListener('input', () => syncFieldState(field));
    control.addEventListener('change', () => syncFieldState(field));
    syncFieldState(field);
  });
}

/** 当前正在编辑的文件名；为 null 时表示新建 */
let editingFilename = null;
let adminToastKey = null;
let adminToastParams = {};
let adminToastType = 'info';
let toastTimer = null;
let saving = false;
let syncPatState = () => {};
let editingHintKey = null;
/** 管理页左下角版本信息：轮询 sw-register.js 记录在 window.__swVersion 的缓存版本 */
let swVersionTimer = null;
let lastSwStatus = null;

function renderSwStatus() {
  const el = $('#admin-sw-version');
  if (!el) return;
  const status = window.__swVersion || '';
  // 状态未变化时不重写文本，避免频繁 DOM 写入
  if (status === lastSwStatus) return;
  lastSwStatus = status;
  // sw-register.js 的状态文案是中文常量；版本号形如 static-vN 直接插入模板；
  // 未知状态（如"注册失败"）原样显示，便于管理页直接发现 SW 异常。
  const key = status.startsWith('static-') ? 'admin.swVersion'
    : { '未控制': 'admin.swUncontrolled', '版本未知': 'admin.swUnknown', '查询中': 'admin.swChecking' }[status];
  el.textContent = key ? t(key, { version: status }) : status;
}

/** 简单的消息提示 */
function toast(msg, type = 'info') {
  toastKey(null, { message: msg }, type);
}

function toastKey(key, params = {}, type = 'info') {
  adminToastKey = key;
  adminToastParams = params;
  adminToastType = type;
  const toastEl = $('#toast');
  const text = key ? t(key, params) : params.message || '';
  if (!toastEl) {
    console.log(text);
    return;
  }
  toastEl.dataset.type = type;
  // 先清空再写入，确保相同文案也会重新渲染
  toastEl.textContent = '';
  setTimeout(() => { toastEl.textContent = text; }, 0);
  toastEl.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.opacity = 0; }, 2000);
}

/** 是否已配置 PAT */
function hasPAT() {
  return Boolean(localStorage.getItem('gh_pat'));
}

/** 从表单读取当前输入，生成文章元数据与正文 */
function readForm() {
  const titleEl = $('#title');
  const summaryEl = $('#summary');
  const tagsEl = $('#tags');
  const statusEl = $('#status');
  const slugEl = $('#slug');
  const bodyEl = $('#body');

  if (!titleEl || !summaryEl || !tagsEl || !statusEl || !slugEl || !bodyEl) {
    return { title: '', summary: '', tags: [], status: 'published', slug: '', body: '' };
  }

  const title = titleEl.value.trim();
  const summary = summaryEl.value.trim();
  const tags = tagsEl.value.split(',').map(s => s.trim()).filter(Boolean);
  const status = statusEl.value;
  let slug = slugEl.value.trim();
  if (!slug) slug = Util.slugify(title);
  return { title, summary, tags, status, slug, body: bodyEl.value };
}

/** 将元数据回填到表单（用于编辑）。editingFilename 非空时为更新模式 */
function setForm(meta, editingFilename = null) {
  const titleEl = $('#title');
  const summaryEl = $('#summary');
  const tagsEl = $('#tags');
  const statusEl = $('#status');
  const slugEl = $('#slug');
  const bodyEl = $('#body');
  const hintEl = $('#slug-hint');

  if (titleEl) titleEl.value = meta.title || '';
  if (summaryEl) summaryEl.value = meta.summary || '';
  if (tagsEl) tagsEl.value = (meta.tags || []).join(', ');
  if (statusEl) statusEl.value = meta.status || 'published';
  if (slugEl) slugEl.value = meta.slug || '';
  if (bodyEl) bodyEl.value = meta.body || '';

  if (hintEl) {
    if (editingFilename) {
      editingHintKey = meta.id ? 'admin.hintNew' : 'admin.hintOld';
      hintEl.textContent = t(editingHintKey, { filename: editingFilename });
      hintEl.style.display = 'block';
    } else {
      editingHintKey = null;
      hintEl.textContent = '';
      hintEl.style.display = 'none';
    }
  }

  syncAllFieldStates();
}

/** 保存期间禁用按钮并显示加载图标，避免重复提交 */
function setSavingUi(active) {
  const btn = $('#save-bottom');
  if (!btn) return;
  btn.disabled = active;
  btn.textContent = active ? '⏳' : '💾';
  btn.title = active ? t('admin.saving') : t('admin.save');
}

/**
 * 保存（新建或更新）：
 * - 新建：生成永久 ID，以当前 UTC 日期 + ID 命名文件
 * - 更新：复用原文章的 ID 和文件名
 * - 两者都会：写入 .md + 更新 index.json
 */
async function upsert(isUpdate, oldFilename) {
  if (saving) return;
  if (!hasPAT()) {
    toastKey('admin.patRequired', {}, 'error');
    return;
  }
  const meta = readForm();
  if (!meta.title) {
    toastKey('admin.titleRequired', {}, 'error');
    return;
  }

  saving = true;
  setSavingUi(true);
  try {
    const now = Util.nowISO();
    // 读取最新索引，用于 ID 查重、旧文章 slug 查重及保留 created_at
    const index = await fetchLatestIndex();
    const posts = index.posts || [];

    // 旧文章仍按 slug 定位，编辑时必须保持其 slug 非空且唯一；新文章只按 ID 定位。
    const existing = isUpdate ? posts.find(p => p.filename === oldFilename) : null;
    if (isUpdate && !existing) {
      toastKey('admin.articleMissing', {}, 'error');
      return;
    }
    if (isUpdate && !existing.id) {
      if (!meta.slug) {
        toastKey('admin.oldSlugRequired', {}, 'error');
        return;
      }
      const slugConflict = posts.some(p =>
        !p.id && p.filename !== oldFilename && p.slug === meta.slug
      );
      if (slugConflict) {
        toastKey('admin.slugConflict', { slug: meta.slug }, 'error');
        return;
      }
    }

    let id = existing?.id;
    if (!isUpdate) {
      // 时间戳 ID 仅在极短间隔内连存时可能冲突，冲突时由 newPostId 顺延 1ms；
      // 同时检查 ID 与将创建的文件名，避免历史数据撞名。
      id = Util.newPostId(candidate =>
        posts.some(p => p.id === candidate || p.filename === Util.buildFilename(now, candidate))
      );
    }
    const filename = existing?.filename || Util.buildFilename(now, id);
    const createdAt = existing?.created_at || now;

    // 索引只存元数据，正文 body 仅写入 .md 文件
    const metaForIndex = {
      ...(id ? { id } : {}),
      title: meta.title,
      summary: meta.summary,
      tags: meta.tags,
      status: meta.status,
      slug: meta.slug
    };

    // 组装 Front Matter + 正文
    const markdown = Util.buildFrontMatter({ ...meta, ...(id ? { id } : {}), created_at: createdAt, updated_at: now });

    await Gist.upsertPost({
      filename,
      markdown,
      indexUpdater(currentIndex) {
        const list = currentIndex.posts || [];
        const existsIdx = list.findIndex(p => p.filename === filename);
        if (existsIdx >= 0) {
          // 更新：保留 created_at，更新其他字段与 updated_at
          list[existsIdx] = { ...list[existsIdx], ...metaForIndex, filename, updated_at: now };
        } else {
          // 新建：追加一条
          list.push({ ...metaForIndex, filename, created_at: createdAt, updated_at: now });
        }
        // 正文只存于 .md 文件：移除索引条目中的 body，并顺带清理历史冗余
        currentIndex.posts = list.map(({ body, ...rest }) => rest);
        return currentIndex;
      }
    });

    document.dispatchEvent(new Event('admin-posts-changed'));
    editingFilename = filename;
    toastKey('admin.saved', {}, 'success');
  } catch (error) {
    toastKey('admin.saveFailed', { message: error.message || '' }, 'error');
  } finally {
    saving = false;
    setSavingUi(false);
  }
}

/** 绑定工具栏与编辑器：保存/清除 PAT、新建空白表单、保存按钮 */
function bindToolbar() {
  const patClearBtn = $('#pat-clear');
  const clearFormBtn = $('#clear-form');
  const patInput = $('#pat');
  const patToggle = $('#pat-toggle');

  syncPatState = () => {
    const hasPat = !!localStorage.getItem('gh_pat');
    if (patInput) {
      if (hasPat) patInput.value = '';
      patInput.disabled = hasPat;
      if (hasPat) {
        // 已保存时彻底移除焦点与选区，避免浏览器残留 caret
        if (patInput === document.activeElement) patInput.blur();
        try {
          patInput.setSelectionRange(0, 0);
        } catch {
          /* 某些浏览器不允许在 disabled 输入框上设置选区 */
        }
      }
      patInput.placeholder = hasPat ? t('admin.patSavedPlaceholder') : t('admin.patPlaceholder');
    }
    if (patToggle) {
      patToggle.style.display = hasPat ? 'none' : '';
    }
  };

  if (patInput) {
    patInput.addEventListener('input', syncPatState);
    // 失焦自动保存：仅当值非空且与已存值不同时写入
    patInput.addEventListener('blur', () => {
      const v = patInput.value.trim();
      const stored = localStorage.getItem('gh_pat');
      if (!v || v === stored) {
        syncPatState();
        return;
      }
      localStorage.setItem('gh_pat', v);
      toastKey('admin.patSaved', {}, 'success');
      syncPatState();
      document.dispatchEvent(new Event('pat-changed'));
    });
    // 兜底：若已保存仍被聚焦，立即失焦（disabled 下通常不会触发）
    patInput.addEventListener('focus', () => {
      if (localStorage.getItem('gh_pat')) {
        patInput.blur();
        syncPatState();
      }
    });
  }

  syncPatState();

  if (patClearBtn && patInput) {
    patClearBtn.addEventListener('click', () => {
      if (!confirm(t('admin.confirmClearPat'))) return;
      localStorage.removeItem('gh_pat');
      toastKey('admin.patCleared', {}, 'success');
      syncPatState();
      document.dispatchEvent(new Event('pat-changed'));
    });
  }

  if (patToggle && patInput) {
    patToggle.addEventListener('click', () => {
      const isHidden = patInput.type === 'password';
      patInput.type = isHidden ? 'text' : 'password';
      const label = isHidden ? t('admin.hidePat') : t('admin.showPat');
      patToggle.title = label;
      patToggle.textContent = isHidden ? '🙈' : '👁';
    });
  }

  if (clearFormBtn) {
    clearFormBtn.addEventListener('click', () => {
      const titleEl = $('#title');
      const bodyEl = $('#body');
      const hasContent = editingFilename ||
        (titleEl && titleEl.value.trim()) ||
        (bodyEl && bodyEl.value.trim());
      if (hasContent && !confirm(t('admin.confirmClearForm'))) {
        return;
      }
      editingFilename = null;
      setForm({});
    });
  }

  const saveBottomBtn = $('#save-bottom');
  if (saveBottomBtn) {
    saveBottomBtn.addEventListener('click', () => upsert(Boolean(editingFilename), editingFilename));
  }
}


let initialized = false;

document.addEventListener('language-change', () => {
  syncPatState();
  renderSwStatus();
  if (saving) setSavingUi(true);
  if (editingFilename && editingHintKey) {
    const hintEl = $('#slug-hint');
    if (hintEl) hintEl.textContent = t(editingHintKey, { filename: editingFilename });
  }
  syncAllFieldStates();
  if (adminToastKey) toastKey(adminToastKey, adminToastParams, adminToastType);
});

export async function initAdmin() {
  if (initialized) return;
  initialized = true;
  syncAllFieldStates();
  bindFieldStates();
  bindToolbar();
  renderSwStatus();
  // SW 版本在页面 load 后才由 sw-register.js 异步写入，轮询等待状态出现；
  // 拿到版本号（static-*）后停止轮询，未控制等中间态继续等待接管。
  swVersionTimer = setInterval(() => {
    renderSwStatus();
    if ((window.__swVersion || '').startsWith('static-')) {
      clearInterval(swVersionTimer);
      swVersionTimer = null;
    }
  }, 1000);
}

/** 首页文章列表点击“编辑”时调用：回填表单并进入编辑模式 */
export async function openEditor(post) {
  await initAdmin();
  const md = await Gist.getPostFile(post.filename);
  const fmStripped = md.replace(/^---[\s\S]*?---\n?/, '');
  setForm({ ...post, body: fmStripped }, post.filename);
  editingFilename = post.filename;
  const adminPage = document.getElementById('admin-page');
  adminPage?.scrollTo({ top: 0, behavior: 'smooth' });
  document.getElementById('title')?.focus();
}
