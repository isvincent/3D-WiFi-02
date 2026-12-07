/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — PWA：Service Worker 註冊、安裝提示、離線狀態
 * ========================================================================= */
(function () {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const toast = (...a) => (window.WL && window.WL.toast ? window.WL.toast(...a) : null);

  // ---------- Service Worker ----------
  // 只在 http(s) 下註冊（直接雙擊 index.html 用 file:// 開啟時略過）
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });

        // 偵測到新版本 → 提示使用者更新
        const promptUpdate = worker => {
          toast('🆕 有新版本可以使用', {
            action: '立即更新',
            timeout: 0,
            onAction: () => worker.postMessage({ type: 'SKIP_WAITING' })
          });
        };
        if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(nw);
          });
        });

        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloading) return;
          reloading = true;
          location.reload();
        });

        // 每小時檢查一次更新（適合長時間開著的展示機）
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      } catch (err) {
        console.warn('Service Worker 註冊失敗：', err);
      }
    });
  }

  // ---------- 安裝提示（Chrome／Edge／Android） ----------
  let deferredPrompt = null;
  const btn = $('#btn-install');
  const hint = $('#install-hint');
  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    if (btn) btn.hidden = false;
  });

  if (btn) {
    btn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') btn.hidden = true;
      deferredPrompt = null;
    });
  }

  window.addEventListener('appinstalled', () => {
    if (btn) btn.hidden = true;
    toast('✅ 已安裝！可以從主畫面開啟 Wi-Fi 3D 實驗室');
  });

  // iOS Safari 沒有安裝事件，改顯示操作說明
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (hint) {
    if (isStandalone()) hint.textContent = '✅ 目前正以 App 模式執行。';
    else if (isIOS) hint.innerHTML = 'iPhone／iPad：點 Safari 下方的 <b>分享</b> 按鈕 → <b>加入主畫面</b>。';
    else if (location.protocol === 'file:') hint.textContent = '提示：用 file:// 直接開啟時無法安裝，請透過 GitHub Pages 或本機伺服器（http://）開啟。';
  }

  // ---------- 離線狀態 ----------
  const badge = $('#hud-offline');
  const updateOnline = () => {
    if (badge) badge.hidden = navigator.onLine;
  };
  window.addEventListener('online', () => { updateOnline(); toast('🌐 已恢復網路連線'); });
  window.addEventListener('offline', () => { updateOnline(); toast('📴 目前離線，已快取的內容仍可使用'); });
  updateOnline();
})();
