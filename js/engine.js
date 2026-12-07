/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — 核心引擎
 *   Store   ：設定持久化（localStorage）
 *   Tween   ：輕量補間動畫（取代 GSAP）
 *   AudioFX ：Web Audio 合成音效（取代 Tone.js）
 *   Speech  ：Web Speech API 中文語音導覽（分句朗讀）
 *   Physics ：Wi-Fi 鏈路物理模型（FSPL、雜訊底、SNR → 調變 → 速率）
 * ========================================================================= */
(function () {
  'use strict';

  // -----------------------------------------------------------------------
  // Store：安全的 localStorage 包裝（隱私模式或停用時自動降級）
  // -----------------------------------------------------------------------
  const STORE_KEY = 'wifi3d-lab:v2';
  const Store = {
    _cache: null,
    load() {
      if (this._cache) return this._cache;
      try { this._cache = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
      catch (e) { this._cache = {}; }
      return this._cache;
    },
    get(key, fallback) {
      const v = this.load()[key];
      return v === undefined ? fallback : v;
    },
    set(key, value) {
      this.load()[key] = value;
      try { localStorage.setItem(STORE_KEY, JSON.stringify(this._cache)); } catch (e) { /* 忽略 */ }
    },
    clear() {
      this._cache = {};
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 忽略 */ }
    }
  };

  // -----------------------------------------------------------------------
  // Tween：由主迴圈統一驅動，同一 channel 的新動畫會取消舊動畫
  // -----------------------------------------------------------------------
  const Ease = {
    linear: t => t,
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inOutQuad: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    outBack: t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };

  const Tween = {
    _list: [],
    to(target, props, opts = {}) {
      const duration = (opts.duration ?? 1) * 1000;
      const channel = opts.channel || null;
      if (channel) this._list = this._list.filter(tw => tw.channel !== channel);
      const from = {};
      Object.keys(props).forEach(k => { from[k] = target[k]; });
      const tw = {
        target, props, from, channel, duration,
        ease: Ease[opts.ease] || Ease.inOutCubic,
        start: performance.now(),
        onUpdate: opts.onUpdate, onComplete: opts.onComplete
      };
      if (duration <= 0) { this._apply(tw, 1); return; }
      this._list.push(tw);
    },
    cancel(...channels) {
      this._list = this._list.filter(tw => !channels.includes(tw.channel));
    },
    _apply(tw, p) {
      const e = tw.ease(p);
      Object.keys(tw.props).forEach(k => {
        tw.target[k] = tw.from[k] + (tw.props[k] - tw.from[k]) * e;
      });
      if (tw.onUpdate) tw.onUpdate(p);
      if (p >= 1 && tw.onComplete) tw.onComplete();
    },
    update(now) {
      if (!this._list.length) return;
      const done = [];
      this._list.forEach(tw => {
        const p = Math.min(1, (now - tw.start) / tw.duration);
        this._apply(tw, p);
        if (p >= 1) done.push(tw);
      });
      if (done.length) this._list = this._list.filter(tw => !done.includes(tw));
    }
  };

  // -----------------------------------------------------------------------
  // AudioFX：純 Web Audio 合成音效，首次使用者互動後才建立 AudioContext
  // -----------------------------------------------------------------------
  const AudioFX = {
    enabled: true,
    ctx: null,
    master: null,
    _ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.18;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone(freq, dur = 0.12, type = 'triangle', delay = 0, vol = 1) {
      const ctx = this._ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.9 * vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    click()   { this.tone(1046.5, 0.06, 'triangle', 0, 0.6); },
    servo(v)  { this.tone(180 + v * 360, 0.05, 'sawtooth', 0, 0.25); },
    band(f)   { [1, 1.25, 1.5].forEach((m, i) => this.tone(f * m, 0.35, 'sine', i * 0.04, 0.7)); },
    success() { [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.22, 'sine', i * 0.08)); },
    error()   { this.tone(174.6, 0.25, 'square', 0, 0.35); },
    unlock()  { this._ensure(); }
  };

  // -----------------------------------------------------------------------
  // Speech：中文語音導覽，自動挑選 zh-TW 語音並分句朗讀（避免 Chrome 長句中斷）
  // -----------------------------------------------------------------------
  const Speech = {
    enabled: true,
    supported: 'speechSynthesis' in window,
    voice: null,
    onState: null,
    _pickVoice() {
      if (!this.supported) return;
      const voices = window.speechSynthesis.getVoices();
      this.voice =
        voices.find(v => /zh[-_]TW/i.test(v.lang)) ||
        voices.find(v => /zh[-_]HK/i.test(v.lang)) ||
        voices.find(v => /^zh/i.test(v.lang)) || null;
    },
    init() {
      if (!this.supported) return;
      this._pickVoice();
      window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
    },
    speak(text) {
      if (!this.enabled || !this.supported || !text) return;
      this.stop();
      const plain = String(text).replace(/<[^>]+>/g, '').replace(/[\p{Extended_Pictographic}️①-⑳]/gu, '');
      const chunks = plain.match(/[^。！？!?；\n]+[。！？!?；]?/g) || [plain];
      chunks.forEach((c, i) => {
        const u = new SpeechSynthesisUtterance(c.trim());
        u.lang = 'zh-TW';
        if (this.voice) u.voice = this.voice;
        u.rate = 1.05;
        if (i === 0) u.onstart = () => this.onState && this.onState(true);
        if (i === chunks.length - 1) {
          u.onend = () => this.onState && this.onState(false);
          u.onerror = () => this.onState && this.onState(false);
        }
        window.speechSynthesis.speak(u);
      });
    },
    stop() {
      if (this.supported) window.speechSynthesis.cancel();
      if (this.onState) this.onState(false);
    },
    get speaking() { return this.supported && window.speechSynthesis.speaking; }
  };

  // -----------------------------------------------------------------------
  // Physics：教學用 Wi-Fi 鏈路模型
  //   RSSI = 發射功率 + 天線增益 (+波束成形) − FSPL − 室內雜散損耗 + 牆面衰減
  //   雜訊底 = −174 dBm/Hz + 10·log10(頻寬 Hz) + 接收機雜訊指數
  //   SNR → 選擇 MCS（調變 + 編碼率）→ PHY 速率 → 實際吞吐量
  // -----------------------------------------------------------------------
  const MCS_TABLE = [
    { minSnr: 40, mod: '4096-QAM', bits: 12, rate: '5/6', eff: 10.0 },
    { minSnr: 34, mod: '1024-QAM', bits: 10, rate: '5/6', eff: 8.33 },
    { minSnr: 29, mod: '256-QAM',  bits: 8,  rate: '5/6', eff: 6.67 },
    { minSnr: 23, mod: '64-QAM',   bits: 6,  rate: '5/6', eff: 5.0 },
    { minSnr: 16, mod: '16-QAM',   bits: 4,  rate: '3/4', eff: 3.0 },
    { minSnr: 10, mod: 'QPSK',     bits: 2,  rate: '3/4', eff: 1.5 },
    { minSnr: 4,  mod: 'BPSK',     bits: 1,  rate: '1/2', eff: 0.5 }
  ];

  const Physics = {
    TX_POWER_DBM: 20,     // 發射功率（100 mW）
    ANTENNA_GAIN_DB: 4,   // 收發天線總增益
    BEAM_GAIN_DB: 4,      // 波束成形增益
    CLUTTER_DB: 6,        // 室內家具、人體等雜散損耗
    NOISE_FIGURE_DB: 6,   // 接收機雜訊指數
    MAC_EFFICIENCY: 0.65, // PHY → 實際吞吐量（扣除協定開銷）
    METERS_PER_UNIT: 1.6, // 3D 場景單位 → 公尺
    MCS_TABLE,

    fspl(distanceM, freqMHz) {
      return 20 * Math.log10(Math.max(distanceM, 0.5)) + 20 * Math.log10(freqMHz) - 27.55;
    },
    noiseFloor(widthMHz) {
      return -174 + 10 * Math.log10(widthMHz * 1e6) + this.NOISE_FIGURE_DB;
    },
    pickMcs(snr) {
      return MCS_TABLE.find(m => snr >= m.minSnr) || null;
    },
    quality(rssi) {
      if (rssi >= -50) return { label: '極佳', cls: 'q-ex', pct: 100 };
      if (rssi >= -60) return { label: '良好', cls: 'q-good', pct: 80 };
      if (rssi >= -67) return { label: '可串流', cls: 'q-ok', pct: 62 };
      if (rssi >= -75) return { label: '普通', cls: 'q-fair', pct: 42 };
      if (rssi >= -85) return { label: '不穩', cls: 'q-poor', pct: 22 };
      return { label: '斷線', cls: 'q-dead', pct: 5 };
    },
    /**
     * 計算一條無線鏈路
     * @param {object} band  BANDS 其中之一
     * @param {object} o     { wall, distanceM, beamforming, ofdma, clients }
     */
    link(band, o) {
      const wallLoss = band.wallLoss[o.wall || 'none'] || 0;
      const path = this.fspl(o.distanceM, band.centerMHz);
      const beam = o.beamforming ? this.BEAM_GAIN_DB : 0;
      const rssi = this.TX_POWER_DBM + this.ANTENNA_GAIN_DB + beam - path - this.CLUTTER_DB + wallLoss;
      const noise = this.noiseFloor(band.widthMHz);
      const snr = rssi - noise;
      const mcs = this.pickMcs(snr);
      const phy = mcs ? band.maxPhy * (mcs.eff / 10) : 0;
      const throughput = phy * this.MAC_EFFICIENCY;
      const clients = o.clients || 1;
      const contention = o.ofdma ? clients * 0.12 : clients * 1.5;
      const retry = Math.max(0, 30 - snr) * 0.35;
      const latency = mcs ? band.baseLatency + contention + retry : Infinity;
      return {
        rssi: Math.round(rssi * 10) / 10,
        noise: Math.round(noise * 10) / 10,
        snr: Math.round(snr * 10) / 10,
        pathLoss: Math.round(path * 10) / 10,
        wallLoss, beam, mcs, phy, throughput, latency,
        quality: this.quality(rssi)
      };
    },
    dbmToMw(dbm) { return Math.pow(10, dbm / 10); },
    mwToDbm(mw) { return 10 * Math.log10(mw); },
    wavelengthCm(freqGHz) { return (3e8 / (freqGHz * 1e9)) * 100; }
  };

  // 工具：格式化 mW（自動挑選單位）
  function formatPower(mw) {
    if (mw >= 1000) return `${(mw / 1000).toPrecision(3)} W`;
    if (mw >= 1) return `${mw.toPrecision(3)} mW`;
    if (mw >= 1e-3) return `${(mw * 1e3).toPrecision(3)} µW`;
    if (mw >= 1e-6) return `${(mw * 1e6).toPrecision(3)} nW`;
    return `${(mw * 1e9).toPrecision(3)} pW`;
  }

  window.WL = Object.assign(window.WL || {}, { Store, Tween, Ease, AudioFX, Speech, Physics, formatPower });
})();
