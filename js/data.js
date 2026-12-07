/* =========================================================================
 * Wi-Fi 3D 互動實驗室 — 教學資料庫
 * -------------------------------------------------------------------------
 * 所有教學文字、零件說明、課程、測驗、名詞都集中在這裡。
 * 老師只要修改本檔，就能客製化教學內容，不必動到 3D 程式。
 * ========================================================================= */
(function () {
  'use strict';

  // -----------------------------------------------------------------------
  // 1. 頻段設定（物理模型參數）
  //    centerMHz：計算路徑損耗用的中心頻率
  //    widthMHz ：頻道寬度（決定雜訊底與最高速率）
  //    maxPhy   ：2x2 串流、4096-QAM 5/6 時的理論 PHY 速率 (Mbps)
  //    wallLoss ：各材質牆面的穿透衰減 (dB，教學用近似值)
  // -----------------------------------------------------------------------
  const BANDS = {
    '2.4G': {
      key: '2.4G', name: '2.4 GHz', short: '2.4G',
      color: 0xf59e0b, hex: '#f59e0b',
      centerMHz: 2437, widthMHz: 40, maxPhy: 688,
      baseLatency: 8.0, waveSpeed: 1.4,
      wallLoss: { none: 0, wood: -3, brick: -6, concrete: -12 },
      tone: 261.63,
      tagline: '長波長・廣覆蓋',
      desc: '波長約 12.5 cm，繞射與穿牆能力最好、覆蓋最廣；但頻道窄（最多 40 MHz），而且和藍牙、微波爐共用頻段，容易被干擾。'
    },
    '5G': {
      key: '5G', name: '5 GHz', short: '5G',
      color: 0x06b6d4, hex: '#06b6d4',
      centerMHz: 5500, widthMHz: 160, maxPhy: 2882,
      baseLatency: 4.0, waveSpeed: 2.1,
      wallLoss: { none: 0, wood: -5, brick: -10, concrete: -20 },
      tone: 392.0,
      tagline: '中波長・高網速',
      desc: '波長約 6 cm，可用 80/160 MHz 寬頻道，速度與穿透力比較平衡，適合 4K 串流和線上遊戲。部分頻道需要 DFS（動態頻率選擇），用來避開氣象雷達。'
    },
    '6G': {
      key: '6G', name: '6 GHz', short: '6G',
      color: 0xa855f7, hex: '#a855f7',
      centerMHz: 6500, widthMHz: 320, maxPhy: 5765,
      baseLatency: 2.0, waveSpeed: 3.0,
      wallLoss: { none: 0, wood: -7, brick: -14, concrete: -28 },
      tone: 587.33,
      tagline: '短波長・極速',
      desc: 'Wi-Fi 6E／7 才能使用的新頻段，干擾少，Wi-Fi 7 可以用到 320 MHz 超寬頻道，速度最快；但波長最短（約 5 cm），遇到水泥牆衰減最嚴重。'
    }
  };

  const WALLS = {
    none:     { key: 'none',     name: '無阻隔',   icon: '⬜' },
    wood:     { key: 'wood',     name: '木質隔間', icon: '🪵' },
    brick:    { key: 'brick',    name: '紅磚牆',   icon: '🧱' },
    concrete: { key: 'concrete', name: '鋼筋水泥', icon: '🏗️' }
  };

  // -----------------------------------------------------------------------
  // 2. 路由器 9 大硬體零件
  // -----------------------------------------------------------------------
  const PARTS = [
    {
      id: 'topCover', no: 1, name: '上蓋外殼與散熱格柵', badge: '外觀與熱流設計',
      desc: '用阻燃工程塑膠做成幾何造型，上方的散熱格柵把熱空氣往上排出（煙囪效應）。外殼不用全金屬，是因為金屬會像「法拉第籠」一樣擋住內部天線的電磁波。',
      specs: '材質：阻燃 ABS／PC｜氣流：煙囪效應上排風',
      explodeOffset: { x: 0, y: 2.8, z: 0 }
    },
    {
      id: 'ledModule', no: 2, name: 'LED 狀態指示燈與導光模組', badge: '狀態視覺監控',
      desc: '導光柱把主機板上 SMD LED 的光引到前面板，顯示電源、WAN 連線，以及 2.4G／5G／6G 三個頻段的狀態。網路出問題時，先看燈號是最快的除錯方法。',
      specs: '燈號：PWR／WAN／2.4G／5G／6G｜功耗 < 0.2 W',
      explodeOffset: { x: 0, y: 2.1, z: 1.0 }
    },
    {
      id: 'heatsinkFan', no: 3, name: '鋁合金散熱鰭片與溫控風扇', badge: '主動式散熱系統',
      desc: '高速運算和射頻放大都會發熱。鋁合金鰭片加大散熱面積，PWM 溫控風扇的轉速會跟著 SoC 溫度自動調整（可在「監控螢幕牆」觀察轉速變化）。',
      specs: '鰭片：陽極氧化鋁｜風扇：1500–4200 RPM PWM',
      explodeOffset: { x: 0, y: 1.55, z: 0 }
    },
    {
      id: 'socChip', no: 4, name: '多核心 SoC 網路處理器', badge: '路由器的大腦',
      desc: 'SoC（系統單晶片）把 CPU、網路加速引擎、加密引擎整合在一顆晶片上，負責 NAT 位址轉換、路由、防火牆、OFDMA 排程、WPA3 加解密和 QoS 流量管理。旁邊還有 DDR 記憶體和存放韌體的 Flash。',
      specs: '示意規格：四核心 ARM 2.0 GHz｜硬體 NAT／加密加速',
      explodeOffset: { x: 0, y: 0.95, z: 0 }
    },
    {
      id: 'rfFrontend', no: 5, name: 'RF 射頻前端（PA／LNA）', badge: '數位 ↔ 電磁波',
      desc: '把數位資料「調變」成高頻電磁波（最高 4096-QAM）。PA（功率放大器）負責放大發射訊號；LNA（低雜訊放大器）負責放大遠方手機傳回來的微弱訊號，同時盡量不增加雜訊。',
      specs: '調變：BPSK ~ 4096-QAM｜FEM 前端模組 × 4',
      explodeOffset: { x: 0, y: 0.55, z: 0 }
    },
    {
      id: 'pcbBoard', no: 6, name: '多層 PCB 主機板', badge: '電路骨幹',
      desc: '6～8 層的高頻阻抗控制電路板，上面有銅箔走線、固態電容、濾波電感和 EMI 金屬屏蔽罩，讓高速訊號不互相干擾。',
      specs: '層數：8-Layer｜屏蔽：鍍錫鋼板 EMI Shield',
      explodeOffset: { x: 0, y: 0.0, z: 0 }
    },
    {
      id: 'antennas', no: 7, name: '8 支高增益 MIMO 天線', badge: '空間多工與波束成形',
      desc: '多支天線可以同時收發多條獨立資料流（MIMO／MU-MIMO）。調整每支天線的相位差，讓電磁波在目標方向「相長干涉」，就是波束成形（Beamforming）。',
      specs: '配置：8 支外置偶極天線｜每頻段最多 4×4 MIMO',
      explodeOffset: { x: 0, y: 0.25, z: 0 }
    },
    {
      id: 'ioPorts', no: 8, name: '後端 I/O 連接埠', badge: '有線骨幹介面',
      desc: 'WAN 埠接光纖數據機（ONT），LAN 埠接電腦、電視盒等有線裝置。網路變壓器負責隔離突波和雜訊。追求穩定的話，有線連線永遠比無線更可靠。',
      specs: 'WAN：10GbE｜LAN：4 × 2.5GbE｜電源：12 V DC',
      explodeOffset: { x: 0, y: 0.0, z: -1.4 }
    },
    {
      id: 'bottomBase', no: 9, name: '底座與進氣孔', badge: '穩固與進氣',
      desc: '冷空氣從底部進氣孔吸入，流經主機板與散熱鰭片後從上蓋排出，形成完整的散熱風道。所以不要把路由器平放在地毯上，也不要塞進密閉櫃子。',
      specs: '結構：金屬配重板 + 橡膠防滑腳墊',
      explodeOffset: { x: 0, y: -1.1, z: 0 }
    }
  ];

  // -----------------------------------------------------------------------
  // 3. 4 位 3D 教學角色
  // -----------------------------------------------------------------------
  const CHARACTERS = [
    {
      id: 'char_chen', name: '陳架構師', role: '硬體拆解專家',
      color: '#38bdf8', suitColor: 0x1e3a8a,
      pos: { x: 3.6, y: 0, z: 2.6 }, rotY: -0.7,
      desc: '歡迎來到硬體拆解區！路由器其實是一台專門處理網路的小電腦。按下方按鈕，我來現場展開 Wi-Fi 7 路由器的 9 大內部結構！',
      actionLabel: '🚀 啟動立體拆解', actionType: 'explodeDemo'
    },
    {
      id: 'char_lin', name: '林博士', role: '射頻物理學家',
      color: '#a855f7', suitColor: 0x581c87,
      pos: { x: -4.2, y: 0, z: 2.0 }, rotY: 0.85,
      desc: 'Wi-Fi 就是電磁波！頻率越高，可用頻寬越大、速度越快，但波長越短，穿牆時衰減也越大。我們用 6 GHz 試試鋼筋水泥牆吧！',
      actionLabel: '🏗️ 6 GHz 穿水泥牆實測', actionType: 'wallDemo'
    },
    {
      id: 'char_su', name: '蘇工程師', role: '通訊協定專家',
      color: '#10b981', suitColor: 0x065f46,
      pos: { x: -2.6, y: 0, z: -4.6 }, rotY: 0.3,
      desc: '光纖進來的封包經過 SoC 運算和 WPA3 加密後，會用 OFDMA 把頻道切成很多小資源單元，讓手機、筆電、掃地機器人同時傳輸，不用排隊！',
      actionLabel: '📊 檢視監控螢幕牆', actionType: 'screensDemo'
    },
    {
      id: 'char_mei', name: '小美', role: '智慧家庭測試員',
      color: '#f59e0b', suitColor: 0x9a3412,
      pos: { x: -6.4, y: 0, z: -3.3 }, rotY: 1.0,
      desc: '我在牆後面用筆電測速！訊號掉到 -75 dBm 以下就容易卡頓。路由器放在家中央的高處，再打開波束成形，效果最好喔！',
      actionLabel: '📡 開啟波束成形', actionType: 'beamDemo'
    }
  ];

  // -----------------------------------------------------------------------
  // 4. 鏡頭預設視角
  // -----------------------------------------------------------------------
  const CAMERA_VIEWS = {
    overview: { label: '🌐 全景', pos: { x: 9.5, y: 7.2, z: 10.5 }, target: { x: -0.5, y: 1.5, z: 0 } },
    exploded: { label: '🧩 拆解核心', pos: { x: 4.2, y: 3.6, z: 4.8 }, target: { x: 0, y: 2.2, z: 0 } },
    pcb:      { label: '⚡ PCB 特寫', pos: { x: 2.2, y: 3.8, z: 2.6 }, target: { x: 0, y: 1.8, z: 0 } },
    fiber:    { label: '🔌 光纖機櫃', pos: { x: 7.0, y: 3.6, z: 1.8 }, target: { x: 2.6, y: 1.4, z: -3.2 } },
    wall:     { label: '🧱 穿牆實測', pos: { x: -3.2, y: 4.5, z: 7.2 }, target: { x: -5.6, y: 1.4, z: -0.5 } },
    screens:  { label: '📊 監控螢幕', pos: { x: 0.5, y: 3.8, z: 3.2 }, target: { x: 0, y: 3.2, z: -6.8 } }
  };

  // -----------------------------------------------------------------------
  // 5. 導覽模式（Guided Tour）步驟
  //    do：進入此步驟時要套用的場景狀態
  // -----------------------------------------------------------------------
  const TOUR = [
    {
      title: '歡迎來到 Wi-Fi 3D 實驗室',
      text: '這趟導覽會帶你追著一個網路封包，從光纖一路走到牆後面的筆電。過程中會拆開路由器、認識電磁波，最後用實驗找出最適合的 Wi-Fi 頻段。準備好就按「下一步」！',
      view: 'overview', do: { explode: 0, band: '5G', wall: 'wood', beamforming: true, ofdma: true, waves: true }
    },
    {
      title: '① 資料從光纖進門',
      text: '電信業者的光纖把資料用「光」送進家裡。機櫃裡的光纖數據機（ONT）把光訊號轉成電訊號，再用網路線接到路由器的 WAN 埠。你可以看到光纖裡流動的藍色封包。',
      view: 'fiber', do: { explode: 0 }
    },
    {
      title: '② 拆開路由器',
      text: '路由器是一台專門處理網路的小電腦，由 9 大零件組成：外殼、燈號、散熱、SoC 處理器、射頻前端、主機板、天線、連接埠和底座。點任何一個零件都可以看詳細說明。',
      view: 'exploded', do: { explode: 1 }
    },
    {
      title: '③ SoC：路由器的大腦',
      text: '封包進來後，SoC 先做 NAT 位址轉換（讓全家共用一個公開 IP），再查路由表決定要送給哪台裝置，最後用 WPA3 加密，避免被別人偷看。',
      view: 'pcb', do: { explode: 0.85, focusPart: 'socChip' }
    },
    {
      title: '④ 變成電磁波飛出去',
      text: 'RF 前端把 0 與 1 調變成電磁波的振幅與相位變化，PA 放大後從天線發射出去。畫面中擴散的光環就是電磁波，頻率越高，波紋跑得越密。',
      view: 'overview', do: { explode: 0, waves: true, focusPart: null }
    },
    {
      title: '⑤ 穿牆大挑戰',
      text: '現在把頻段切到 6 GHz、牆換成鋼筋水泥。看看右上角和「實驗」分頁的數據：訊號變弱，調變方式自動「降階」，速度大幅下降。高頻短波長，穿牆衰減最大！',
      view: 'wall', do: { band: '6G', wall: 'concrete' }
    },
    {
      title: '⑥ 換回 2.4 GHz 看看',
      text: '同一道水泥牆，改用 2.4 GHz 之後，訊號反而比 6 GHz 好很多。這就是工程上的取捨：沒有最好的頻段，只有最適合當下環境的頻段。',
      view: 'wall', do: { band: '2.4G', wall: 'concrete' }
    },
    {
      title: '⑦ 波束成形與 OFDMA',
      text: '錐形光束是「波束成形」：多支天線調整相位，把能量集中射向掃地機器人和筆電。彩色小球是「OFDMA」：把頻道切成多個資源單元，同時送資料給多台裝置。',
      view: 'overview', do: { band: '5G', wall: 'wood', beamforming: true, ofdma: true }
    },
    {
      title: '⑧ 即時監控螢幕牆',
      text: '四塊螢幕分別顯示：RF 頻譜、吞吐量與延遲、封包加密、硬體溫度與風扇。你在實驗分頁改變任何設定，這裡的數據都會即時跟著變。',
      view: 'screens', do: {}
    },
    {
      title: '🎉 導覽完成！',
      text: '你已經走完一個封包的旅程。接下來可以到「課程」分頁深入學習原理，到「實驗」分頁完成 5 個觀察任務，最後挑戰「測驗」看看你學會了多少！',
      view: 'overview', do: { explode: 0 }, finale: true
    }
  ];

  // -----------------------------------------------------------------------
  // 6. 探究實驗任務（實驗分頁）
  // -----------------------------------------------------------------------
  const MISSIONS = [
    {
      title: '任務 1：頻段速度賽',
      task: '牆面設為「無阻隔」，依序切換 2.4／5／6 GHz，記錄實際速率。哪個最快？為什麼？',
      hint: '頻道越寬（40→160→320 MHz），同一時間能送的資料越多。',
      setup: { wall: 'none', distance: 10 }
    },
    {
      title: '任務 2：水泥牆逆轉勝',
      task: '把牆換成「鋼筋水泥」，再比一次三個頻段。冠軍換人了嗎？',
      hint: '短波長的 6 GHz 穿牆衰減最大，訊號雜訊比（SNR）不夠時只能用低階調變。',
      setup: { wall: 'concrete', distance: 10 }
    },
    {
      title: '任務 3：調變降階觀察',
      task: '選 5 GHz、紅磚牆，把距離從 7 m 慢慢拉到 20 m，觀察「調變方式」和星座圖怎麼變化。',
      hint: '距離加倍，路徑損耗約多 6 dB。SNR 下降時，路由器會從 4096-QAM 一路降到 QPSK。',
      setup: { band: '5G', wall: 'brick', distance: 7 }
    },
    {
      title: '任務 4：OFDMA 塞車實驗',
      task: '把連線裝置數調到 30 台，切換 OFDMA 開／關，比較延遲（ms）差多少。',
      hint: '沒有 OFDMA 時，每台裝置要輪流排隊；有 OFDMA 時，多台裝置可以「拼車」同時傳輸。',
      setup: { clients: 30, ofdma: false }
    },
    {
      title: '任務 5：波束成形增益',
      task: '固定其他條件，切換「波束成形」開關，牆後訊號差幾 dB？速度有變化嗎？',
      hint: '本模擬設定波束成形增益 +4 dB；實際約 3～6 dB，視天線數而定。',
      setup: { band: '6G', wall: 'brick', distance: 12, beamforming: false }
    }
  ];

  // -----------------------------------------------------------------------
  // 7. 課程單元（課程分頁）— 允許使用簡單 HTML
  // -----------------------------------------------------------------------
  const LESSONS = [
    {
      id: 'l1', icon: '🌊', title: 'Wi-Fi 是什麼？看不見的電磁波',
      goal: '能用 c = f × λ 計算 Wi-Fi 的波長，並說明頻率與穿透力的關係。',
      body: `
        <p><b>Wi-Fi</b> 是依照 <b>IEEE 802.11</b> 標準運作的無線區域網路，「Wi-Fi」這個名稱是 Wi-Fi 聯盟（Wi-Fi Alliance）的認證商標。它用<b>電磁波</b>傳送資料，和可見光、手機訊號、微波爐都屬於電磁波家族，只是頻率不同。</p>
        <div class="formula">c = f × λ　（光速 c ≈ 3 × 10<sup>8</sup> m/s）</div>
        <table class="data-table">
          <thead><tr><th>頻段</th><th>計算</th><th>波長 λ</th></tr></thead>
          <tbody>
            <tr><td>2.4 GHz</td><td>3×10<sup>8</sup> ÷ 2.4×10<sup>9</sup></td><td><b>12.5 cm</b></td></tr>
            <tr><td>5 GHz</td><td>3×10<sup>8</sup> ÷ 5×10<sup>9</sup></td><td><b>6 cm</b></td></tr>
            <tr><td>6 GHz</td><td>3×10<sup>8</sup> ÷ 6×10<sup>9</sup></td><td><b>5 cm</b></td></tr>
          </tbody>
        </table>
        <p>頻率越高，可用頻寬越大，速度潛力越高；但波長越短，<b>繞射</b>（繞過障礙物）和<b>穿透</b>能力越差。</p>
        <p class="note">🛡️ 安全小知識：Wi-Fi 的電磁波屬於<b>非游離輻射</b>，單一光子的能量遠低於能破壞 DNA 的紫外線或 X 光，而且家用路由器的發射功率通常只有 0.1 瓦左右。</p>`,
      keyPoints: ['Wi-Fi = IEEE 802.11 無線網路', '頻率↑ → 波長↓ → 速度潛力↑、穿透力↓', '可用下方「波長計算機」自己驗算'],
      tryIt: { label: '🧪 到實驗分頁比較頻段', action: 'gotoLab' }
    },
    {
      id: 'l2', icon: '🛣️', title: '資料的旅程：從光纖到你的手機',
      goal: '能依序說出封包從網際網路到手機經過的設備與處理步驟。',
      body: `
        <ol class="flow-list">
          <li><b>光纖</b>：電信業者用光脈衝傳送資料。</li>
          <li><b>光纖數據機 ONT</b>：把光訊號轉成電訊號。</li>
          <li><b>路由器 WAN 埠</b>：接收來自網際網路的封包。</li>
          <li><b>SoC 處理器</b>：做 NAT、路由、防火牆、WPA3 加密、QoS 排程。</li>
          <li><b>RF 前端</b>：把數位資料調變成電磁波，PA 放大功率。</li>
          <li><b>天線</b>：把電磁波發射到空氣中（可用波束成形集中方向）。</li>
          <li><b>手機天線 → LNA → 解調</b>：還原成 0 與 1，交給 App 使用。</li>
        </ol>
        <p><b>NAT（網路位址轉換）</b>：家中每台裝置拿到的是私有 IP（例如 192.168.1.x），出門上網時由路由器換成同一個公開 IP，就像大樓總機幫各分機轉接外線。</p>
        <p><b>DHCP</b>：裝置一連上 Wi-Fi，路由器就自動分配 IP 位址給它，不用手動設定。</p>`,
      keyPoints: ['光 → 電 → 封包處理 → 電磁波 → 手機', 'NAT 讓全家共用一個公開 IP', 'DHCP 自動分配 IP'],
      tryIt: { label: '▶ 開始導覽模式', action: 'startTour' }
    },
    {
      id: 'l3', icon: '🔬', title: '路由器的解剖學',
      goal: '能把路由器零件依功能分類：運算、射頻、散熱、介面、結構。',
      body: `
        <table class="data-table">
          <thead><tr><th>功能類別</th><th>零件</th><th>比喻</th></tr></thead>
          <tbody>
            <tr><td>運算</td><td>SoC、記憶體、Flash</td><td>大腦</td></tr>
            <tr><td>射頻</td><td>RF 前端、天線</td><td>嘴巴與耳朵</td></tr>
            <tr><td>散熱</td><td>鰭片、風扇、格柵、進氣孔</td><td>汗腺與肺</td></tr>
            <tr><td>介面</td><td>WAN／LAN 埠、LED</td><td>手與表情</td></tr>
            <tr><td>結構</td><td>PCB、外殼、底座</td><td>骨骼與皮膚</td></tr>
          </tbody>
        </table>
        <p><b>為什麼外殼不用金屬？</b> 金屬會形成<b>法拉第籠</b>，把電磁波擋在裡面。所以高階路由器多半使用塑膠外殼，金屬只用在散熱片和屏蔽罩。</p>
        <p><b>為什麼要散熱？</b> 晶片溫度太高會自動降頻，網速跟著變慢，嚴重時甚至當機重開。</p>`,
      keyPoints: ['9 大零件可歸為 5 類功能', '金屬外殼會屏蔽訊號（法拉第籠）', '過熱 → 降頻 → 變慢'],
      tryIt: { label: '🧩 一鍵立體拆解', action: 'explode' }
    },
    {
      id: 'l4', icon: '🛤️', title: '頻段、頻道與頻寬',
      goal: '能解釋頻寬與速度、雜訊的關係，並比較三個頻段的特性。',
      body: `
        <p>把電磁波頻譜想成<b>高速公路</b>：<b>頻段</b>是不同的公路，<b>頻道</b>是公路上的車道，<b>頻寬</b>是車道有多寬。</p>
        <table class="data-table">
          <thead><tr><th></th><th>2.4 GHz</th><th>5 GHz</th><th>6 GHz</th></tr></thead>
          <tbody>
            <tr><td>最大頻寬</td><td>40 MHz</td><td>160 MHz</td><td>320 MHz</td></tr>
            <tr><td>穿透力</td><td>★★★</td><td>★★</td><td>★</td></tr>
            <tr><td>速度潛力</td><td>★</td><td>★★</td><td>★★★</td></tr>
            <tr><td>干擾程度</td><td>高（藍牙、微波爐）</td><td>中</td><td>低</td></tr>
          </tbody>
        </table>
        <p>2.4 GHz 的頻道彼此重疊，20 MHz 頻寬下只有 <b>1、6、11</b> 三個頻道互不干擾。</p>
        <p><b>頻寬越寬，雜訊也越多！</b> 熱雜訊功率 = −174 dBm/Hz + 10 log<sub>10</sub>(頻寬)。頻寬每加倍，雜訊底就升高約 <b>3 dB</b>。所以 320 MHz 雖然最快，但需要更強的訊號才撐得住。</p>`,
      keyPoints: ['頻段 = 公路，頻道 = 車道，頻寬 = 車道寬', '頻寬加倍 → 速度約加倍、雜訊 +3 dB', '2.4 GHz 不重疊頻道：1、6、11'],
      tryIt: { label: '🧪 到實驗分頁切換頻段', action: 'gotoLab' }
    },
    {
      id: 'l5', icon: '📶', title: '訊號強度：dBm、衰減與 SNR',
      goal: '能讀懂 dBm 數值、計算 dB 增減代表的倍數，並判讀訊號品質。',
      body: `
        <div class="formula">P(dBm) = 10 × log<sub>10</sub>( P ÷ 1 mW )</div>
        <p>0 dBm = 1 mW；20 dBm = 100 mW（路由器常見發射功率）；−70 dBm = 0.0000001 mW。數字越接近 0，訊號越強。</p>
        <p><b>dB 速算</b>：+3 dB ≈ 功率 2 倍；+10 dB = 10 倍；+20 dB = 100 倍。</p>
        <div class="formula">自由空間路徑損耗 FSPL(dB) = 20 log<sub>10</sub>(d) + 20 log<sub>10</sub>(f) − 27.55<br><small>d：公尺，f：MHz</small></div>
        <p>距離加倍，損耗增加約 <b>6 dB</b>（平方反比定律）；頻率越高，損耗也越大。</p>
        <table class="data-table">
          <thead><tr><th>牆面材質</th><th>2.4G</th><th>5G</th><th>6G</th></tr></thead>
          <tbody>
            <tr><td>木質隔間</td><td>−3</td><td>−5</td><td>−7</td></tr>
            <tr><td>紅磚牆</td><td>−6</td><td>−10</td><td>−14</td></tr>
            <tr><td>鋼筋水泥</td><td>−12</td><td>−20</td><td>−28</td></tr>
          </tbody>
        </table>
        <p class="note">以上是教學用近似值（dB），實際數值依牆的厚度、含水量與鋼筋密度而定。</p>
        <table class="data-table">
          <thead><tr><th>RSSI</th><th>品質</th><th>適合用途</th></tr></thead>
          <tbody>
            <tr><td>−30 ~ −50</td><td class="q-ex">極佳</td><td>任何用途</td></tr>
            <tr><td>−50 ~ −60</td><td class="q-good">良好</td><td>4K 串流、遊戲</td></tr>
            <tr><td>−60 ~ −67</td><td class="q-ok">可串流</td><td>視訊通話</td></tr>
            <tr><td>−67 ~ −75</td><td class="q-fair">普通</td><td>瀏覽網頁</td></tr>
            <tr><td>−75 ~ −85</td><td class="q-poor">不穩</td><td>容易斷線</td></tr>
          </tbody>
        </table>
        <p><b>SNR（訊號雜訊比）</b> = 訊號強度 − 雜訊強度。SNR 越高，路由器就能用越高階的調變。</p>`,
      keyPoints: ['數字越接近 0 越強', '+3 dB ≈ 2 倍、+10 dB = 10 倍', '距離加倍 ≈ 多損耗 6 dB', 'SNR = 訊號 − 雜訊'],
      tryIt: { label: '🧮 使用 dBm 換算器', action: 'gotoCalc' }
    },
    {
      id: 'l6', icon: '✨', title: '調變：一次傳更多位元（QAM）',
      goal: '能說明 QAM 階數與每個符號位元數的關係，以及為何需要高 SNR。',
      body: `
        <p><b>調變</b>就是把 0 與 1 「寫」在電磁波上，方法是改變波的<b>振幅</b>和<b>相位</b>。把所有可能的組合畫在平面上，就叫<b>星座圖</b>。</p>
        <table class="data-table">
          <thead><tr><th>調變</th><th>星座點數</th><th>位元／符號</th><th>出現世代</th></tr></thead>
          <tbody>
            <tr><td>BPSK</td><td>2</td><td>1</td><td>基本</td></tr>
            <tr><td>QPSK</td><td>4</td><td>2</td><td>基本</td></tr>
            <tr><td>16-QAM</td><td>16</td><td>4</td><td>基本</td></tr>
            <tr><td>64-QAM</td><td>64</td><td>6</td><td>Wi-Fi 4</td></tr>
            <tr><td>256-QAM</td><td>256</td><td>8</td><td>Wi-Fi 5</td></tr>
            <tr><td>1024-QAM</td><td>1024</td><td>10</td><td>Wi-Fi 6</td></tr>
            <tr><td>4096-QAM</td><td>4096</td><td>12</td><td>Wi-Fi 7</td></tr>
          </tbody>
        </table>
        <p>點數 M 與位元數 n 的關係：<b>M = 2<sup>n</sup></b>。從 1024-QAM 升級到 4096-QAM，每個符號多 2 位元，速度提升 <b>20%</b>。</p>
        <p>但點越密，彼此距離越近，雜訊稍大就會判讀錯誤。所以路由器會依照 SNR <b>自動選擇調變等級</b>（MCS），訊號差就「降階」保平安。到實驗分頁看看即時星座圖！</p>`,
      keyPoints: ['M = 2ⁿ，4096 = 2¹²', '點越密 → 越需要高 SNR', '訊號差時自動降階（Rate Adaptation）'],
      tryIt: { label: '✨ 觀察即時星座圖', action: 'gotoLab' }
    },
    {
      id: 'l7', icon: '📡', title: 'MIMO、波束成形、OFDMA 與 MLO',
      goal: '能區分四種關鍵技術各自解決的問題。',
      body: `
        <p><b>MIMO（多輸入多輸出）</b>：多支天線同時傳送多條「空間串流」。4×4 MIMO 最多可以同時傳 4 條資料流。<b>MU-MIMO</b> 則能同時服務多位使用者。</p>
        <p><b>波束成形（Beamforming）</b>：利用高中物理的<b>波的干涉</b>。每支天線的訊號錯開一點相位，讓波在目標方向<b>相長干涉</b>（變強）、其他方向<b>相消干涉</b>（變弱），通常能多出 3～6 dB 增益。</p>
        <p><b>OFDMA（正交分頻多工存取）</b>：把一個頻道切成許多<b>資源單元（RU）</b>，就像貨車「拼車」，一次把不同裝置的小封包一起送出，大幅降低多裝置時的延遲。</p>
        <p><b>MLO（多鏈路操作，Wi-Fi 7）</b>：裝置可以<b>同時</b>使用 5 GHz 和 6 GHz 等多個頻段，一條塞車就走另一條，延遲更低、連線更穩。</p>`,
      keyPoints: ['MIMO：多條路同時跑', '波束成形：波的干涉，集中能量', 'OFDMA：拼車，降低延遲', 'MLO：多頻段同時連線'],
      tryIt: { label: '📡 開啟波束成形與 OFDMA', action: 'beamDemo' }
    },
    {
      id: 'l8', icon: '🧬', title: 'Wi-Fi 世代演進',
      goal: '能說出 Wi-Fi 4 到 Wi-Fi 7 每一代的主要突破。',
      body: `
        <table class="data-table">
          <thead><tr><th>世代</th><th>標準</th><th>年份</th><th>頻段</th><th>理論最高</th><th>關鍵技術</th></tr></thead>
          <tbody>
            <tr><td>Wi-Fi 4</td><td>802.11n</td><td>2009</td><td>2.4／5</td><td>600 Mbps</td><td>MIMO、40 MHz</td></tr>
            <tr><td>Wi-Fi 5</td><td>802.11ac</td><td>2013</td><td>5</td><td>6.9 Gbps</td><td>256-QAM、160 MHz、MU-MIMO</td></tr>
            <tr><td>Wi-Fi 6</td><td>802.11ax</td><td>2019</td><td>2.4／5</td><td>9.6 Gbps</td><td>OFDMA、1024-QAM、TWT 省電</td></tr>
            <tr><td>Wi-Fi 6E</td><td>802.11ax</td><td>2020</td><td>+6</td><td>9.6 Gbps</td><td>開放 6 GHz 頻段</td></tr>
            <tr><td>Wi-Fi 7</td><td>802.11be</td><td>2024</td><td>2.4／5／6</td><td>46 Gbps</td><td>320 MHz、4096-QAM、MLO</td></tr>
          </tbody>
        </table>
        <p class="note">「理論最高」是實驗室條件下的總和速率，一般家庭實際速度通常只有理論值的 30～60%。各國開放的 6 GHz 範圍不同，可用頻道依當地法規而定。</p>`,
      keyPoints: ['每一代約提升 2～5 倍理論速率', 'Wi-Fi 6 重點是「多人效率」', 'Wi-Fi 7 重點是「超寬頻道 + 多鏈路」'],
      tryIt: null
    },
    {
      id: 'l9', icon: '🔐', title: '無線網路安全',
      goal: '能比較 WEP／WPA2／WPA3 的安全性，並列出家用 Wi-Fi 的安全設定。',
      body: `
        <table class="data-table">
          <thead><tr><th>協定</th><th>狀態</th><th>說明</th></tr></thead>
          <tbody>
            <tr><td>WEP</td><td class="q-poor">已被破解</td><td>幾分鐘內就能破解，絕對不要使用</td></tr>
            <tr><td>WPA2</td><td class="q-fair">堪用</td><td>AES-CCMP 加密；弱密碼可能被離線字典攻擊</td></tr>
            <tr><td>WPA3</td><td class="q-ex">建議</td><td>SAE 握手可抵抗離線字典攻擊，並提供前向保密</td></tr>
          </tbody>
        </table>
        <p><b>前向保密</b>：就算日後密碼外洩，過去錄下來的加密流量也無法被解開。</p>
        <ul class="tick-list">
          <li>使用 WPA3（或 WPA2/WPA3 混合模式）＋ 長密碼</li>
          <li>修改路由器管理後台的預設帳號密碼</li>
          <li>定期更新路由器韌體</li>
          <li>關閉 WPS 一鍵連線功能</li>
          <li>給訪客和 IoT 裝置使用獨立的「訪客網路」</li>
          <li>使用公共 Wi-Fi 時，確認網址是 HTTPS</li>
        </ul>`,
      keyPoints: ['WEP ✗ → WPA2 △ → WPA3 ✓', 'SAE 抵抗離線字典攻擊', '更新韌體、改預設密碼'],
      tryIt: { label: '📊 看封包加密螢幕', action: 'screensDemo' }
    },
    {
      id: 'l10', icon: '🏠', title: '實戰：路由器要怎麼擺？',
      goal: '能運用電磁波特性，為自己的家規劃路由器位置。',
      body: `
        <ul class="tick-list">
          <li><b>放在中央</b>：電磁波往四面八方發射，放在角落等於浪費一半訊號。</li>
          <li><b>放在高處</b>：離地 1～2 公尺，避開家具阻擋。</li>
          <li><b>遠離微波爐</b>：微波爐也使用 2.4 GHz 附近的頻率。</li>
          <li><b>遠離水與金屬</b>：魚缸會吸收電磁波，鏡子和金屬櫃會反射電磁波。</li>
          <li><b>天線要混搭</b>：有的垂直、有的水平，對應手機不同的拿法（極化方向）。</li>
          <li><b>不要塞進弱電箱</b>：金屬箱就是法拉第籠！</li>
          <li><b>大坪數或多樓層</b>：使用 Mesh 網狀系統，或用有線回程（Ethernet Backhaul）。</li>
        </ul>`,
      keyPoints: ['中央、高處、開放', '避開水、金屬、微波爐', '大空間用 Mesh'],
      tryIt: { label: '🧱 到穿牆實測區', action: 'wallView' }
    }
  ];

  // -----------------------------------------------------------------------
  // 8. 知識測驗（12 題，選項每次會隨機排列）
  // -----------------------------------------------------------------------
  const QUIZ = [
    { q: '哪一個 Wi-Fi 頻段波長最長、穿牆與覆蓋能力最好？',
      options: ['2.4 GHz', '5 GHz', '6 GHz', '60 GHz'], ans: 0,
      explain: '2.4 GHz 頻率最低、波長最長（約 12.5 cm），繞射與穿透能力最好。' },
    { q: '利用 c = f × λ，5 GHz 電磁波的波長大約是多少？',
      options: ['60 cm', '6 cm', '0.6 cm', '6 m'], ans: 1,
      explain: 'λ = 3×10⁸ ÷ 5×10⁹ = 0.06 m = 6 cm。' },
    { q: '路由器中負責 NAT、路由、OFDMA 排程與 WPA3 加密的核心零件是？',
      options: ['LED 導光模組', '多核心 SoC 處理器', '散熱風扇', '電源孔'], ans: 1,
      explain: 'SoC（系統單晶片）是路由器的大腦，負責所有封包運算和加密。' },
    { q: '光纖數據機（ONT）的主要功能是？',
      options: ['把光訊號轉成電訊號', '放大 Wi-Fi 訊號', '加密密碼', '散熱'], ans: 0,
      explain: 'ONT 負責在光纖的「光」與網路線的「電」之間轉換。' },
    { q: '哪一項技術利用「波的干涉」，把無線訊號集中射向特定裝置？',
      options: ['WPA3', 'OFDMA', '波束成形 Beamforming', 'DHCP'], ans: 2,
      explain: '波束成形調整多天線的相位，讓訊號在目標方向相長干涉。' },
    { q: 'OFDMA 技術主要解決什麼問題？',
      options: ['降低路由器重量', '讓多台裝置同時分享頻道，減少排隊延遲', '取代光纖', '增加散熱'], ans: 1,
      explain: 'OFDMA 把頻道切成多個資源單元（RU），多台裝置可以「拼車」同時傳輸。' },
    { q: '−50 dBm 和 −70 dBm 相比，哪一個強？強多少倍？',
      options: ['−70 dBm 強 20 倍', '−50 dBm 強 20 倍', '−50 dBm 強 100 倍', '一樣強'], ans: 2,
      explain: '相差 20 dB；每 10 dB 是 10 倍，所以 20 dB = 10 × 10 = 100 倍。' },
    { q: '在自由空間中，距離變成原來的 2 倍，路徑損耗大約增加多少？',
      options: ['1 dB', '3 dB', '6 dB', '20 dB'], ans: 2,
      explain: '能量依平方反比衰減：20 log₁₀(2) ≈ 6 dB。' },
    { q: 'Wi-Fi 7 的 4096-QAM，每個符號可以攜帶幾個位元？',
      options: ['8 位元', '10 位元', '12 位元', '4096 位元'], ans: 2,
      explain: '4096 = 2¹²，所以每個符號攜帶 12 位元。' },
    { q: '頻道頻寬從 160 MHz 加倍到 320 MHz，熱雜訊大約會怎麼變化？',
      options: ['降低 3 dB', '不變', '增加約 3 dB', '增加 320 倍'], ans: 2,
      explain: '雜訊功率與頻寬成正比，10 log₁₀(2) ≈ 3 dB，所以寬頻道需要更強的訊號。' },
    { q: 'WPA3 的 SAE 握手相較 WPA2，最主要的安全提升是？',
      options: ['不需要密碼', '能抵抗離線字典攻擊', '速度變快 10 倍', '可以穿牆'], ans: 1,
      explain: 'SAE 讓攻擊者無法錄下握手後在離線環境暴力猜密碼，還提供前向保密。' },
    { q: '下列哪個位置最適合擺放家用路由器？',
      options: ['金屬弱電箱裡', '魚缸後面', '房子中央的高處、開放空間', '地板角落'], ans: 2,
      explain: '中央高處能讓電磁波均勻覆蓋；金屬會屏蔽、水會吸收訊號。' }
  ];

  // -----------------------------------------------------------------------
  // 9. 名詞小辭典
  // -----------------------------------------------------------------------
  const GLOSSARY = [
    ['IEEE 802.11', 'Wi-Fi 的技術標準編號，例如 802.11ax = Wi-Fi 6、802.11be = Wi-Fi 7。'],
    ['SSID', 'Wi-Fi 網路的名稱，就是手機搜尋時看到的那串文字。'],
    ['頻段 Band', '一段頻率範圍，Wi-Fi 使用 2.4、5、6 GHz 三個頻段。'],
    ['頻道 Channel', '頻段裡切分出來的小區段，相鄰的路由器最好用不同頻道。'],
    ['頻寬 Bandwidth', '頻道的寬度（MHz）；越寬，速度越快，雜訊也越多。'],
    ['dBm', '以 1 mW 為基準的對數功率單位，0 dBm = 1 mW。'],
    ['RSSI', '接收訊號強度指標，通常以 dBm 表示，例如 −55 dBm。'],
    ['SNR', '訊號雜訊比 = 訊號 − 雜訊（dB），決定能用多高階的調變。'],
    ['FSPL', '自由空間路徑損耗，電磁波在空氣中傳遞時的自然衰減。'],
    ['QAM', '正交振幅調變，同時改變振幅與相位來編碼位元。'],
    ['MCS', '調變與編碼方案的組合編號，路由器依訊號品質自動選擇。'],
    ['MIMO', '多輸入多輸出，用多支天線同時傳送多條空間串流。'],
    ['MU-MIMO', '多使用者 MIMO，同時對多台裝置傳送不同資料。'],
    ['波束成形 Beamforming', '調整各天線相位，讓訊號集中射向目標裝置。'],
    ['OFDMA', '正交分頻多工存取，把頻道切成資源單元讓多台裝置共用。'],
    ['RU', '資源單元（Resource Unit），OFDMA 分配給裝置的最小頻率區塊。'],
    ['MLO', 'Wi-Fi 7 的多鏈路操作，同時使用多個頻段傳輸。'],
    ['DFS', '動態頻率選擇，5 GHz 部分頻道偵測到雷達時必須自動避開。'],
    ['SoC', '系統單晶片，把處理器、加速器等整合在單一晶片上。'],
    ['PA／LNA', '功率放大器／低雜訊放大器，分別負責放大發射與接收訊號。'],
    ['ONT', '光纖網路終端（光纖數據機），負責光電訊號轉換。'],
    ['WAN／LAN', '廣域網路（對外，接 ONT）／區域網路（對內，接家中裝置）。'],
    ['NAT', '網路位址轉換，讓多台裝置共用一個公開 IP 上網。'],
    ['DHCP', '動態主機設定協定，自動分配 IP 位址給連線裝置。'],
    ['WPA3／SAE', '最新的 Wi-Fi 安全協定，SAE 握手可抵抗離線字典攻擊。'],
    ['Mesh', '由多台節點組成的網狀 Wi-Fi 系統，適合大坪數或多樓層。'],
    ['法拉第籠', '金屬外殼會屏蔽電磁波，所以路由器不宜放進金屬箱。'],
    ['非游離輻射', '能量不足以破壞分子鍵結的電磁波，Wi-Fi 屬於這類。']
  ];

  window.WIFI_DATA = {
    BANDS, WALLS, PARTS, CHARACTERS, CAMERA_VIEWS, TOUR, MISSIONS, LESSONS, QUIZ, GLOSSARY,
    VERSION: '2.0.0'
  };
})();
