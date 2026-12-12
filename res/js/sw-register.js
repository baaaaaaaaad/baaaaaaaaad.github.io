(() => {
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  let badge = null;
  let version = '';
  let updating = false;
  let queryId = 0;

  function showStatus(status) {
    // 同步记录最近一次状态：线上没有徽标节点，admin.js 仍可从 window.__swVersion 取到当前值。
    window.__swVersion = status;
    if (!badge) return;
    badge.textContent = `SW ${status}${updating ? ' · 更新中' : ''}`;
  }

  function queryVersion() {
    const id = ++queryId;
    const controller = navigator.serviceWorker.controller;
    version = '';
    if (!controller) {
      showStatus('未控制');
      return;
    }
    showStatus('查询中');
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close();
      if (id === queryId) showStatus('版本未知');
    }, 2000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      if (id !== queryId || controller !== navigator.serviceWorker.controller) return;
      if (event.data?.type === 'SW_VERSION' && typeof event.data.staticCache === 'string') {
        version = event.data.staticCache;
      }
      showStatus(version || '版本未知');
    };
    controller.postMessage({ type: 'GET_SW_VERSION' }, [channel.port2]);
  }

  function watchUpdate(registration) {
    const worker = registration.installing;
    if (!worker) return;
    const updateStatus = () => {
      updating = ['installing', 'installed', 'activating'].includes(worker.state);
      showStatus(version || (navigator.serviceWorker.controller ? '查询中' : '未控制'));
      if (worker.state === 'activated' || worker.state === 'redundant') queryVersion();
    };
    worker.addEventListener('statechange', updateStatus);
    updateStatus();
  }

  window.addEventListener('load', () => {
    if (isLocal) {
      badge = document.createElement('div');
      badge.className = 'sw-version-badge';
      badge.title = '当前控制页面的 Service Worker 版本；不代表已加载的 CSS 版本，更新接管后请手动刷新核对';
      document.body.append(badge);
    } else {
      // 线上不显示调试徽标，但仍把版本状态广播给管理面板。
      // 首次访问尚无控制器时先显示"查询中"，controllerchange 后自动刷新结果。
      showStatus(navigator.serviceWorker?.controller ? '查询中' : '未控制');
    }
    if (!('serviceWorker' in navigator)) {
      showStatus('不支持');
      return;
    }
    navigator.serviceWorker.addEventListener('controllerchange', queryVersion);
    queryVersion();
    navigator.serviceWorker.register('./sw.js').then((registration) => {
      registration.addEventListener('updatefound', () => watchUpdate(registration));
      watchUpdate(registration);
    }).catch(() => {
      if (navigator.serviceWorker.controller) {
        queryVersion();
      } else {
        showStatus('注册失败');
      }
    });
  });
})();
