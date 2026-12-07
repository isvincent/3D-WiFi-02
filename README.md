# 📡 Wi-Fi 原理與路由器立體拆解｜3D 互動實驗室

> 用 3D 互動方式，看懂「看不見的電磁波」。
> 立體拆解 Wi-Fi 7 路由器、模擬 2.4／5／6 GHz 穿牆衰減、即時觀察 QAM 調變與波束成形，並提供課程、導覽與測驗。

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r128-000000?logo=three.js)
![PWA](https://img.shields.io/badge/PWA-離線可用-5A0FC8?logo=pwa)
![RWD](https://img.shields.io/badge/RWD-手機%2F平板%2F桌機-0ea5e9)
![License](https://img.shields.io/badge/License-MIT-green)

**🔗 線上展示：** `https://<你的帳號>.github.io/<儲存庫名稱>/`（部署完成後請替換）

---

## ✨ 功能特色

| 分類 | 內容 |
| --- | --- |
| 🧩 **立體拆解** | 路由器 9 大零件爆炸圖、零件編號標籤、點擊特寫＋語音導覽、上一個／下一個瀏覽 |
| 📡 **物理實驗** | 3 種頻段 × 4 種牆面 × 距離 × 裝置數，即時計算 RSSI、雜訊底、SNR、調變方式、PHY／實際速率、延遲 |
| ✨ **即時星座圖** | 依 SNR 動態繪製 QAM 星座圖，直接看到「訊號差 → 點變散 → 自動降階」 |
| 🔍 **探究任務** | 5 個引導式實驗任務，一鍵套用初始條件，並附提示 |
| 📋 **實驗記錄** | 記錄每次的實驗數據，可匯出成 CSV（Excel 可直接開啟） |
| ▶ **導覽模式** | 10 步驟跟著一個封包，從光纖走到牆後的筆電，鏡頭和場景自動切換 |
| 📘 **課程單元** | 10 個單元：電磁波、資料旅程、路由器構造、頻段與頻寬、dBm 與 SNR、QAM 調變、MIMO／波束成形／OFDMA／MLO、世代演進、資安、擺放實戰 |
| 🧮 **互動計算機** | 波長計算機（c = f × λ）、dBm ⇄ mW 換算器 |
| 📖 **名詞辭典** | 28 個專有名詞，可即時搜尋 |
| 📝 **知識測驗** | 12 題選擇題，選項隨機排列，附解析與歷史最佳成績 |
| 👥 **3D 教學角色** | 4 位角色各自示範一個主題 |
| 📊 **監控螢幕牆** | 4 塊 3D 螢幕即時顯示頻譜、吞吐量、加密封包、硬體溫度 |
| 📱 **RWD** | 桌機側欄、手機底部抽屜、橫式手機自動切換、瀏海安全區域、直式自動拉遠鏡頭 |
| 📲 **PWA** | 可安裝到主畫面、離線使用、新版本更新提示、App 捷徑（導覽／測驗） |
| ♿ **無障礙** | 鍵盤操作、ARIA 標記、減少動態效果、高對比明亮主題 |
| 🖨️ **講義列印** | 列印時自動展開所有課程單元，方便製作紙本講義 |

---

## 📁 專案結構

```
wifi-3d-lab/
├── index.html               # 首頁（頁面結構）
├── manifest.webmanifest     # PWA 設定（名稱、圖示、顏色、捷徑）
├── sw.js                    # Service Worker（離線快取）
├── .nojekyll                # 讓 GitHub Pages 不經過 Jekyll 處理
├── .gitignore
├── LICENSE                  # MIT 授權
├── README.md
├── css/
│   └── style.css            # 所有樣式與 RWD 斷點
├── js/
│   ├── data.js              # ⭐ 教學資料庫（老師只要改這個檔案）
│   ├── engine.js            # 設定儲存、補間動畫、音效、語音、物理模型
│   ├── scene.js             # Three.js 3D 場景
│   ├── ui.js                # 介面邏輯（分頁、實驗、課程、導覽、測驗）
│   └── pwa.js               # Service Worker 註冊、安裝提示、離線狀態
├── icons/
│   ├── icon.svg             # 向量圖示（瀏覽器分頁）
│   ├── icon-192.png         # PWA 圖示
│   ├── icon-512.png         # PWA 圖示
│   ├── icon-maskable-512.png# Android 自適應圖示
│   └── apple-touch-icon.png # iOS 主畫面圖示
└── legacy/
    └── wi_fi_3d.html        # 原始單檔版本（保留參考）
```

---

## 🚀 快速開始

### 方法 1：直接開啟（最簡單）
雙擊 `index.html` 就能使用 3D 與所有教學功能。
> ⚠️ 用 `file://` 開啟時無法使用 PWA 安裝與離線功能，而且第一次需要連網載入 Three.js。

### 方法 2：本機伺服器（可測試 PWA）

```bash
# 選一種即可
python -m http.server 8080
npx serve .
```

然後打開瀏覽器，前往 <http://localhost:8080>。

---

## ☁️ 上傳到 GitHub 並發布成網站（GitHub Pages）

### 步驟 1：建立儲存庫
1. 登入 GitHub → 右上角 **＋** → **New repository**
2. Repository name 例如 `wifi-3d-lab`，選 **Public**，**不要**勾選「Add a README」
3. 按 **Create repository**

### 步驟 2：上傳檔案

**方式 A：網頁拖曳（不用安裝任何軟體）**
1. 在新儲存庫頁面按 **uploading an existing file**
2. 把專案資料夾內的**所有檔案與資料夾**拖進去（`.nojekyll` 這類隱藏檔也要上傳）
3. 按 **Commit changes**

**方式 B：使用 Git 指令**

```bash
cd wifi-3d-lab
git init
git add .
git commit -m "Wi-Fi 3D 互動實驗室 v2.0"
git branch -M main
git remote add origin https://github.com/<你的帳號>/wifi-3d-lab.git
git push -u origin main
```

### 步驟 3：開啟 GitHub Pages
1. 儲存庫 → **Settings** → 左側 **Pages**
2. **Source** 選 **Deploy from a branch**
3. **Branch** 選 `main`，資料夾選 `/ (root)` → **Save**
4. 等待 1～2 分鐘，網址會出現在同一頁：
   `https://<你的帳號>.github.io/wifi-3d-lab/`

> 💡 所有路徑都是相對路徑，放在子資料夾（專案頁）或網域根目錄都能運作。GitHub Pages 預設使用 HTTPS，符合 PWA 的要求。

### 步驟 4（選用）：更新 README 與設定頁連結
- 把本檔最上方的「線上展示」網址換成你的網址
- 把 `index.html` 中 `id="repo-link"` 的連結換成你的儲存庫網址

---

## 📲 PWA 說明

| 項目 | 說明 |
| --- | --- |
| 安裝 | Chrome／Edge：網址列的「安裝」圖示，或在「⚙️ 設定」分頁按「安裝到這台裝置」。iPhone／iPad：Safari「分享」→「加入主畫面」 |
| 離線 | 第一次開啟後，網頁、樣式、程式、圖示、Three.js 都會被快取，之後沒有網路也能使用 |
| 更新 | 修改檔案後，把 `sw.js` 裡的 `VERSION` 加 1（例如 `v2.0.1`），使用者下次開啟時會看到「🆕 有新版本」提示 |
| 捷徑 | 在桌面或手機長按 App 圖示，可以直接開啟「導覽模式」或「知識測驗」 |
| 網址參數 | `?tab=quiz`、`?tab=lab`、`?tab=learn` 直接開啟指定分頁；`?start=tour` 自動開始導覽（適合放進課堂簡報） |

**快取策略**

| 資源 | 策略 |
| --- | --- |
| HTML 頁面 | Network First（有網路就拿最新版） |
| 本站 CSS／JS／圖示 | Stale-While-Revalidate（先用快取，背景更新） |
| CDN 函式庫（固定版號） | Cache First |
| Google Fonts | Stale-While-Revalidate（離線時改用系統字型） |

---

## 📱 RWD 響應式設計

| 裝置 | 版面 |
| --- | --- |
| 桌機 ≥ 1024px | 右側固定面板（大螢幕 ≥ 1440px 時加寬），說明卡在左下 |
| 平板 768–1023px | 面板寬度縮小為 340px，隱藏次要 HUD |
| 手機 < 768px | 面板改成**底部抽屜**（往下拉或點把手即可收合），按鈕只顯示圖示，鏡頭自動拉遠 |
| 橫式手機（高度 ≤ 520px） | 面板改回右側欄，避免遮住 3D 畫面 |
| 超窄螢幕 < 375px | 牆面按鈕改成 2 欄 |

另外也支援 iPhone 瀏海與 Home 指示條的安全區域（`env(safe-area-inset-*)`）、`100dvh` 動態高度、觸控目標至少 40px、低效能裝置預設使用省電畫質。

---

## 👩‍🏫 給老師：客製化教學內容

所有文字都在 **`js/data.js`**，不需要懂 3D 程式就能修改：

| 常數 | 用途 |
| --- | --- |
| `BANDS` | 頻段參數（中心頻率、頻寬、牆面衰減值、說明文字） |
| `PARTS` | 路由器 9 大零件說明 |
| `CHARACTERS` | 4 位角色的台詞與示範動作 |
| `TOUR` | 導覽模式步驟（可增減） |
| `MISSIONS` | 探究任務與提示 |
| `LESSONS` | 課程單元（可使用簡單 HTML：`<p>`、`<b>`、`<table>`…） |
| `QUIZ` | 測驗題目（`ans` 是正確選項的索引，從 0 開始） |
| `GLOSSARY` | 名詞辭典 |

### 建議課堂流程（50 分鐘）

| 時間 | 活動 | 使用功能 |
| --- | --- | --- |
| 0–8 分 | 引起動機：封包的旅程 | ▶ 導覽模式（投影） |
| 8–20 分 | 電磁波與路由器構造 | 📘 課程 1～3、🧩 立體拆解 |
| 20–38 分 | 分組探究實驗 | 📡 探究任務 1～5＋📋 實驗記錄＋匯出 CSV |
| 38–45 分 | 歸納：頻段取捨、調變降階 | 📘 課程 4～7、⚖️ 三頻段比較 |
| 45–50 分 | 形成性評量 | 📝 知識測驗 |

**可對應的學科：** 高中物理（波動、電磁波、干涉）、資訊科技（網路概論、資訊安全）、生活科技。

---

## 🔬 物理模型說明（教學簡化版）

```
RSSI   = 發射功率(20 dBm) + 天線增益(4 dB) + 波束成形(+4 dB)
         − FSPL − 室內雜散損耗(6 dB) + 牆面衰減
FSPL   = 20·log10(d[m]) + 20·log10(f[MHz]) − 27.55
雜訊底 = −174 dBm/Hz + 10·log10(頻寬[Hz]) + 雜訊指數(6 dB)
SNR    = RSSI − 雜訊底  →  查表選擇 MCS（BPSK … 4096-QAM）
速率   = 最高 PHY × (MCS 效率 / 10) × 0.65（協定開銷）
延遲   = 基礎延遲 + 裝置競爭（OFDMA 開：0.12 ms/台；關：1.5 ms/台）+ 重傳
```

> 數值是為了教學而簡化的近似值，用來呈現「頻率越高衰減越大」、「頻寬越寬雜訊越高」、「SNR 決定調變等級」等趨勢，**不代表任何真實產品的實測數據**。可以在 `js/engine.js` 的 `Physics` 物件調整參數。

---

## ⌨️ 鍵盤快捷鍵

| 按鍵 | 功能 |
| --- | --- |
| `1`～`5` | 切換分頁（拆解／實驗／課程／測驗／設定） |
| `T` | 開始導覽 |
| `H` | 回到全景 |
| `←` `→` | 導覽模式中切換步驟 |
| `Esc` | 關閉說明卡或導覽 |

---

## 🛠️ 技術與相容性

- **Three.js r128**＋OrbitControls（jsDelivr CDN，會被 Service Worker 快取）
- 原生 JavaScript（不需要建置工具），Web Audio API 合成音效、Web Speech API 中文語音
- 跟原始版本相比，移除了 Tailwind CDN、GSAP、Tone.js，第三方依賴從 5 個減少到 2 個，載入更快，離線也更穩定
- 支援 Chrome／Edge 90+、Safari 15+、Firefox 90+（需要 WebGL）。不支援 WebGL 時會顯示替代說明，課程與測驗仍可使用

---

## 📄 授權

採用 [MIT License](LICENSE)，歡迎教學使用、修改與分享。
