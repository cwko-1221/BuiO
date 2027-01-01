# 杯澳學習平台 App

iPhone 和 iPad 版（最低 iOS 15.4），用 Capacitor 8.6 製作。Android 專案一起保留，但未編譯和測試過。上架步驟見 [app-store-submission.md](../docs/app-store-submission.md)，版面標準見 [app-release-standard.md](../docs/app-release-standard.md)。

[上架待辦及真機檢查表](../docs/app-release-checklist.md)

## 分工

| 部分 | 位置 | 負責 |
|---|---|---|
| 手機版面 | 網站的 `shared/app-ui` | 標籤列、選單、卡片。伺服器只加給 `BuiOApp/` 開頭的瀏覽器識別，改動毋須更新 App。 |
| 注入每頁的程式 | `web/runtime.js`、`mobile.css`、`presentation.js` | 安全區、欄位字級、轉向和狀態列、震動、AI 同意詢問 |
| iOS 原生 | `ios/App/App/*.swift` | 登入、首頁及分頁（待編譯及真機驗收）、啟動畫面、轉向、兩個地址自動切換、匯出分享、功課提示、App 設定、捷徑 |
| 沒有網絡 | `web/offline.*` | 重新連接、返回原頁、乘法練習 |
| 離線練習 | `web/practice.js`、`web/offline-practice.js`、伺服器 `offline-app/` | 見下面 |
| Android 原生 | `MainActivity.java` | 同一套轉向和狀態列訊息 |

App 載入 `https://app.buioplatform.com`，連不上時改用 `https://app2.buioplatform.com`。只有這兩個地址可以向 App 傳訊息。`modules.json` 有 19 個模組；「寶可夢物語」不在 App 提供。

## 頁面怎樣要求轉向

頁面在 `<html>` 設定：

- `data-app-play="landscape"`：遊戲畫面，手機轉橫並佔滿螢幕。
- `data-app-play="any"`：佔滿螢幕，不轉向。
- 沒有這個屬性：手機保持直向。大堂、結果和選單必須移除它。
- `data-app-dark`：深色頁面，狀態列用淺色字。可填顏色，例如 `#2a2142`。
- `data-app-stay`：只關掉 iPhone 和 iPad 由左邊掃入的「返回」手勢，其他不變。課堂進行中或有未儲存的內容時設定，完結後移除。

iPad 不會被強制轉向。

## 離線練習

- 學生在首頁時，App 向 `/api/offline-practice` 取 5 組數學（每組 6 題）和英文串字，放在 App 的私人檔案 `lists`。超過 12 小時或交了一組便換新的；14 日後不再使用。登出或換了帳戶便刪除。
- `results` 按學生分開保存草稿、待交答案和待顯示的批改結果及提示。換題單後仍可續做。只在同一學生登入時交答案，平台確認處理後才移除相應答案，批改結果及未計入原因留到該學生的首頁顯示。
- 清理按伺服器時間計算。同步時移除超過 30 日的數學草稿。若同步時已登出或換人，首次記下時間，學生回來同步便重設。超過 30 日仍以登出狀態或其他帳戶同步，會清除該學生的剩餘資料。
- 數學標準答案封存在加密題組，只有伺服器能讀。出題起計 30 日內可交回批改，同一組只計一次。計入學生的數學紀錄和答對率，與其他練習一樣，沒有「離線」標記。
- 同一環境的伺服器須沿用相同的 `SESSION_SECRET`。輪換後舊題組無法批改，請事先提醒學生先連線交回。App 會提示未計入並請學生做新題組。
- 英文串字即時批改，規則和網上相同；已有答案的字不會改變。模組關閉時不會派發。
- 兩個檔案由原生程式讀寫（`BuiOPracticeStore`、`PracticeStore.java`）。舊版 App 沒有這部分，離線頁只有乘法練習。

## 指令

```sh
npm ci
npm run prepare:app      # 產生 www/，並把 mobile.config.json 的版本寫入 Xcode 和 Gradle
npm test                 # 設定、原生專案、訊息、上架流程
npm run test:browser     # 真伺服器加測試資料，WebKit 和 Chromium
npm run sync             # prepare:app 後同步到原生專案
```

- 版面規則檢查（不用看圖）：`node tests/layout.mjs --part 1/3`，再做 2/3 和 3/3，每份約 15 秒。可加 `--small` 看 320 點闊的手機，或只寫模組名稱，例如 `node tests/layout.mjs pet`。中文和英文的老師頁要用 PostgreSQL，這裏不檢查
- 每頁截圖和版面檢查：`node tests/survey.mjs <資料夾> [模組] [--data] [--ipad]`
- 商店截圖草稿：`node artwork/screenshots.mjs <資料夾> [zh|en]`
- App 圖示：在 Blender 執行 `artwork/icon.py`，再執行 `node artwork/icon.mjs`
- Android：設定 JDK 21 和 SDK 後，`npm run android:debug`

本機測試伺服器只接受 loopback 地址：設定 `BUIO_APP_URL=http://127.0.0.1:3000`，再執行 `npm run prepare:app -- --dev`。正式版前要移除並重做 `prepare:app`。

## 在 GitHub 編譯

Windows 不能編譯 iOS。兩個流程放在 `ci/`，並與 `.github/workflows/` 內的版本保持相同：

- `buio-ios-pilot.yml`：不簽署。編譯模擬器和真機版，並在 iPhone、iPad 模擬器檢查版面、轉向和匯出。
- `buio-ios-release.yml`：手動啟動。簽署、檢查、上傳 TestFlight。金鑰只在 GitHub 的 `app-store` 環境。

iPad 在 iPadOS 26 要於「設定 → 多工處理與手勢」選「全螢幕 App」，遊戲才會佔滿螢幕。
