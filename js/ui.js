/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — 介面邏輯
 *   分頁、實驗讀數、課程、導覽、測驗、計算機、設定與啟動流程
 * ========================================================================= */
(function () {
  'use strict';

  const D = window.WIFI_DATA;
  const { Store, AudioFX, Speech, Physics, formatPower } = window.WL;
  const Scene = window.WL.Scene; // WebGL／CDN 失敗時可能為 null

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const mqMobile = window.matchMedia('(max-width: 767px)');
  const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = () => mqMobile.matches && !window.matchMedia('(max-height: 520px) and (orientation: landscape)').matches;

  // =======================================================================
  // 全域狀態（3D 場景每幀讀取）
  // =======================================================================
  const state = {
    explode: 0,
    band: '5G',
    wall: 'wood',
    distance: 10,
    clients: 5,
    beamforming: true,
    ofdma: true,
    waves: true,
    soundEnabled: Store.get('sound', true),
    speechEnabled: Store.get('speech', true),
    labelsEnabled: Store.get('labels', true),
    autoRotate: Store.get('autoRotate', false),
    reducedMotion: Store.get('reducedMotion', mqReduced.matches),
    theme: Store.get('theme', 'dark'),
    quality: Store.get('quality', (navigator.hardwareConcurrency || 4) <= 4 && mqMobile.matches ? 'low' : 'high'),
    robotAngle: 0,
    link: null,
    metrics: { socTemp: 50, cpuLoad: 30, fanRpm: 2000 },
    activeTab: 'explode',
    panelOpen: !mqMobile.matches,
    infoPartIndex: -1,
    tourIndex: -1,
    lessonsDone: Store.get('lessonsDone', []),
    records: Store.get('records', [])
  };
  window.WL.state = state;
  AudioFX.enabled = state.soundEnabled;
  Speech.enabled = state.speechEnabled;

  // =======================================================================
  // 小工具
  // =======================================================================
  function toast(msg, opts = {}) {
    const host = $('#toast-host');
    const el = document.createElement('div');
    el.className = 'toast';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (opts.action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = opts.action;
      b.onclick = () => { opts.onAction && opts.onAction(); el.remove(); };
      el.appendChild(b);
    }
    host.appendChild(el);
    if (opts.timeout !== 0) setTimeout(() => el.remove(), opts.timeout || 3200);
    return el;
  }
  window.WL.toast = toast;

  const fmtMbps = v => `${Math.round(v).toLocaleString()} Mbps`;
  const fmtDb = v => `${v > 0 ? '+' : ''}${v} dB`;

  function setPressed(container, attr, value) {
    $$(`[data-${attr}]`, container).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === value)));
  }

  // =======================================================================
  // 物理模擬：計算鏈路並更新所有讀數
  // =======================================================================
  function updatePhysics() {
    const band = D.BANDS[state.band];
    const L = Physics.link(band, {
      wall: state.wall, distanceM: state.distance,
      beamforming: state.beamforming, ofdma: state.ofdma, clients: state.clients
    });
    state.link = L;

    // 硬體健康：吞吐量越高越熱
    const load = Math.min(1, L.throughput / 3800);
    state.metrics.socTemp = 46 + load * 18 + state.clients * 0.12;
    state.metrics.cpuLoad = 22 + load * 50 + state.clients * 0.6;
    state.metrics.fanRpm = 1500 + (state.metrics.socTemp - 45) * 110;

    // 頂部 HUD
    const hb = $('#hud-band');
    hb.textContent = band.name;
    hb.style.color = band.hex;
    hb.style.background = `${band.hex}26`;
    $('#hud-speed').textContent = L.mcs ? fmtMbps(L.throughput) : '斷線';
    $('#hud-rssi').textContent = `牆後 ${Math.round(L.rssi)} dBm`;

    // 實驗讀數
    $('#ro-rssi').textContent = `${L.rssi} dBm`;
    $('#ro-noise').textContent = `${L.noise} dBm`;
    $('#ro-snr').textContent = `${L.snr} dB`;
    $('#ro-mod').textContent = L.mcs ? `${L.mcs.mod} ${L.mcs.rate}` : '無法連線';
    $('#ro-phy').textContent = L.mcs ? fmtMbps(L.phy) : '0 Mbps';
    $('#ro-thr').textContent = L.mcs ? fmtMbps(L.throughput) : '0 Mbps';
    $('#ro-lat').textContent = isFinite(L.latency) ? `${L.latency.toFixed(1)} ms` : '—';
    $('#ro-path').textContent = `${L.pathLoss} dB`;
    const q = $('#ro-quality');
    q.textContent = L.quality.label;
    q.className = `badge ${L.quality.cls}`;
    const meter = $('#ro-meter');
    meter.style.width = `${L.quality.pct}%`;
    meter.style.background = L.quality.pct > 60 ? '' : L.quality.pct > 30 ? 'linear-gradient(90deg,#f59e0b,#fbbf24)' : 'linear-gradient(90deg,#f43f5e,#f97316)';

    $('#band-desc').textContent = band.desc;
    $('#wall-loss-text').textContent = `穿透衰減 ${fmtDb(L.wallLoss)}`;
    $('#dist-value').textContent = `${state.distance} m`;
    $('#clients-value').textContent = `${state.clients} 台`;

    if (Scene) Scene.syncEnvironment();
  }

  // 依物件設定一次套用多個實驗參數
  function applySetup(setup = {}) {
    if (setup.band) state.band = setup.band;
    if (setup.wall) state.wall = setup.wall;
    if (setup.distance) state.distance = setup.distance;
    if (setup.clients) state.clients = setup.clients;
    ['beamforming', 'ofdma', 'waves'].forEach(k => { if (k in setup) state[k] = setup[k]; });
    syncLabControls();
    updatePhysics();
  }

  function syncLabControls() {
    setPressed($('#band-buttons'), 'band', state.band);
    setPressed($('#wall-buttons'), 'wall', state.wall);
    $('#dist-slider').value = state.distance;
    $('#clients-slider').value = state.clients;
    $('#chk-beam').checked = state.beamforming;
    $('#chk-ofdma').checked = state.ofdma;
    $('#chk-waves').checked = state.waves;
  }

  // =======================================================================
  // 即時 QAM 星座圖
  // =======================================================================
  const constCanvas = $('#constellation');
  const constCtx = constCanvas.getContext('2d');
  function gaussian() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function drawConstellation() {
    const L = state.link;
    const ctx = constCtx;
    const W = constCanvas.width, H = constCanvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    const band = D.BANDS[state.band];
    if (!L || !L.mcs) {
      ctx.fillStyle = '#f43f5e';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('訊號太弱', W / 2, H / 2 - 8);
      ctx.fillText('無法解調', W / 2, H / 2 + 20);
      ctx.textAlign = 'left';
      return;
    }
    const M = Math.pow(2, L.mcs.bits);
    let pts;
    if (M === 2) pts = [[-1, 0], [1, 0]];
    else {
      const side = Math.round(Math.sqrt(M)) || 2;
      const sideX = M === 2 ? 2 : (Number.isInteger(Math.sqrt(M)) ? side : Math.pow(2, Math.ceil(L.mcs.bits / 2)));
      const sideY = M / sideX;
      pts = [];
      for (let i = 0; i < sideX; i++) for (let j = 0; j < sideY; j++) {
        pts.push([sideX === 1 ? 0 : -1 + (2 * i) / (sideX - 1), sideY === 1 ? 0 : -1 + (2 * j) / (sideY - 1)]);
      }
    }
    const pad = 16, R = (W - pad * 2) / 2;
    const sigma = Math.pow(10, -L.snr / 20) * 1.1;
    // 理想星座點（點數太多時只畫淡淡的網格）
    if (M <= 256) {
      ctx.fillStyle = 'rgba(148,163,184,0.45)';
      pts.forEach(([x, y]) => ctx.fillRect(W / 2 + x * R - 1.5, H / 2 - y * R - 1.5, 3, 3));
    }
    ctx.fillStyle = band.hex;
    const n = Math.min(700, Math.max(160, M / 4));
    for (let k = 0; k < n; k++) {
      const [x, y] = pts[(Math.random() * pts.length) | 0];
      const rx = x + gaussian() * sigma, ry = y + gaussian() * sigma;
      ctx.fillRect(W / 2 + rx * R - 1, H / 2 - ry * R - 1, 2, 2);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.fillText(L.mcs.mod, 8, 18);
  }

  // =======================================================================
  // 分頁、面板與底部視角列
  // =======================================================================
  function switchTab(name) {
    state.activeTab = name;
    $$('.tab').forEach(t => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    $$('.tab-page').forEach(p => { p.hidden = p.id !== `tab-${name}`; });
    $('.panel-body').scrollTop = 0;
    if (name === 'lab') drawConstellation();
  }

  function setPanel(open) {
    state.panelOpen = open;
    const panel = $('#control-panel');
    panel.classList.toggle('closed', !open);
    document.body.classList.toggle('panel-closed', !open);
    $('#btn-panel').setAttribute('aria-expanded', String(open));
    $('#btn-panel-label').textContent = open ? '收合' : '面板';
    if (open && isMobile()) { hideInfo(); }
  }

  function setupPanelGestures() {
    // 手機：拖曳把手往下滑即可收合抽屜
    const handle = $('#sheet-handle');
    let startY = null;
    handle.addEventListener('pointerdown', e => { startY = e.clientY; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener('pointerup', e => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      startY = null;
      if (dy > 40 || Math.abs(dy) < 4) setPanel(false);
    });
  }

  function buildViewbar() {
    const bar = $('#viewbar');
    Object.entries(D.CAMERA_VIEWS).forEach(([key, v]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'view-btn';
      b.dataset.view = key;
      b.textContent = v.label;
      b.setAttribute('aria-pressed', String(key === 'overview'));
      b.onclick = () => gotoView(key);
      bar.appendChild(b);
    });
  }

  function gotoView(key) {
    AudioFX.click();
    setPressed($('#viewbar'), 'view', key);
    if (!Scene) return;
    if (key !== 'exploded' && key !== 'pcb') Scene.clearHighlight();
    if ((key === 'exploded' || key === 'pcb') && state.explode < 0.5) Scene.animateExplode(key === 'pcb' ? 0.85 : 1);
    Scene.moveCamera(key);
  }

  // =======================================================================
  // 說明卡（零件／角色／比較表）
  // =======================================================================
  let infoSpeakText = '';
  function showInfo({ badge, title, desc, html, specs, speak, actionLabel, onAction, nav }) {
    hideTour(false);
    $('#info-badge').textContent = badge || '';
    $('#info-title').textContent = title || '';
    const d = $('#info-desc');
    if (html) d.innerHTML = html; else d.textContent = desc || '';
    const sp = $('#info-specs');
    sp.hidden = !specs;
    sp.textContent = specs || '';
    const act = $('#btn-info-action');
    act.hidden = !actionLabel;
    if (actionLabel) { act.textContent = actionLabel; act.onclick = () => { AudioFX.success(); onAction(); }; }
    $('#btn-info-prev').hidden = $('#btn-info-next').hidden = !nav;
    infoSpeakText = speak || '';
    $('#btn-info-speak').hidden = !speak || !Speech.supported;
    $('#info-card').hidden = false;
    if (isMobile() && state.panelOpen) setPanel(false);
    if (speak) Speech.speak(speak);
  }

  function hideInfo() {
    $('#info-card').hidden = true;
    state.infoPartIndex = -1;
    $$('.part-item').forEach(p => p.classList.remove('active'));
    if (Scene) Scene.clearHighlight();
    Speech.stop();
  }

  function selectPart(id) {
    const idx = D.PARTS.findIndex(p => p.id === id);
    if (idx < 0) return;
    const p = D.PARTS[idx];
    AudioFX.click();
    state.infoPartIndex = idx;
    $$('.part-item').forEach((el, i) => el.classList.toggle('active', i === idx));
    if (Scene) Scene.focusPart(id);
    showInfo({
      badge: p.badge, title: `${p.no}. ${p.name}`, desc: p.desc, specs: p.specs,
      speak: `${p.name}。${p.desc}`, nav: true
    });
  }

  function stepPart(dir) {
    const n = D.PARTS.length;
    const i = ((state.infoPartIndex < 0 ? 0 : state.infoPartIndex) + dir + n) % n;
    selectPart(D.PARTS[i].id);
  }

  const ACTIONS = {
    explodeDemo() { if (Scene) { Scene.moveCamera('exploded'); Scene.animateExplode(1); } switchTab('explode'); },
    explode() { ACTIONS.explodeDemo(); },
    wallDemo() { applySetup({ band: '6G', wall: 'concrete' }); if (Scene) Scene.moveCamera('wall'); switchTab('lab'); },
    wallView() { if (Scene) Scene.moveCamera('wall'); switchTab('lab'); },
    screensDemo() { if (Scene) Scene.moveCamera('screens'); },
    beamDemo() { applySetup({ beamforming: true, ofdma: true }); if (Scene) Scene.moveCamera('overview'); },
    gotoLab() { switchTab('lab'); setPanel(true); },
    gotoCalc() { switchTab('learn'); setPanel(true); setTimeout(() => $('#calc-anchor').scrollIntoView({ behavior: 'smooth' }), 60); },
    startTour() { startTour(); }
  };

  function selectCharacter(id) {
    const c = D.CHARACTERS.find(x => x.id === id);
    if (!c) return;
    AudioFX.click();
    if (Scene) Scene.focusCharacter(id);
    showInfo({
      badge: c.role, title: c.name, desc: c.desc,
      speak: `你好，我是${c.role}${c.name}。${c.desc}`,
      actionLabel: c.actionLabel, onAction: ACTIONS[c.actionType]
    });
  }

  function showBandCompare() {
    AudioFX.click();
    const rows = Object.values(D.BANDS).map(b => {
      const L = Physics.link(b, { wall: state.wall, distanceM: state.distance, beamforming: state.beamforming, ofdma: state.ofdma, clients: state.clients });
      return { b, L };
    });
    const best = rows.reduce((a, r) => (r.L.throughput > a.L.throughput ? r : a), rows[0]);
    const html = `
      <table class="data-table">
        <thead><tr><th>頻段</th><th>RSSI</th><th>SNR</th><th>調變</th><th>實際速率</th></tr></thead>
        <tbody>${rows.map(({ b, L }) => `
          <tr><td style="color:${b.hex};font-weight:700">${b.name}${b === best.b ? ' 🏆' : ''}</td>
          <td class="mono">${Math.round(L.rssi)}</td><td class="mono">${Math.round(L.snr)}</td>
          <td class="mono">${L.mcs ? L.mcs.mod : '斷線'}</td><td class="mono">${L.mcs ? Math.round(L.throughput) : 0}</td></tr>`).join('')}
        </tbody>
      </table>
      <p style="margin:8px 0 0">條件：${D.WALLS[state.wall].name}、距離 ${state.distance} m。這個環境下 <b style="color:${best.b.hex}">${best.b.name}</b> 最快。</p>`;
    showInfo({ badge: '三頻段比較', title: '同一環境，誰最快？', html });
  }

  // =======================================================================
  // 導覽模式
  // =======================================================================
  function startTour() {
    AudioFX.success();
    hideInfo();
    if (isMobile()) setPanel(false);
    gotoTourStep(0);
  }

  let tourTimer = null;
  function gotoTourStep(i) {
    const steps = D.TOUR;
    if (i < 0 || i >= steps.length) return;
    state.tourIndex = i;
    const s = steps[i];
    const d = s.do || {};

    if ('explode' in d && Scene) Scene.animateExplode(d.explode);
    const setup = {};
    ['band', 'wall', 'beamforming', 'ofdma', 'waves'].forEach(k => { if (k in d) setup[k] = d[k]; });
    if (Object.keys(setup).length) applySetup(setup);
    if (Scene) {
      clearTimeout(tourTimer);
      if (d.focusPart) tourTimer = setTimeout(() => { if (state.tourIndex === i) Scene.focusPart(d.focusPart); }, 200);
      else { Scene.clearHighlight(); Scene.moveCamera(s.view); }
    }
    setPressed($('#viewbar'), 'view', s.view);

    $('#tour-step').textContent = `導覽 ${i + 1} / ${steps.length}`;
    $('#tour-title').textContent = s.title;
    $('#tour-text').textContent = s.text;
    $('#tour-dots').innerHTML = steps.map((_, k) => `<span class="${k <= i ? 'on' : ''}"></span>`).join('');
    $('#btn-tour-prev').disabled = i === 0;
    const next = $('#btn-tour-next');
    next.textContent = s.finale ? '🎯 去做測驗' : '下一步 ›';
    $('#info-card').hidden = true;
    $('#tour-card').hidden = false;
    Speech.speak(`${s.title}。${s.text}`);
  }

  function hideTour(stopSpeech = true) {
    if ($('#tour-card').hidden) return;
    $('#tour-card').hidden = true;
    state.tourIndex = -1;
    if (stopSpeech) Speech.stop();
  }

  // =======================================================================
  // 建立各分頁內容
  // =======================================================================
  function buildPartsList() {
    const list = $('#parts-list');
    D.PARTS.forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'part-item';
      b.innerHTML = `<span class="part-no">${p.no}</span><span class="part-name">${p.name}<small>${p.badge}</small></span><span class="part-go">特寫 →</span>`;
      b.onclick = () => selectPart(p.id);
      list.appendChild(b);
    });
  }

  function buildLabControls() {
    const bandWrap = $('#band-buttons');
    Object.values(D.BANDS).forEach(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.band = b.key;
      btn.style.setProperty('--seg-color', b.hex);
      btn.innerHTML = `<span style="color:${b.hex}">${b.name}</span><small>${b.tagline}</small>`;
      btn.onclick = () => { state.band = b.key; AudioFX.band(b.tone); syncLabControls(); updatePhysics(); };
      bandWrap.appendChild(btn);
    });
    const wallWrap = $('#wall-buttons');
    Object.values(D.WALLS).forEach(w => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.wall = w.key;
      btn.style.setProperty('--seg-color', '#f59e0b');
      btn.innerHTML = `${w.icon}<small>${w.name}</small>`;
      btn.onclick = () => { state.wall = w.key; AudioFX.click(); syncLabControls(); updatePhysics(); };
      wallWrap.appendChild(btn);
    });

    $('#dist-slider').addEventListener('input', e => { state.distance = parseFloat(e.target.value); updatePhysics(); });
    $('#clients-slider').addEventListener('input', e => { state.clients = parseInt(e.target.value, 10); updatePhysics(); });
    $('#chk-beam').onchange = e => { state.beamforming = e.target.checked; AudioFX.click(); updatePhysics(); };
    $('#chk-ofdma').onchange = e => { state.ofdma = e.target.checked; AudioFX.click(); updatePhysics(); };
    $('#chk-waves').onchange = e => { state.waves = e.target.checked; AudioFX.click(); };
    $('#btn-compare').onclick = showBandCompare;

    // 探究任務
    const mWrap = $('#missions');
    D.MISSIONS.forEach(m => {
      const el = document.createElement('div');
      el.className = 'mission';
      el.innerHTML = `<b>${m.title}</b><p>${m.task}</p><details><summary>💡 提示</summary>${m.hint}</details>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-soft';
      btn.textContent = '⚙️ 套用實驗條件';
      btn.onclick = () => {
        AudioFX.success();
        applySetup(m.setup);
        if (Scene) Scene.moveCamera('wall');
        toast(`已套用「${m.title}」的初始條件`);
      };
      el.appendChild(btn);
      mWrap.appendChild(el);
    });

    // 實驗記錄
    $('#btn-record').onclick = addRecord;
    $('#btn-export').onclick = exportCsv;
    $('#btn-clear-records').onclick = () => {
      if (!state.records.length) return;
      if (!confirm('確定要清除所有實驗記錄嗎？')) return;
      state.records = [];
      Store.set('records', state.records);
      renderRecords();
    };
    renderRecords();
  }

  function addRecord() {
    const L = state.link;
    if (!L) return;
    AudioFX.success();
    state.records.push({
      time: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
      band: D.BANDS[state.band].name,
      wall: D.WALLS[state.wall].name,
      distance: state.distance,
      clients: state.clients,
      beam: state.beamforming ? 'ON' : 'OFF',
      ofdma: state.ofdma ? 'ON' : 'OFF',
      rssi: L.rssi, snr: L.snr,
      mod: L.mcs ? L.mcs.mod : '斷線',
      speed: Math.round(L.throughput),
      latency: isFinite(L.latency) ? +L.latency.toFixed(1) : null
    });
    if (state.records.length > 200) state.records.shift();
    Store.set('records', state.records);
    renderRecords();
    toast(`已記錄第 ${state.records.length} 筆數據`);
  }

  function renderRecords() {
    const tb = $('#record-table tbody');
    const recs = state.records;
    $('#record-count').textContent = `${recs.length} 筆`;
    if (!recs.length) {
      tb.innerHTML = '<tr><td class="empty" colspan="6">尚無記錄，按「📋 記錄這筆數據」開始</td></tr>';
      return;
    }
    tb.innerHTML = recs.slice().reverse().map(r =>
      `<tr><td>${r.band}</td><td>${r.wall}</td><td>${r.distance}m</td><td>${Math.round(r.rssi)}</td><td>${r.mod}</td><td>${r.speed}</td></tr>`
    ).join('');
  }

  function exportCsv() {
    if (!state.records.length) { toast('目前沒有記錄可以匯出'); return; }
    const head = ['時間', '頻段', '牆面', '距離(m)', '裝置數', '波束成形', 'OFDMA', 'RSSI(dBm)', 'SNR(dB)', '調變', '實際速率(Mbps)', '延遲(ms)'];
    const rows = state.records.map(r => [r.time, r.band, r.wall, r.distance, r.clients, r.beam, r.ofdma, r.rssi, r.snr, r.mod, r.speed, r.latency ?? '']);
    const csv = '﻿' + [head, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `wifi-lab-records-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // -------------------- 課程 --------------------
  function buildLessons() {
    const wrap = $('#lessons');
    D.LESSONS.forEach(l => {
      const det = document.createElement('details');
      det.className = 'lesson';
      det.dataset.id = l.id;
      det.innerHTML = `
        <summary><span class="lesson-icon" aria-hidden="true">${l.icon}</span><span>${l.title}</span><span class="lesson-done" hidden>✓</span></summary>
        <div class="lesson-body">
          <p class="lesson-goal">🎯 學習目標：${l.goal}</p>
          ${l.body}
          <ul class="key-points">${l.keyPoints.map(k => `<li>${k}</li>`).join('')}</ul>
          <div class="lesson-actions"></div>
        </div>`;
      const actions = $('.lesson-actions', det);
      if (l.tryIt) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-soft';
        b.textContent = l.tryIt.label;
        b.onclick = () => { AudioFX.click(); (ACTIONS[l.tryIt.action] || (() => {}))(); };
        actions.appendChild(b);
      }
      if (Speech.supported) {
        const s = document.createElement('button');
        s.type = 'button';
        s.className = 'btn-soft btn-muted';
        s.textContent = '🔊 朗讀';
        s.onclick = () => Speech.speak(`${l.title}。${$('.lesson-body', det).innerText}`);
        actions.appendChild(s);
      }
      det.addEventListener('toggle', () => {
        if (det.open && !state.lessonsDone.includes(l.id)) {
          state.lessonsDone.push(l.id);
          Store.set('lessonsDone', state.lessonsDone);
          updateLessonProgress();
        }
      });
      wrap.appendChild(det);
    });
    updateLessonProgress();
  }

  function updateLessonProgress() {
    const done = state.lessonsDone.filter(id => D.LESSONS.some(l => l.id === id)).length;
    $('#learn-progress-text').textContent = `${done} / ${D.LESSONS.length}`;
    $('#learn-progress-bar').style.width = `${(done / D.LESSONS.length) * 100}%`;
    $$('.lesson').forEach(det => { $('.lesson-done', det).hidden = !state.lessonsDone.includes(det.dataset.id); });
  }

  // -------------------- 計算機 --------------------
  function buildCalculators() {
    const freq = $('#calc-freq');
    const waveCanvas = $('#wave-canvas');
    const wctx = waveCanvas.getContext('2d');
    const updFreq = () => {
      const f = parseFloat(freq.value);
      const lam = Physics.wavelengthCm(f);
      $('#calc-freq-val').textContent = `${f.toFixed(2)} GHz`;
      $('#calc-lambda').textContent = `${lam.toFixed(2)} cm`;
      $('#calc-dipole').textContent = `${(lam / 2).toFixed(2)} cm`;
      // 以相同比例尺畫出波形：頻率越高，波峰越密
      const W = waveCanvas.width, H = waveCanvas.height;
      wctx.clearRect(0, 0, W, H);
      wctx.strokeStyle = f < 3.5 ? '#f59e0b' : f < 5.9 ? '#06b6d4' : '#a855f7';
      wctx.lineWidth = 2.5;
      wctx.beginPath();
      const cycles = f * 2.2;
      for (let x = 0; x <= W; x += 2) {
        const y = H / 2 + Math.sin((x / W) * cycles * Math.PI * 2) * (H / 2 - 8);
        if (x === 0) wctx.moveTo(x, y); else wctx.lineTo(x, y);
      }
      wctx.stroke();
    };
    freq.addEventListener('input', updFreq);
    updFreq();

    const dbm = $('#calc-dbm');
    const updDbm = () => {
      const v = parseInt(dbm.value, 10);
      const mw = Physics.dbmToMw(v);
      $('#calc-dbm-val').textContent = `${v} dBm`;
      $('#calc-mw').textContent = formatPower(mw);
      $('#calc-ratio').textContent = v >= 0 ? `× ${mw >= 1e3 ? mw.toExponential(1) : Number(mw.toPrecision(3))}` : `÷ ${(1 / mw).toExponential(1)}`;
    };
    dbm.addEventListener('input', updDbm);
    updDbm();
  }

  // -------------------- 名詞小辭典 --------------------
  function buildGlossary() {
    const dl = $('#glossary');
    const render = (kw = '') => {
      const k = kw.trim().toLowerCase();
      const items = D.GLOSSARY.filter(([t, d]) => !k || t.toLowerCase().includes(k) || d.toLowerCase().includes(k));
      dl.innerHTML = items.length
        ? items.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')
        : '<div><dd>找不到相關名詞，換個關鍵字試試看。</dd></div>';
    };
    $('#glossary-search').addEventListener('input', e => render(e.target.value));
    render();
  }

  // -------------------- 測驗 --------------------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function buildQuiz() {
    const list = $('#quiz-list');
    list.innerHTML = '';
    $('#quiz-result').hidden = true;
    let score = 0, answered = 0;
    const total = D.QUIZ.length;
    const upd = () => {
      $('#quiz-score').textContent = `${score} / ${total}`;
      $('#quiz-bar').style.width = `${(answered / total) * 100}%`;
    };
    D.QUIZ.forEach((q, qi) => {
      const card = document.createElement('div');
      card.className = 'quiz-q';
      const h = document.createElement('h4');
      h.textContent = `${qi + 1}. ${q.q}`;
      card.appendChild(h);
      const fb = document.createElement('div');
      fb.className = 'quiz-fb';
      fb.hidden = true;
      const opts = shuffle(q.options.map((text, idx) => ({ text, idx })));
      const btns = opts.map(o => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quiz-opt';
        b.textContent = o.text;
        b.onclick = () => {
          btns.forEach(x => { x.disabled = true; });
          answered++;
          const ok = o.idx === q.ans;
          if (ok) { score++; AudioFX.success(); b.classList.add('correct'); }
          else {
            AudioFX.error();
            b.classList.add('wrong');
            btns[opts.findIndex(x => x.idx === q.ans)].classList.add('correct');
          }
          fb.hidden = false;
          fb.className = `quiz-fb ${ok ? 'ok' : 'ng'}`;
          fb.textContent = ok ? `✅ 答對了！${q.explain}` : `❌ 正確答案是「${q.options[q.ans]}」。${q.explain}`;
          upd();
          if (answered === total) showQuizResult(score, total);
        };
        card.appendChild(b);
        return b;
      });
      card.appendChild(fb);
      list.appendChild(card);
    });
    upd();
  }

  function showQuizResult(score, total) {
    const best = Math.max(Store.get('quizBest', 0), score);
    Store.set('quizBest', best);
    const pct = Math.round((score / total) * 100);
    const msg = pct === 100 ? '🏆 滿分！你是 Wi-Fi 大師！'
      : pct >= 80 ? '🎉 非常好！只差一點點就滿分。'
      : pct >= 60 ? '👍 及格了！回到課程複習錯的題目吧。'
      : '📘 再接再厲！建議先跑一次導覽模式，再看課程。';
    const r = $('#quiz-result');
    r.innerHTML = `<div class="big">${score} / ${total}</div><p>${msg}</p><small>歷史最佳：${best} / ${total}</small>`;
    r.hidden = false;
    r.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // -------------------- 設定 --------------------
  function applyTheme(theme) {
    state.theme = theme;
    document.body.classList.toggle('theme-light', theme === 'light');
    setPressed($('#theme-buttons'), 'theme', theme);
    if (Scene) Scene.setTheme(theme);
    Store.set('theme', theme);
  }

  function applyQuality(q) {
    state.quality = q;
    setPressed($('#quality-buttons'), 'quality', q);
    if (Scene) Scene.setQuality(q);
    Store.set('quality', q);
  }

  function buildSettings() {
    const bind = (id, key, storeKey, after) => {
      const el = $(id);
      el.checked = state[key];
      el.onchange = () => {
        state[key] = el.checked;
        Store.set(storeKey, el.checked);
        if (after) after(el.checked);
        AudioFX.click();
      };
    };
    bind('#set-sound', 'soundEnabled', 'sound', v => { AudioFX.enabled = v; });
    bind('#set-speech', 'speechEnabled', 'speech', v => { Speech.enabled = v; if (!v) Speech.stop(); });
    bind('#set-labels', 'labelsEnabled', 'labels');
    bind('#set-autorotate', 'autoRotate', 'autoRotate');
    bind('#set-reduced', 'reducedMotion', 'reducedMotion', v => document.body.classList.toggle('reduced-motion', v));
    document.body.classList.toggle('reduced-motion', state.reducedMotion);

    if (!Speech.supported) {
      $('#speech-support').textContent = '此瀏覽器不支援語音合成';
      $('#set-speech').disabled = true;
    }

    $$('#theme-buttons [data-theme]').forEach(b => { b.onclick = () => { AudioFX.click(); applyTheme(b.dataset.theme); }; });
    $$('#quality-buttons [data-quality]').forEach(b => { b.onclick = () => { AudioFX.click(); applyQuality(b.dataset.quality); }; });
    applyTheme(state.theme);
    setPressed($('#quality-buttons'), 'quality', state.quality);

    $('#btn-reset-all').onclick = () => {
      if (!confirm('確定要重設所有設定、學習進度與實驗記錄嗎？')) return;
      Store.clear();
      location.reload();
    };
    $('#app-version').textContent = D.VERSION;
  }

  // =======================================================================
  // 事件綁定與鍵盤快捷鍵
  // =======================================================================
  function bindGlobal() {
    $$('.tab').forEach((t, i, all) => {
      t.onclick = () => { AudioFX.click(); switchTab(t.dataset.tab); };
      t.onkeydown = e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
        n.focus();
        switchTab(n.dataset.tab);
      };
    });

    $('#btn-panel').onclick = () => { AudioFX.click(); setPanel(!state.panelOpen); };
    $('#btn-overview').onclick = () => { hideInfo(); gotoView('overview'); };
    $('#btn-tour').onclick = startTour;

    const slider = $('#explode-slider');
    slider.addEventListener('input', e => {
      const v = parseFloat(e.target.value) / 100;
      if (Scene) Scene.applyExplode(v); else state.explode = v;
      AudioFX.servo(v);
    });
    $('#btn-explode-full').onclick = () => { if (Scene) { Scene.animateExplode(1); Scene.moveCamera('exploded'); } };
    $('#btn-explode-reset').onclick = () => { if (Scene) Scene.animateExplode(0); hideInfo(); };

    $('#btn-info-close').onclick = hideInfo;
    $('#btn-info-speak').onclick = () => (Speech.speaking ? Speech.stop() : Speech.speak(infoSpeakText));
    $('#btn-info-prev').onclick = () => stepPart(-1);
    $('#btn-info-next').onclick = () => stepPart(1);

    $('#btn-tour-close').onclick = () => hideTour();
    $('#btn-tour-prev').onclick = () => gotoTourStep(state.tourIndex - 1);
    $('#btn-tour-next').onclick = () => {
      const s = D.TOUR[state.tourIndex];
      if (s && s.finale) { hideTour(); switchTab('quiz'); setPanel(true); return; }
      AudioFX.click();
      gotoTourStep(state.tourIndex + 1);
    };
    $('#btn-tour-speak').onclick = () => {
      const s = D.TOUR[state.tourIndex];
      if (Speech.speaking) Speech.stop(); else if (s) Speech.speak(`${s.title}。${s.text}`);
    };

    Speech.onState = speaking => {
      $('#btn-info-speak').textContent = speaking ? '⏹ 停止朗讀' : '🔊 語音導覽';
      $('#btn-tour-speak').textContent = speaking ? '⏹' : '🔊';
    };

    $('#btn-quiz-retry').onclick = () => { AudioFX.click(); buildQuiz(); $('.panel-body').scrollTop = 0; };

    document.addEventListener('keydown', e => {
      if (e.target.matches('input[type="search"], input[type="text"], textarea')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tabs = ['explode', 'lab', 'learn', 'quiz', 'settings'];
      if (/^[1-5]$/.test(e.key)) { switchTab(tabs[+e.key - 1]); setPanel(true); }
      else if (e.key === 'Escape') { hideInfo(); hideTour(); }
      else if (e.key.toLowerCase() === 't') startTour();
      else if (e.key.toLowerCase() === 'h') { hideInfo(); gotoView('overview'); }
      else if (state.tourIndex >= 0 && e.key === 'ArrowRight' && !e.target.matches('input')) $('#btn-tour-next').click();
      else if (state.tourIndex >= 0 && e.key === 'ArrowLeft' && !e.target.matches('input')) gotoTourStep(state.tourIndex - 1);
    });

    // 首次互動後解鎖音效（瀏覽器自動播放政策）
    window.addEventListener('pointerdown', () => AudioFX.unlock(), { once: true });

    // 列印課程講義時展開所有單元
    window.addEventListener('beforeprint', () => $$('.lesson').forEach(d => { d.dataset.wasOpen = d.open; d.open = true; }));
    window.addEventListener('afterprint', () => $$('.lesson').forEach(d => { d.open = d.dataset.wasOpen === 'true'; }));

    // 斷點切換時調整面板
    mqMobile.addEventListener('change', e => setPanel(!e.matches));
  }

  // =======================================================================
  // 啟動
  // =======================================================================
  function boot() {
    Speech.init();
    buildViewbar();
    buildPartsList();
    buildLabControls();
    buildLessons();
    buildCalculators();
    buildGlossary();
    buildQuiz();
    buildSettings();
    bindGlobal();
    setupPanelGestures();
    switchTab('explode');
    setPanel(state.panelOpen);
    syncLabControls();

    let ok = false;
    if (Scene) {
      ok = Scene.init($('#canvas-container'), {
        labelsLayer: $('#labels-layer'),
        quality: state.quality,
        onPick: (type, id) => (type === 'part' ? selectPart(id) : selectCharacter(id))
      });
    }
    if (ok) {
      Scene.onExplode = v => {
        $('#explode-value').textContent = `${Math.round(v * 100)}%`;
        $('#explode-slider').value = Math.round(v * 100);
      };
      let lastConst = 0;
      Scene.onFrame = t => {
        if (state.activeTab === 'lab' && state.panelOpen && t - lastConst > 0.12) {
          drawConstellation();
          lastConst = t;
        }
      };
      Scene.setTheme(state.theme);
    } else {
      $('#webgl-fallback').hidden = false;
      // 沒有 3D 時，仍以計時器更新星座圖
      setInterval(() => { if (state.activeTab === 'lab') drawConstellation(); }, 150);
    }
    updatePhysics();

    const loader = $('#loader');
    loader.classList.add('done');
    setTimeout(() => loader.remove(), 700);

    // 支援 PWA 捷徑與分享連結：?tab=quiz、?start=tour
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (['explode', 'lab', 'learn', 'quiz', 'settings'].includes(tabParam)) { switchTab(tabParam); setPanel(true); }
    if (params.get('start') === 'tour') { setTimeout(startTour, 600); Store.set('welcomed', true); }

    if (!Store.get('welcomed', false)) {
      setTimeout(() => toast('👋 第一次來嗎？按「▶ 導覽」跟著封包走一趟！', { action: '開始', onAction: startTour, timeout: 8000 }), 900);
      Store.set('welcomed', true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
