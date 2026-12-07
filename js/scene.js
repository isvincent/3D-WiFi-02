/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — Three.js 3D 場景
 *   需先載入：three.min.js (r128)、OrbitControls.js、data.js、engine.js
 *   對外 API：WL.Scene.init / moveCamera / focusPart / animateExplode ...
 * ========================================================================= */
(function () {
  'use strict';

  // 離線且 CDN 尚未快取時，Three.js 可能載入失敗：交由 ui.js 顯示替代畫面
  if (!window.THREE || !window.THREE.OrbitControls) {
    console.warn('Three.js 未載入，3D 場景停用');
    window.WL.Scene = null;
    return;
  }

  const D = window.WIFI_DATA;
  const { Tween, Physics } = window.WL;
  const S = () => window.WL.state; // 由 ui.js 建立的全域狀態

  let scene, camera, renderer, controls, clock;
  let hemiLight, dirLight;
  let container, labelsLayer;
  let quality = 'high';

  const interactive = [];       // 可點擊物件
  const partGroups = {};        // 9 大零件群組
  const antennaPivots = [];
  const holoRings = [];
  const ledDots = [];
  const serverLeds = [];
  const waveRings = [];
  const fiberPackets = [];
  const ofdmaPackets = [];
  const characterModels = [];
  const screens = [];
  const labels = [];

  let fanBlades, socPulse, highlightBox, selectedGroup = null;
  let wallMesh, rebarGroup, deskGroup, robotGroup, robotRadar;
  let beamToRobot, beamToLaptop;
  const wallTextures = {};

  // 重複使用的向量，避免每幀配置記憶體
  const ROUTER_ORIGIN = new THREE.Vector3(0, 2.0, 0);
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const laptopTarget = new THREE.Vector3(-7.2, 1.45, -0.6);

  let lastScreenUpdate = 0;
  let pointerDirty = false;
  let lastPointerEvent = null;

  // =======================================================================
  // 初始化
  // =======================================================================
  function init(el, opts = {}) {
    container = el;
    labelsLayer = opts.labelsLayer;
    quality = opts.quality || 'high';
    Scene.onPick = opts.onPick || (() => {});

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      console.error('WebGL 初始化失敗', e);
      return false;
    }
    if (!renderer.getContext()) return false;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b14);
    scene.fog = new THREE.FogExp2(0x060b14, 0.022);

    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    const ov = D.CAMERA_VIEWS.overview;
    camera.position.set(ov.pos.x, ov.pos.y, ov.pos.z);

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', 'Wi-Fi 路由器 3D 互動場景');
    renderer.domElement.setAttribute('role', 'img');

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.2;
    controls.maxDistance = 26;
    controls.autoRotateSpeed = 0.8;
    controls.target.set(ov.target.x, ov.target.y, ov.target.z);

    buildLights();
    buildLab();
    buildRouter();
    buildWallAndDevices();
    buildScreens();
    buildCharacters();
    buildEmVisuals();
    buildLabels();

    highlightBox = new THREE.BoxHelper(new THREE.Object3D(), 0x38bdf8);
    highlightBox.visible = false;
    scene.add(highlightBox);

    setQuality(quality);
    applyCameraFit(true);
    setupPointer();
    resize();

    window.addEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

    clock = new THREE.Clock();
    renderer.setAnimationLoop(loop);
    return true;
  }

  function buildLights() {
    hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.75);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight.position.set(8, 14, 9);
    dirLight.castShadow = true;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 35;
    const d = 14;
    Object.assign(dirLight.shadow.camera, { left: -d, right: d, top: d, bottom: -d });
    scene.add(dirLight);

    const stage = new THREE.PointLight(0x38bdf8, 1.6, 12);
    stage.position.set(0, 4.5, 0);
    scene.add(stage);
    const a1 = new THREE.PointLight(0xa855f7, 0.9, 14);
    a1.position.set(-6, 4, -3);
    scene.add(a1);
    const a2 = new THREE.PointLight(0x10b981, 0.8, 14);
    a2.position.set(6, 4, -4);
    scene.add(a2);
  }

  // =======================================================================
  // 程式化紋理
  // =======================================================================
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function floorTexture() {
    const tex = canvasTex(512, 512, (ctx) => {
      ctx.fillStyle = '#0b1324';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(56,189,248,0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(56,189,248,0.25)';
      for (let x = 0; x <= 512; x += 64) for (let y = 0; y <= 512; y += 64) ctx.fillRect(x - 2, y - 2, 4, 4);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  function pcbTexture() {
    return canvasTex(512, 512, (ctx) => {
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      for (let i = 0; i < 48; i++) {
        const x1 = Math.random() * 512, y1 = Math.random() * 512;
        const x2 = x1 + (Math.random() - 0.5) * 180;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y1);
        ctx.lineTo(x2, y1 + (Math.random() - 0.5) * 140); ctx.stroke();
      }
      ctx.fillStyle = '#fbbf24';
      for (let i = 0; i < 90; i++) {
        ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 512, 3, 0, Math.PI * 2); ctx.fill();
      }
    });
  }

  function getWallTexture(kind) {
    if (wallTextures[kind]) return wallTextures[kind];
    let tex;
    if (kind === 'wood') {
      tex = canvasTex(256, 256, (ctx) => {
        ctx.fillStyle = '#92400e'; ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = 'rgba(120,53,15,0.5)';
        for (let i = 0; i < 40; i++) ctx.fillRect(0, i * 6.5, 256, 2.5);
      });
    } else if (kind === 'brick') {
      tex = canvasTex(256, 256, (ctx) => {
        ctx.fillStyle = '#d6d3d1'; ctx.fillRect(0, 0, 256, 256);
        for (let r = 0; r < 8; r++) {
          for (let c = -1; c < 5; c++) {
            const off = r % 2 ? 32 : 0;
            ctx.fillStyle = ['#b45309', '#9a3412', '#c2410c'][(r + c + 3) % 3];
            ctx.fillRect(c * 64 + off + 3, r * 32 + 3, 58, 26);
          }
        }
      });
    } else {
      tex = canvasTex(256, 256, (ctx) => {
        ctx.fillStyle = '#64748b'; ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 1200; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
          ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
        }
      });
    }
    wallTextures[kind] = tex;
    return tex;
  }

  const stdMat = (o) => new THREE.MeshStandardMaterial(o);
  const basicMat = (o) => new THREE.MeshBasicMaterial(o);

  // =======================================================================
  // 實驗室場景：地板、展台、機櫃、光纖
  // =======================================================================
  function buildLab() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      stdMat({ map: floorTexture(), roughness: 0.35, metalness: 0.4 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const stage = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 0.35, 48), stdMat({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 }));
    base.position.y = 0.175;
    base.receiveShadow = true;
    stage.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.12, 48), stdMat({ color: 0x0f172a, metalness: 0.9, roughness: 0.2 }));
    top.position.y = 0.41;
    stage.add(top);
    [2.55, 2.1, 1.5].forEach((r, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 12, 64), basicMat({ color: i === 1 ? 0xa855f7 : 0x38bdf8, transparent: true, opacity: 0.85 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.48 + i * 0.02;
      stage.add(ring);
      holoRings.push(ring);
    });
    scene.add(stage);

    // 伺服器機櫃（含光纖數據機 ONT）
    const rack = new THREE.Group();
    rack.position.set(4.8, 0, -5.8);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.2, 1.4), stdMat({ color: 0x111827, metalness: 0.7, roughness: 0.35 }));
    body.position.y = 2.1;
    body.castShadow = true;
    rack.add(body);
    const slotGeo = new THREE.BoxGeometry(1.75, 0.32, 0.08);
    const slotMat = stdMat({ color: 0x1f2937, metalness: 0.6, roughness: 0.4 });
    const ledGeo = new THREE.SphereGeometry(0.035, 8, 8);
    const ledG = basicMat({ color: 0x10b981 });
    const ledB = basicMat({ color: 0x38bdf8 });
    for (let i = 0; i < 8; i++) {
      const slot = new THREE.Mesh(slotGeo, slotMat);
      slot.position.set(0, 0.7 + i * 0.44, 0.7);
      rack.add(slot);
      for (let j = 0; j < 4; j++) {
        const led = new THREE.Mesh(ledGeo, j % 2 === 0 ? ledG : ledB);
        led.position.set(-0.65 + j * 0.18, 0.7 + i * 0.44, 0.76);
        rack.add(led);
        serverLeds.push(led);
      }
    }
    scene.add(rack);

    const fiberCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(4.2, 1.2, -5.1),
      new THREE.Vector3(3.2, 0.15, -3.5),
      new THREE.Vector3(1.2, 0.15, -2.4),
      new THREE.Vector3(0, 1.2, -1.2)
    ]);
    scene.add(new THREE.Mesh(
      new THREE.TubeGeometry(fiberCurve, 40, 0.045, 8, false),
      stdMat({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7, roughness: 0.3 })
    ));
    const pktGeo = new THREE.SphereGeometry(0.09, 10, 10);
    const pktMat = basicMat({ color: 0x38bdf8 });
    for (let i = 0; i < 6; i++) {
      const pkt = new THREE.Mesh(pktGeo, pktMat);
      scene.add(pkt);
      fiberPackets.push({ mesh: pkt, curve: fiberCurve, t: i / 6 });
    }
  }

  // =======================================================================
  // 主角：Wi-Fi 7 路由器（9 大零件）
  // =======================================================================
  function buildRouter() {
    const root = new THREE.Group();
    root.position.set(0, 1.35, 0);
    scene.add(root);

    const register = (id, grp) => {
      grp.userData = { type: 'part', id };
      partGroups[id] = grp;
      root.add(grp);
      interactive.push(grp);
    };

    // 底座
    const baseGrp = new THREE.Group();
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 1.9), stdMat({ color: 0x1e293b, metalness: 0.8, roughness: 0.35 }));
    baseMesh.position.y = -0.35;
    baseMesh.castShadow = true;
    baseGrp.add(baseMesh);
    register('bottomBase', baseGrp);

    // PCB
    const pcbGrp = new THREE.Group();
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.07, 1.75), stdMat({ map: pcbTexture(), roughness: 0.4, metalness: 0.35 }));
    pcb.castShadow = true;
    pcbGrp.add(pcb);
    const capGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12);
    const capMat = stdMat({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
    for (let i = 0; i < 6; i++) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(-0.95 + i * 0.18, 0.1, 0.65);
      pcbGrp.add(cap);
    }
    // EMI 屏蔽罩
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.45), stdMat({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.25 }));
    shield.position.set(0.55, 0.065, 0.62);
    pcbGrp.add(shield);
    register('pcbBoard', pcbGrp);

    // SoC
    const socGrp = new THREE.Group();
    const socBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.58), stdMat({ color: 0x0f172a, metalness: 0.6, roughness: 0.25 }));
    socBase.position.y = 0.08;
    socGrp.add(socBase);
    const socDie = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), stdMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.1 }));
    socDie.position.y = 0.13;
    socGrp.add(socDie);
    socPulse = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 32), basicMat({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
    socPulse.rotation.x = -Math.PI / 2;
    socPulse.position.y = 0.15;
    socGrp.add(socPulse);
    register('socChip', socGrp);

    // RF 前端
    const rfGrp = new THREE.Group();
    const chipGeo = new THREE.BoxGeometry(0.32, 0.08, 0.32);
    const chipMat = stdMat({ color: 0x334155, metalness: 0.85, roughness: 0.2 });
    const accGeo = new THREE.BoxGeometry(0.18, 0.02, 0.18);
    const accMat = basicMat({ color: 0xa855f7 });
    [[-0.75, -0.45], [-0.75, 0.15], [0.75, -0.45], [0.75, 0.15]].forEach(([x, z]) => {
      const chip = new THREE.Mesh(chipGeo, chipMat);
      chip.position.set(x, 0.08, z);
      rfGrp.add(chip);
      const acc = new THREE.Mesh(accGeo, accMat);
      acc.position.set(x, 0.125, z);
      rfGrp.add(acc);
    });
    register('rfFrontend', rfGrp);

    // 散熱鰭片 + 風扇
    const heatGrp = new THREE.Group();
    const finGeo = new THREE.BoxGeometry(0.04, 0.22, 1.35);
    const finMat = stdMat({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 });
    for (let i = -5; i <= 5; i++) {
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(i * 0.16, 0.32, 0);
      heatGrp.add(fin);
    }
    const housing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 10, 28), stdMat({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 }));
    housing.rotation.x = Math.PI / 2;
    housing.position.y = 0.45;
    heatGrp.add(housing);
    fanBlades = new THREE.Group();
    fanBlades.position.y = 0.45;
    fanBlades.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), stdMat({ color: 0x38bdf8, metalness: 0.8, roughness: 0.2 })));
    const bladeGeo = new THREE.BoxGeometry(0.32, 0.02, 0.09);
    const bladeMat = stdMat({ color: 0x475569, metalness: 0.7, roughness: 0.25 });
    for (let b = 0; b < 7; b++) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      const a = (b / 7) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2);
      blade.rotation.y = -a;
      blade.rotation.x = 0.35;
      fanBlades.add(blade);
    }
    heatGrp.add(fanBlades);
    register('heatsinkFan', heatGrp);

    // LED 模組
    const ledGrp = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.12), stdMat({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 }));
    bar.position.set(0, 0.22, 0.92);
    ledGrp.add(bar);
    const dotGeo = new THREE.SphereGeometry(0.035, 10, 10);
    [0x10b981, 0x38bdf8, 0xf59e0b, 0x06b6d4, 0xa855f7].forEach((col, i) => {
      const dot = new THREE.Mesh(dotGeo, basicMat({ color: col }));
      dot.position.set(-0.48 + i * 0.24, 0.22, 0.99);
      ledGrp.add(dot);
      ledDots.push(dot);
    });
    register('ledModule', ledGrp);

    // I/O 連接埠
    const ioGrp = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.18), stdMat({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 }));
    back.position.set(0, 0.05, -0.95);
    ioGrp.add(back);
    const portGeo = new THREE.BoxGeometry(0.22, 0.18, 0.12);
    for (let p = 0; p < 5; p++) {
      const port = new THREE.Mesh(portGeo, stdMat({ color: p === 0 ? 0x0284c7 : 0xf59e0b, metalness: 0.5, roughness: 0.4 }));
      port.position.set(-0.75 + p * 0.34, 0.05, -1.02);
      ioGrp.add(port);
    }
    register('ioPorts', ioGrp);

    // 8 支天線
    const antGrp = new THREE.Group();
    const stickGeo = new THREE.BoxGeometry(0.1, 1.55, 0.16);
    const stickMat = stdMat({ color: 0x0f172a, metalness: 0.7, roughness: 0.25 });
    const tipGeo = new THREE.BoxGeometry(0.11, 0.12, 0.17);
    const tipMat = basicMat({ color: 0x38bdf8 });
    [
      [-1.35, -0.65, -0.25], [-1.35, 0.0, -0.25], [-1.35, 0.65, -0.25],
      [1.35, -0.65, 0.25], [1.35, 0.0, 0.25], [1.35, 0.65, 0.25],
      [-0.55, -1.05, 0], [0.55, -1.05, 0]
    ].forEach(([x, z, tilt]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.1, z);
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.position.y = 0.75;
      stick.castShadow = true;
      pivot.add(stick);
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 1.48;
      pivot.add(tip);
      pivot.userData = { baseTilt: tilt, baseX: x, baseZ: z };
      pivot.rotation.z = tilt;
      antGrp.add(pivot);
      antennaPivots.push(pivot);
    });
    register('antennas', antGrp);

    // 上蓋
    const cover = new THREE.Group();
    const coverMain = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 2.0), stdMat({ color: 0x111827, metalness: 0.65, roughness: 0.28 }));
    coverMain.position.y = 0.66;
    coverMain.castShadow = true;
    cover.add(coverMain);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.03, 0.08), basicMat({ color: 0x38bdf8 }));
    trim.position.set(0, 0.79, 0.55);
    cover.add(trim);
    const ventGeo = new THREE.BoxGeometry(1.6, 0.02, 0.05);
    const ventMat = stdMat({ color: 0x020617, roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const vent = new THREE.Mesh(ventGeo, ventMat);
      vent.position.set(0, 0.785, -0.65 + i * 0.18);
      cover.add(vent);
    }
    register('topCover', cover);
  }

  // =======================================================================
  // 穿牆實測區：牆、書桌筆電、掃地機器人
  // =======================================================================
  function buildWallAndDevices() {
    wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 3.4, 5.2),
      stdMat({ map: getWallTexture('wood'), transparent: true, opacity: 0.78, roughness: 0.6 })
    );
    wallMesh.position.set(-4.0, 1.7, -1.2);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    scene.add(wallMesh);

    rebarGroup = new THREE.Group();
    rebarGroup.position.copy(wallMesh.position);
    const rebarMat = stdMat({ color: 0x334155, metalness: 0.9, roughness: 0.3 });
    const barGeoV = new THREE.CylinderGeometry(0.025, 0.025, 3.2, 8);
    const barGeoH = new THREE.CylinderGeometry(0.025, 0.025, 5.0, 8);
    for (let i = -2; i <= 2; i++) {
      const v = new THREE.Mesh(barGeoV, rebarMat);
      v.position.set(0, 0, i * 1.0);
      rebarGroup.add(v);
    }
    for (let j = -1; j <= 1; j++) {
      const h = new THREE.Mesh(barGeoH, rebarMat);
      h.rotation.x = Math.PI / 2;
      h.position.set(0, j * 1.0, 0);
      rebarGroup.add(h);
    }
    rebarGroup.visible = false;
    scene.add(rebarGroup);

    deskGroup = new THREE.Group();
    deskGroup.position.set(-7.2, 0, -0.8);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 3.0), stdMat({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 }));
    deskTop.position.y = 1.15;
    deskTop.castShadow = true;
    deskGroup.add(deskTop);
    const legGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
    const legMat = stdMat({ color: 0x475569, metalness: 0.8 });
    [[-0.8, -1.3], [0.8, -1.3], [-0.8, 1.3], [0.8, 1.3]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(x, 0.575, z);
      deskGroup.add(leg);
    });
    const lapBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.78), stdMat({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 }));
    lapBase.position.set(0, 1.22, 0.2);
    deskGroup.add(lapBase);
    const lapScreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.78), stdMat({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.65 }));
    lapScreen.position.set(-0.26, 1.46, 0.2);
    lapScreen.rotation.z = 0.2;
    deskGroup.add(lapScreen);
    scene.add(deskGroup);

    robotGroup = new THREE.Group();
    const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.18, 32), stdMat({ color: 0xf8fafc, metalness: 0.4, roughness: 0.25 }));
    rBody.position.y = 0.1;
    rBody.castShadow = true;
    robotGroup.add(rBody);
    robotRadar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 16), stdMat({ color: 0x0f172a, emissive: 0x06b6d4, emissiveIntensity: 0.5 }));
    robotRadar.position.y = 0.22;
    robotGroup.add(robotRadar);
    robotGroup.position.set(2.5, 0, 4.2);
    scene.add(robotGroup);
  }

  // =======================================================================
  // 4 座 3D 監控螢幕
  // =======================================================================
  function buildScreens() {
    [
      { title: 'RF 頻譜分析儀', x: -5.4, z: -7.0, rotY: 0.22, type: 'spectrum' },
      { title: '即時吞吐量與延遲', x: -1.8, z: -7.5, rotY: 0.06, type: 'throughput' },
      { title: '封包與 WPA3 加密', x: 1.8, z: -7.5, rotY: -0.06, type: 'packet' },
      { title: '硬體健康與散熱', x: 5.4, z: -7.0, rotY: -0.22, type: 'health' }
    ].forEach(cfg => {
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 320;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
        const g = new THREE.Group();
      g.position.set(cfg.x, 3.1, cfg.z);
      g.rotation.y = cfg.rotY;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.15, 0.12), stdMat({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 })));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.96), basicMat({ map: tex, toneMapped: false }));
      face.position.z = 0.07;
      g.add(face);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.1, 12), stdMat({ color: 0x334155, metalness: 0.8 }));
      stand.position.y = -2.05;
      g.add(stand);
      scene.add(g);
      screens.push({ canvas, ctx, tex, ...cfg });
    });
  }

  function drawScreens(t) {
    const st = S();
    const band = D.BANDS[st.band];
    const L = st.link || {};
    const m = st.metrics;
    const FONT = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
    const MONO = '"JetBrains Mono",Consolas,monospace';
    screens.forEach(sc => {
      const { ctx, canvas, type, title, tex } = sc;
      ctx.fillStyle = '#071122';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f2544';
      ctx.fillRect(0, 0, canvas.width, 42);
      ctx.fillStyle = '#38bdf8';
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(title, 16, 28);
      ctx.fillStyle = band.hex;
      ctx.font = `bold 16px ${MONO}`;
      ctx.fillText(band.name, 420, 27);

      if (type === 'spectrum') {
        ctx.strokeStyle = 'rgba(148,163,184,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(20, 250); ctx.lineTo(492, 250); ctx.stroke();
        // 雜訊底線
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(244,63,94,0.7)';
        ctx.beginPath(); ctx.moveTo(20, 232); ctx.lineTo(492, 232); ctx.stroke();
        ctx.setLineDash([]);
        const width = band.widthMHz / 320; // 頻寬越大，鐘形越寬
        const amp = Math.max(10, Math.min(150, (L.snr || 0) * 3.6));
        ctx.strokeStyle = band.hex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 20; x < 492; x += 4) {
          const n = (x - 256) / (60 + width * 140);
          const plateau = Math.exp(-Math.pow(Math.abs(n), 4) * 2.2);
          const noise = Math.sin(x * 0.12 + t * 5) * 5 + Math.cos(x * 0.31 - t * 3) * 4;
          const y = 232 - plateau * amp - noise;
          if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.font = `15px ${MONO}`;
        ctx.fillText(`頻寬 ${band.widthMHz} MHz   雜訊底 ${L.noise ?? '--'} dBm`, 20, 278);
        ctx.fillText(`SNR ${L.snr ?? '--'} dB   ${L.mcs ? L.mcs.mod : '無法連線'}`, 20, 302);
      } else if (type === 'throughput') {
        ctx.fillStyle = '#f8fafc';
        ctx.font = `bold 46px ${MONO}`;
        ctx.fillText(`${Math.round(L.throughput || 0).toLocaleString()} Mbps`, 24, 112);
        ctx.font = `19px ${MONO}`;
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`延遲 ${isFinite(L.latency) ? L.latency.toFixed(1) + ' ms' : '斷線'}`, 24, 152);
        ctx.fillStyle = (L.rssi ?? -99) < -75 ? '#f43f5e' : '#10b981';
        ctx.fillText(`牆後 RSSI ${L.rssi ?? '--'} dBm（${L.quality ? L.quality.label : '--'}）`, 24, 184);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const jitter = isFinite(L.latency) ? Math.min(30, L.latency) : 30;
        for (let i = 0; i < 40; i++) {
          const px = 24 + i * 11.5;
          const py = 280 - Math.sin(t * 3 + i * 0.4) * jitter * 0.6 - 18;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (type === 'packet') {
        ctx.fillStyle = '#10b981';
        ctx.font = `bold 19px ${MONO}`;
        ctx.fillText('WPA3-SAE · AES-CCMP 加密中', 20, 84);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = `15px ${MONO}`;
        const seq = Math.floor(t * 25) % 9999;
        ctx.fillText(`PKT #${String(seq).padStart(4, '0')}  192.168.1.1 → 192.168.1.104`, 20, 124);
        ctx.fillText(`OFDMA 資源單元 RU（${st.clients} 台裝置）`, 20, 164);
        const colors = ['#f59e0b', '#06b6d4', '#a855f7', '#10b981'];
        for (let i = 0; i < 12; i++) {
          const on = st.ofdma || i === Math.floor(t * 4) % 12;
          ctx.fillStyle = on ? colors[(i + Math.floor(t * 2)) % 4] : '#1e293b';
          ctx.fillRect(20 + i * 39, 182, 33, 52);
        }
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Beamforming ${st.beamforming ? 'ON ' : 'OFF'} | OFDMA ${st.ofdma ? 'ON' : 'OFF'}`, 20, 280);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.font = `22px ${MONO}`;
        ctx.fillText(`SoC 溫度  ${m.socTemp.toFixed(1)} °C`, 24, 92);
        ctx.fillText(`CPU 負載  ${Math.round(m.cpuLoad)} %`, 24, 136);
        ctx.fillText(`散熱風扇  ${Math.round(m.fanRpm)} RPM`, 24, 180);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`連線裝置  ${st.clients} 台`, 24, 224);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(24, 262, 460, 18);
        ctx.fillStyle = m.socTemp > 60 ? '#f59e0b' : '#10b981';
        ctx.fillRect(24, 262, Math.min(460, (m.socTemp - 30) * 11), 18);
      }
      tex.needsUpdate = true;
    });
  }

  // =======================================================================
  // 4 位教學角色
  // =======================================================================
  function buildCharacters() {
    const legGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.85, 12);
    const legMat = stdMat({ color: 0x1e293b, roughness: 0.7 });
    const armGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.62, 10);
    const skin = stdMat({ color: 0xfde68a, roughness: 0.5 });
    D.CHARACTERS.forEach(c => {
      const g = new THREE.Group();
      g.position.set(c.pos.x, c.pos.y, c.pos.z);
      g.rotation.y = c.rotY;
      g.userData = { type: 'character', id: c.id };
      const suit = stdMat({ color: c.suitColor, roughness: 0.5 });

      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), basicMat({ color: c.color, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);
      [-0.14, 0.14].forEach(x => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(x, 0.425, 0);
        leg.castShadow = true;
        g.add(leg);
      });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.82, 16), suit);
      torso.position.y = 1.24;
      torso.castShadow = true;
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), skin);
      head.position.y = 1.85;
      head.castShadow = true;
      g.add(head);
      const rightArm = new THREE.Mesh(armGeo, suit);
      rightArm.position.set(0.32, 1.32, 0);
      rightArm.rotation.z = -0.35;
      g.add(rightArm);
      const leftArm = new THREE.Mesh(armGeo, suit);
      leftArm.position.set(-0.32, 1.26, 0);
      leftArm.rotation.z = 0.25;
      g.add(leftArm);

      scene.add(g);
      interactive.push(g);
      characterModels.push({ group: g, rightArm, ring, phase: Math.random() * Math.PI * 2 });
    });
  }

  // =======================================================================
  // 電磁波、波束成形、OFDMA 封包
  // =======================================================================
  function buildEmVisuals() {
    const ringGeo = new THREE.TorusGeometry(1.0, 0.035, 10, 48);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(ringGeo, basicMat({ color: 0x06b6d4, transparent: true, opacity: 0.6, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.9, 0);
      scene.add(ring);
      waveRings.push({ mesh: ring, phase: i / 4 });
    }

    const beamGeo = new THREE.ConeGeometry(0.65, 1, 20, 1, true);
    beamGeo.translate(0, -0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    beamToRobot = new THREE.Mesh(beamGeo, basicMat({ color: 0x06b6d4, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    beamToLaptop = new THREE.Mesh(beamGeo, basicMat({ color: 0x06b6d4, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    scene.add(beamToRobot, beamToLaptop);

    const pktGeo = new THREE.SphereGeometry(0.08, 10, 10);
    const cols = [0xf59e0b, 0x06b6d4, 0xa855f7, 0x10b981].map(c => basicMat({ color: c }));
    for (let i = 0; i < 12; i++) {
      const pkt = new THREE.Mesh(pktGeo, cols[i % 4]);
      scene.add(pkt);
      ofdmaPackets.push({ mesh: pkt, toRobot: i % 2 === 0, t: i / 12 });
    }
  }

  // =======================================================================
  // HTML 懸浮標籤（角色、零件編號、裝置訊號）
  // =======================================================================
  function addLabel(el, getPos, opts = {}) {
    labelsLayer.appendChild(el);
    labels.push({ el, getPos, visible: opts.visible || (() => true) });
  }

  function buildLabels() {
    if (!labelsLayer) return;
    D.CHARACTERS.forEach(c => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'float-label char-label';
      el.innerHTML = `<span class="dot" style="background:${c.color}"></span><span>${c.name}</span><span class="role">· ${c.role}</span>`;
      el.addEventListener('click', () => Scene.onPick('character', c.id));
      const p = new THREE.Vector3(c.pos.x, 2.35, c.pos.z);
      addLabel(el, () => p);
    });

    D.PARTS.forEach(part => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'float-label part-label';
      el.textContent = part.no;
      el.title = part.name;
      el.setAttribute('aria-label', `零件 ${part.no}：${part.name}`);
      el.addEventListener('click', () => Scene.onPick('part', part.id));
      const tmp = new THREE.Vector3();
      addLabel(el, () => {
        partGroups[part.id].getWorldPosition(tmp);
        tmp.x += 1.55; tmp.y += 0.25;
        return tmp;
      }, { visible: () => S().explode > 0.4 });
    });

    const robotEl = document.createElement('div');
    robotEl.className = 'float-label device-label';
    Scene.robotLabel = robotEl;
    const rp = new THREE.Vector3();
    addLabel(robotEl, () => rp.set(robotGroup.position.x, 0.8, robotGroup.position.z));

    const lapEl = document.createElement('div');
    lapEl.className = 'float-label device-label';
    Scene.laptopLabel = lapEl;
    const lp = new THREE.Vector3();
    addLabel(lapEl, () => lp.set(laptopTarget.x, 2.0, laptopTarget.z));
  }

  function updateLabels() {
    const st = S();
    labelsLayer.hidden = !st.labelsEnabled;
    if (!st.labelsEnabled) return;
    const rect = renderer.domElement.getBoundingClientRect();
    labels.forEach(l => {
      if (!l.visible()) { l.el.style.display = 'none'; return; }
      _v1.copy(l.getPos()).project(camera);
      if (_v1.z > 1 || Math.abs(_v1.x) > 1.1 || Math.abs(_v1.y) > 1.1) { l.el.style.display = 'none'; return; }
      l.el.style.display = '';
      const x = (_v1.x * 0.5 + 0.5) * rect.width;
      const y = (-_v1.y * 0.5 + 0.5) * rect.height;
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  // =======================================================================
  // 互動：點擊與滑鼠懸停（拖曳不誤觸）
  // =======================================================================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pick(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactive, true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o && !o.userData.type && o.parent) o = o.parent;
    return o && o.userData.type ? o.userData : null;
  }

  function setupPointer() {
    const el = renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; window.WL.AudioFX.unlock(); });
    el.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 6) return;
      const hit = pick(e);
      if (hit) Scene.onPick(hit.type, hit.id);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      lastPointerEvent = e;
      pointerDirty = true;
    });
    // 使用者手動操作鏡頭時，中斷進行中的鏡頭動畫
    controls.addEventListener('start', () => Tween.cancel('camPos', 'camTarget'));
  }

  function processHover() {
    if (!pointerDirty || !lastPointerEvent) return;
    pointerDirty = false;
    const hit = pick(lastPointerEvent);
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  }

  // =======================================================================
  // 對外操作
  // =======================================================================
  function applyExplode(v) {
    const st = S();
    st.explode = v;
    D.PARTS.forEach(p => {
      const g = partGroups[p.id];
      if (g) g.position.set(p.explodeOffset.x * v, p.explodeOffset.y * v, p.explodeOffset.z * v);
    });
    antennaPivots.forEach(pv => {
      const { baseTilt, baseX, baseZ } = pv.userData;
      pv.position.x = baseX * (1 + v * 0.45);
      pv.position.z = baseZ * (1 + v * 0.45);
      pv.rotation.z = baseTilt * (1 + v * 1.4);
    });
    if (Scene.onExplode) Scene.onExplode(v);
  }

  function animateExplode(target, duration = 1.1) {
    window.WL.AudioFX.servo(target);
    const st = S();
    const proxy = { v: st.explode };
    Tween.to(proxy, { v: target }, { duration, channel: 'explode', onUpdate: () => applyExplode(proxy.v) });
  }

  /** 依螢幕比例自動拉遠鏡頭，讓直式手機也能完整看到場景 */
  function fitFactor() {
    const aspect = camera.aspect || 1;
    return aspect >= 1.2 ? 1 : Math.min(1.75, 1 + (1.2 - aspect) * 0.9);
  }

  let camSeq = 0; // 每次新的鏡頭指令都會讓舊的延遲指令失效
  function moveCamera(view, duration = 1.0) {
    camSeq++;
    moveCam(view, duration);
  }

  function moveCam(view, duration = 1.0) {
    const v = typeof view === 'string' ? D.CAMERA_VIEWS[view] : view;
    if (!v) return;
    const f = fitFactor();
    const pos = {
      x: v.target.x + (v.pos.x - v.target.x) * f,
      y: v.target.y + (v.pos.y - v.target.y) * f,
      z: v.target.z + (v.pos.z - v.target.z) * f
    };
    Tween.to(camera.position, pos, { duration, channel: 'camPos', ease: 'inOutQuad' });
    Tween.to(controls.target, { ...v.target }, { duration, channel: 'camTarget', ease: 'inOutQuad' });
  }

  function applyCameraFit(instant) {
    if (!instant) return;
    const v = D.CAMERA_VIEWS.overview;
    const f = fitFactor();
    camera.position.set(
      v.target.x + (v.pos.x - v.target.x) * f,
      v.target.y + (v.pos.y - v.target.y) * f,
      v.target.z + (v.pos.z - v.target.z) * f
    );
  }

  function focusPart(id) {
    const g = partGroups[id];
    if (!g) return;
    const seq = ++camSeq;
    const go = () => {
      if (seq !== camSeq) return;
      g.getWorldPosition(_v2);
      moveCam({ pos: { x: _v2.x + 2.8, y: _v2.y + 1.8, z: _v2.z + 3.2 }, target: { x: _v2.x, y: _v2.y, z: _v2.z } });
    };
    if (S().explode < 0.35) { animateExplode(0.85); setTimeout(go, 450); } else go();
    selectedGroup = g;
    highlightBox.visible = true;
  }

  function focusCharacter(id) {
    const c = D.CHARACTERS.find(x => x.id === id);
    if (!c) return;
    clearHighlight();
    moveCamera({ pos: { x: c.pos.x + 2.4, y: 2.4, z: c.pos.z + 3.2 }, target: { x: c.pos.x, y: 1.4, z: c.pos.z } });
  }

  function clearHighlight() {
    selectedGroup = null;
    if (highlightBox) highlightBox.visible = false;
  }

  /** 頻段 / 牆面 / 距離等狀態改變後，更新 3D 外觀 */
  function syncEnvironment() {
    const st = S();
    const band = D.BANDS[st.band];
    waveRings.forEach(w => w.mesh.material.color.setHex(band.color));
    beamToRobot.material.color.setHex(band.color);
    beamToLaptop.material.color.setHex(band.color);

    if (st.wall === 'none') {
      wallMesh.visible = false;
      rebarGroup.visible = false;
    } else {
      wallMesh.visible = true;
      rebarGroup.visible = st.wall === 'concrete';
      wallMesh.material.map = getWallTexture(st.wall);
      wallMesh.material.opacity = st.wall === 'wood' ? 0.72 : st.wall === 'brick' ? 0.8 : 0.86;
      wallMesh.material.needsUpdate = true;
    }

    const x = -(st.distance / Physics.METERS_PER_UNIT) - 0.9;
    deskGroup.position.x = x;
    laptopTarget.set(x, 1.45, -0.6);
  }

  function setTheme(theme) {
    if (!scene) return;
    const light = theme === 'light';
    const bg = light ? 0xdbeafe : 0x060b14;
    scene.background.setHex(bg);
    scene.fog.color.setHex(bg);
    scene.fog.density = light ? 0.015 : 0.022;
    hemiLight.intensity = light ? 1.45 : 0.75;
  }

  function setQuality(q) {
    quality = q;
    if (!renderer) return;
    const high = q === 'high';
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(high ? Math.min(dpr, 2) : 1);
    renderer.shadowMap.enabled = high;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    dirLight.castShadow = high;
    dirLight.shadow.mapSize.set(high ? 2048 : 512, high ? 2048 : 512);
    if (dirLight.shadow.map) { dirLight.shadow.map.dispose(); dirLight.shadow.map = null; }
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }

  function resize() {
    if (!renderer) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 58 : 48;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  // =======================================================================
  // 主動畫迴圈
  // =======================================================================
  let simTime = 0;
  function loop() {
    const dt = Math.min(clock.getDelta(), 0.05);
    simTime += dt;
    const t = simTime;
    const st = S();

    Tween.update(performance.now());
    controls.autoRotate = st.autoRotate;
    controls.update();
    processHover();

    const motion = st.reducedMotion ? 0.35 : 1;

    holoRings.forEach((r, i) => { r.rotation.z = t * (i % 2 === 0 ? 0.35 : -0.45) * motion; });
    if (fanBlades) fanBlades.rotation.y += (st.metrics.fanRpm / 12000) * motion * (dt / 0.016);
    if (socPulse) { const s = 1 + Math.sin(t * 4) * 0.12; socPulse.scale.set(s, s, 1); }
    ledDots.forEach((d, i) => { d.visible = Math.sin(t * (5 + i * 2.5)) > -0.35; });
    serverLeds.forEach((l, i) => { if (i % 3 === 0) l.visible = Math.sin(t * 8 + i) > 0; });

    // 掃地機器人巡航 + 即時訊號
    st.robotAngle += dt * 0.35 * motion;
    robotGroup.position.x = Math.cos(st.robotAngle) * 3.8 + 0.8;
    robotGroup.position.z = Math.sin(st.robotAngle) * 2.4 + 3.2;
    robotRadar.rotation.y += 0.12 * motion;

    if (Scene.robotLabel && Math.floor(t * 6) !== Math.floor((t - dt) * 6)) {
      const dM = robotGroup.position.distanceTo(_v1.set(0, 0, 0)) * Physics.METERS_PER_UNIT;
      const rl = Physics.link(D.BANDS[st.band], { wall: 'none', distanceM: dM, beamforming: st.beamforming, ofdma: st.ofdma, clients: st.clients });
      Scene.robotLabel.textContent = `🤖 掃地機器人 ${Math.round(rl.rssi)} dBm`;
      const L = st.link;
      if (L) {
        Scene.laptopLabel.textContent = `💻 牆後筆電 ${Math.round(L.rssi)} dBm · ${L.mcs ? L.mcs.mod : '斷線'}`;
        Scene.laptopLabel.dataset.q = L.quality.cls;
      }
    }

    // 電磁波擴散
    const band = D.BANDS[st.band];
    waveRings.forEach(w => {
      w.mesh.visible = st.waves;
      if (!st.waves) return;
      w.phase = (w.phase + dt * 0.28 * band.waveSpeed * motion) % 1;
      const s = 0.6 + w.phase * 7.5;
      w.mesh.scale.set(s, s, 1);
      w.mesh.material.opacity = (1 - w.phase) * 0.65;
    });

    // 波束成形
    beamToRobot.visible = beamToLaptop.visible = st.beamforming;
    if (st.beamforming) {
      _v2.set(robotGroup.position.x, 0.35, robotGroup.position.z);
      beamToRobot.position.copy(ROUTER_ORIGIN);
      beamToRobot.scale.set(1, 1, ROUTER_ORIGIN.distanceTo(_v2));
      beamToRobot.lookAt(_v2);
      beamToLaptop.position.copy(ROUTER_ORIGIN);
      beamToLaptop.scale.set(1, 1, ROUTER_ORIGIN.distanceTo(laptopTarget));
      beamToLaptop.lookAt(laptopTarget);
      beamToLaptop.material.opacity = 0.1 + Math.max(0, Math.min(1, ((st.link?.snr ?? 0) / 45))) * 0.16;
    }

    // 光纖封包
    fiberPackets.forEach(p => {
      p.t = (p.t + dt * 0.35 * motion) % 1;
      p.curve.getPoint(p.t, p.mesh.position);
    });

    // OFDMA 封包（未開啟 OFDMA 時，只剩一顆封包輪流傳送）
    ofdmaPackets.forEach((p, i) => {
      const show = st.ofdma || i === 0;
      p.mesh.visible = show && st.link && !!st.link.mcs;
      if (!show) return;
      p.t = (p.t + dt * 0.45 * motion) % 1;
      if (p.toRobot) _v2.set(robotGroup.position.x, 0.4, robotGroup.position.z);
      else _v2.copy(laptopTarget);
      p.mesh.position.lerpVectors(ROUTER_ORIGIN, _v2, p.t);
      p.mesh.position.y += Math.sin(p.t * Math.PI) * 0.65;
    });

    characterModels.forEach(cm => {
      cm.rightArm.rotation.z = -0.35 + Math.sin(t * 2.4 + cm.phase) * 0.25 * motion;
      cm.ring.material.opacity = 0.55 + Math.sin(t * 3 + cm.phase) * 0.2;
    });

    if (selectedGroup && highlightBox.visible) highlightBox.setFromObject(selectedGroup);

    const screenInterval = quality === 'high' ? 0.066 : 0.2;
    if (t - lastScreenUpdate > screenInterval) {
      drawScreens(t);
      lastScreenUpdate = t;
    }

    updateLabels();
    if (Scene.onFrame) Scene.onFrame(t, dt);
    renderer.render(scene, camera);
  }

  const Scene = {
    init, moveCamera, focusPart, focusCharacter, clearHighlight,
    applyExplode, animateExplode, syncEnvironment, setTheme, setQuality, resize,
    onPick: null, onFrame: null, onExplode: null,
    robotLabel: null, laptopLabel: null
  };
  window.WL.Scene = Scene;
})();
