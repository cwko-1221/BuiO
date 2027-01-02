# 驗證紀錄：1.0.0

2027-01-01 至 2027-01-02 在 Windows 及 GitHub macOS 執行器複驗。下列瀏覽器、模擬器及實機編譯結果均不等同真機驗收。

- 1.0.0 原始碼壓縮檔已解壓到新目錄，核對 CRC，加入發佈測試需要的網站檔與流程後執行 npm ci、prepare:app、cap sync ios 和 npm test。Windows 只驗證 Capacitor 同步和測試。另在 [GitHub macOS](https://github.com/cwko-1221/BuiO/actions/runs/53147391451) 完成模擬器及實機目標編譯，下載 1.0.0 ARM64 未簽署 IPA，核對 CRC 和 SHA-256。
- 發佈流程已補取 online-homework-app/lib，確保同意測試可以讀取 rescue-prep.js。測試另核對兩份流程及下載範圍。
- 學校資料已填妥 11 欄。私隱聯絡職位為資訊科技主任，帳戶、學習紀錄、錄音和影片保存至學生離校後一年，政策由公布當日生效。正式公布時間為香港時間 2027-01-01 22:02，版本 60fcd73。離校日期和到期預覽已上線，不執行刪除。
- 主備站中英文私隱和支援頁皆為 200，正文和聯絡電郵一致，離線接口未登入為 401，管理員離校預覽未登入為 403。示範站建立後，npm run check:services 已無未解決項目。這個指令不會登入、簽署或上傳。
- 網站端 34 項本機測試通過，包括私隱、示範登入、App 模組、離線練習、科學舉報及寵物替換。沒有改動正式資料。

| 檢查 | 結果 |
|---|---|
| `npm test` | 34 項通過 |
| `npm run test:browser`（WebKit 和 Chromium，隔離測試資料；原生檔案由替代程式模擬） | 44 項通過，另有 8 項登入測試 |
| `node --test tests/offline-practice.test.cjs`（倉庫根目錄，JSON 和 PGlite） | 3 項通過 |
| `node tests/review-login.mjs`（WebKit 和 Chromium，App 和網站，在 `/` 和 `/login.html` 輸入示範帳戶） | 8 項通過 |
| `node --test tests/legal-pages.test.cjs`（倉庫根目錄） | 3 項通過 |
| `node --test tests/review-site.test.cjs tests/app-client.test.cjs tests/hidden-modules.test.cjs`（倉庫根目錄） | 9 項通過 |
| 2027-01-02 `node tests/layout.mjs` 及 `--small`，390 × 844 及 320 × 568 | 各 71 頁通過，包含以 PGlite 測試的中文及英文教師頁 |
| 2026-12-29 工作紙的列印樣式（WebKit，列印媒體模擬） | 沒有按鈕、標題列或狀態列空白 |

## 2027-01-02 複驗

- 首輪模擬器在功課頁發現兩種裝置的日期欄均超出欄位 26 像素。7a1e205 修正原生欄位外觀及手機排列，原本的原生驗收條件不變。
- [第二輪未簽署編譯及模擬器測試](https://github.com/cwko-1221/BuiO/actions/runs/53209525664) 全部通過。iPhone 17 Pro、iPad Pro 13 吋 M5 各 10 個模擬頁面情境。兩欄均完全落在欄位內，手機每欄寬 346 pt，平板每欄寬 482 pt。兩機各測兩個匯出檔案。測試用 WKWebView 模擬頁，不代表所有線上業務或實體裝置均已驗收。
- 7a1e205 未簽署 ARM64 IPA 的 SHA-256 為 `8043e094d64953269f3fa8a3a44939e7c00e173678c7ba58959519398c2cbf58`，與下載後核算結果相符。
- 四組 WebKit 預覽共 20 張，繁中及英文各有 iPhone 1206 × 2622、iPad 2064 × 2752。虛構帳戶按語言和裝置分開，已核對圖片尺寸及無透明通道。
- GitHub app-store 環境已設定主分支限制及帳戶擁有人審批，沒有加入 Apple 金鑰或上傳 Apple。

## 2027-01-02 示範學校

- https://buio-review.onrender.com/ 使用獨立工作區、apple-review 分支 54aa3e9、主機專屬 Cookie、虛構資料及獨立登入密碼。此分支無原有提交歷史或本機資料庫。正式服務無需配置或部署。不得釋出 App 仍信任的主機名稱。
- 首輪 API 可用，但瀏覽器的 Origin 被拒。已設定示範站 CORS_ORIGINS 並重測，沒有加入正式站來源。示範影片改在建置時預先生成。啟動資料重置需約 5 秒，未計 Render 喚醒。
- 示範密碼只從標準輸入傳入。scripts/verify-demo.mjs 以實際來源核對兩種角色的 Cookie、影片、功課、報告及寵物，學生不能查閱教師報告。scripts/test-demo-browser.mjs 以 WebKit 390 × 844 和 Chromium 1024 × 1366 依次登入教師、登出、重載、登入學生、登出、重載。四組通過，測試攔截並檢查學校網域請求。覆蓋網頁登入，不代表原生按鈕已在裝置驗收。
- [9b359ba 未簽署編譯](https://github.com/cwko-1221/BuiO/actions/runs/53224576487) 的 iPhoneOS arm64 1.0.0 已下載，SHA-256 核對通過，值為 `092b34285a09a3e4830fd2747c233745fef92a117bc50ddb6e53444b9f0e37ef`。

- 同次 GitHub Actions 已成功完成，下載的 WKWebView 模擬器證據包含 iPhone、iPad 各 10 張截圖。IPA 通過 CRC，內含設定只列出兩個正式主機及一個示範主機。

## 未驗證

以下仍待驗證或校方安排。

- 未簽署版本尚未在真機安裝。
- iPhone 開啟直向鎖定時能否轉橫，以及離開遊戲後能否轉回。
- 離線練習的原生檔案讀寫尚待真機測試，Swift 已編譯，Java 尚未驗證。
- 啟動畫面、切換後備地址、離線頁、功課提示、App 設定、捷徑和震動。
- 相機、麥克風、相片權限，錄音、錄影和匯出分享。
- 列印視窗、工作紙分頁，以及由捷徑開頁時回答未完的提問。
- 仍待用實機驗證示範站休眠後從原生登入畫面啟動、取消、選擇角色及回到學校。
- 簽署、Apple 檢查和上傳。流程的零件已測試，整個流程未執行過。
- 長時間使用、背景後重連、多部裝置同玩。

Android 未編譯。App 內的檔案下載在 Android 未處理。
