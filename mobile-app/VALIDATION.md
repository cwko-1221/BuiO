# 驗證紀錄：1.0.0

2027-01-01 在 Windows 複驗。下列 2026-12-29 的版面與列印紀錄保留，未視為這次真機結果。

- 1.0.0 原始碼壓縮檔已解壓到新目錄，核對 CRC，加入發佈測試需要的網站檔與流程後執行 npm ci、prepare:app、cap sync ios 和 npm test。這只驗證 Capacitor 同步和測試，未執行 Xcode。
- 發佈流程已補取 online-homework-app/lib，確保同意測試可以讀取 rescue-prep.js。測試另核對兩份流程及下載範圍。
- 學校資料已填妥 11 欄。私隱聯絡職位為資訊科技主任，帳戶、學習紀錄、錄音和影片保存至學生離校後一年，政策由公布當日生效。正式公布時應記錄公布日期，並核對實際清理流程。
- npm run check:services 只讀檢查目前未通過。主站中英文私隱和支援頁及主備站離線接口為 404，示範站未能解析。這個指令不會登入、簽署或上傳。
- 網站端 34 項本機測試通過，包括私隱、示範登入、App 模組、離線練習、科學舉報及寵物替換。沒有改動正式資料。

| 檢查 | 結果 |
|---|---|
| `npm test` | 34 項通過 |
| `npm run test:browser`（WebKit 和 Chromium，隔離測試資料；原生檔案由替代程式模擬） | 42 項通過 |
| `node --test tests/offline-practice.test.cjs`（倉庫根目錄，JSON 和 PGlite） | 3 項通過 |
| `node tests/review-login.mjs`（WebKit 和 Chromium，App 和網站，在 `/` 和 `/login.html` 輸入示範帳戶） | 8 項通過 |
| `node --test tests/legal-pages.test.cjs`（倉庫根目錄） | 2 項通過 |
| `node --test tests/review-site.test.cjs tests/app-client.test.cjs tests/hidden-modules.test.cjs`（倉庫根目錄） | 9 項通過 |
| 2026-12-29 `node tests/layout.mjs`，390 × 844，每個模組和身份 | 69 頁全部通過 |
| 2026-12-29 工作紙的列印樣式（WebKit，列印媒體模擬） | 沒有按鈕、標題列或狀態列空白 |

## 未驗證

以下只有 macOS 或真機才能證明：

- 1.0.0 的 Swift 程式能否編譯。上一版 0.2.0 build 12 在 GitHub 編譯並通過 22 項模擬器檢查，但原生程式之後已大幅改寫。
- iPhone 開啟直向鎖定時能否轉橫，以及離開遊戲後能否轉回。
- 離線練習的原生檔案（Swift 和 Java）：未編譯，未在裝置讀寫。
- 啟動畫面、切換後備地址、離線頁、功課提示、App 設定、捷徑和震動。
- 相機、麥克風、相片權限，錄音、錄影和匯出分享。
- 列印視窗、工作紙分頁，以及由捷徑開頁時回答未完的提問。
- 示範學校 `review.buioplatform.com` 的服務和網址未設立，只在本機測試過資料、登入和引導。
- 簽署、Apple 檢查和上傳。流程的零件已測試，整個流程未執行過。
- 長時間使用、背景後重連、多部裝置同玩。

Android 未編譯。App 內的檔案下載在 Android 未處理。
