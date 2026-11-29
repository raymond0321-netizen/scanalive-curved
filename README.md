# scanalive-curved：瓶身曲面影像追蹤

[labie.art/scanalive](https://labie.art/scanalive) 的曲面版：一次開啟相機，掃到任何已設定的**瓶身標籤**（圓柱或圓錐），影片就會**沿著瓶身曲面**淡入播放，並跟著瓶子轉動和移動。平面目標也照樣支援。

![demo](assets/demo-screenshot.png)

> 上圖是用 headless Chromium 搭配模擬相機（渲染出來的轉動瓶子）實測的畫面，不是示意圖。

## 和原本 scanalive 的差別

| | scanalive（原版） | scanalive-curved |
|---|---|---|
| 追蹤目標 | 平面海報/作品 | **圓柱瓶身（CYLINDER）、圓錐杯身（CONICAL）**，也支援平面 |
| 影片呈現 | 貼在平面上 | 依引擎回報的半徑、高度、弧長，產生**圓柱/圓錐曲面網格**再貼上影片 |
| 包覆範圍 | 整張圖 | `label`（整張標籤，預設）或 `full`（繞瓶身一整圈 360°） |
| 引擎 | 第三方 AR 服務 | **開源 AR 追蹤引擎（MIT）** + A-Frame 1.5，全部自架、不用 CDN |
| 目標資料 | 後端 API | 本機 `campaigns.json`；`app-config.json` 填 `backendBaseUrl` 就改用原本的 API |

同時保留原版的行為：多個目標一起載入不用選、同一時間只顯示一個（先偵測到的優先）、拍照/錄影與分享、`?debug` 偵錯列。

## 授權

全部使用 **MIT 開源授權**的程式碼，自架在本網站。執行時只會連到自己的主機，不需要任何第三方服務或帳號。各元件的授權全文見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 中國大陸手機

- **語言**：手機語言是簡體中文（zh-CN、zh-SG）就顯示簡體，其他顯示繁體。
- **App 內建瀏覽器**：在微信、企業微信、QQ、微博、支付寶、釘釘、抖音、百度 App 裡開啟時，如果相機打不開，會顯示「請在瀏覽器中打開」，並用箭頭指向右上角「⋯」。
- **安卓微信／QQ（X5、XWeb 核心）**：影片加上 `x5-playsinline` 等屬性，避免被系統播放器搶走而變成全螢幕。微信會在 `WeixinJSBridgeReady` 之後先啟動影片，讓之後可以自動播放。
- **功能檢查**：缺少 HTTPS、相機功能、WebAssembly 或 WebGL 時，會用中文說明該怎麼做，不會只出現白畫面。在電腦上開啟則提示「請用手機打開」。
- **完全自架**：所有程式和素材都放在同一個網站，不連 Google、jsDelivr 等在大陸可能被擋的服務。
- **⚠️ 主機**：GitHub Pages（github.io）在大陸常常很慢或連不上，這沒辦法用程式解決。正式給大陸用戶使用時，建議把整個資料夾放到大陸的雲端儲存加 CDN，例如阿里雲 OSS、騰訊雲 COS，並使用已完成 ICP 備案的網域。這個網站是純靜態檔案，直接上傳就能用。

## 快速開始

```bash
npm install
```

```bash
npm run serve
```

打開 http://localhost:8080 。手機要 **HTTPS** 才能開相機，最簡單的做法是開一條 tunnel：

```bash
npx cloudflared tunnel --url http://localhost:8080
```

用手機打開它給的 https 網址，對準印出來的 `assets/sample-label.jpg`。要包在圓周 240 mm 的瓶子上，標籤寬 120 mm，也就是包覆 180°。

## 目前的設定：瓶身貼紙

`campaigns.json` 目前只有一個目標 `sticker`。客人用手機打開網址，對準瓶身上的貼紙（`assets/sticker.jpg`），`videos/sticker-ad.mp4` 就會整個蓋在貼紙上，並跟著瓶身曲面彎曲。

- 影片已經裁成和貼紙一樣的比例（644:944），所以不會變形。
- 追蹤目標假設**瓶身圓周 20.4 cm、貼紙寬 6 cm**（包覆約 106°）。實際尺寸不同時，量好後用實際數字重新產生目標（單位只要一致就好），再把影片欄位補回去：

  ```bash
  npm run target -- --image assets/sticker.jpg --name sticker --type cylinder --circumference 20.4 --label-width 6 --video videos/sticker-ad.mp4 --title "瓶身貼紙" --force
  ```
- 之前做的 BabuLong logo 目標（`image-targets/babulong.*`、`assets/babulong-label.png`）還留在 repo 裡，只是沒有登記，要用的時候再加回 `campaigns.json` 就好。

## 加入你自己的瓶子

1. 準備**標籤的平面展開圖**，也就是印刷檔（橫向沒關係）。
2. 量瓶身**圓周**和標籤**寬度**，單位相同就好。
3. 產生追蹤目標，並登記到 `campaigns.json`：

```bash
npm run target -- --image my-label.jpg --name wine01 --type cylinder --circumference 235 --label-width 150 --video videos/wine01.mp4 --title "紅酒 01"
```

**圓錐**（杯子、上寬下窄或下寬上窄的瓶身）要用扇形展開圖，並提供扇形的外半徑、內半徑（以圖片像素為單位）以及包覆角度：

```bash
npm run target -- --image cup.png --name cup01 --type cone --wider top --outer-radius 1800 --inner-radius 1000 --arc-angle 60 --video videos/cup01.mp4
```

其他選項：`--wrap full`（影片繞一整圈）、`--type flat`（平面）、`--force`（覆蓋舊檔），以及 `npm run target -- --help`。

### 讓追蹤穩定的建議
- 標籤要高對比、細節多、不重複。純色或大面積留白很難追。
- 圓周和標籤寬度要量準，誤差會讓影片左右偏移。
- 霧面標籤比亮面好；玻璃反光會干擾追蹤。
- 標籤包覆 ≥ 120° 效果最好。
- 影片若放在別的網域，要開 CORS，不然會是黑畫面。

## 檔案結構

```
index.html                 頁面（scene 在 <template> 裡，引擎載入後才掛上去）
src/app.js                 載入 campaigns、建立目標、同時只顯示一個、設定引擎
src/curved-target-video.js A-Frame 元件：依目標實際形狀產生圓柱/圓錐/平面網格並貼影片
src/campaign-config.js     campaigns.json 或後端 API
src/media-recorder-setup.js 拍照/錄影（放 assets/logo-white.png 就會加浮水印）
tools/make-target.mjs      產生曲面追蹤目標（使用 tools/lib/target-image）
tools/serve.mjs            本機靜態伺服器（支援 Range，iOS 播影片需要）
external/                  執行期程式（A-Frame、AR 引擎、介面元件），已放進 repo，不需要另外下載
test/                      模擬相機的端到端測試
```

## 技術筆記

- 對於曲面目標，引擎回報的幾何（`radiusTop/radiusBottom/height/arcLengthRadians`）是**整張標籤**的，不是只有被追蹤的那塊 3:4 區域。實測：180° 的標籤回報 `arcLengthRadians = π`。所以曲面影片不需要再放大；平面目標則跟原版一樣放大到整張圖。
- 曲面網格是單面的，背向鏡頭的那一半會被 backface culling 掉，所以 `wrap: full` 時不會透出瓶子背面的影片，也不需要遮擋物。
- 標準 A-Frame 會在頁面解析完就啟動 scene，但引擎此時還沒載好，所以把 scene 放在 `<template>`，收到 `xrloaded` 再插入。

## 測試

```bash
npm run serve
```

另開一個終端機：

```bash
mkdir -p test/out && python3 test/render_bottle.py assets/sample-label.jpg test/out/bottle.y4m
```

```bash
node test/e2e-fake-camera.cjs test/out
```

輸出 `active=sample-bottle` 就代表曲面目標有被追蹤到，截圖存在 `test/out/`。
