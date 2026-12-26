# 25 部 iPad 塔防入場故障調查

調查日期：2026-11-13（香港）。事故日期：2026-11-10；照片可讀時間約 17:04–17:14。用戶報告 25 部 iPad 同時開始，約 8 部停在題庫同步，部分等 3–4 分鐘後重試成功；另有遊戲空白、首頁一直載入及結束頁停留。

**結論：已重現多個恢復缺口，但尚未定位當天 HTTP 等待發生在 iPad、學校網絡還是平台入口。不能把這些照片統一解釋為圖片太大、Supabase 慢或 Render 爆滿。** 本次僅調查及建立隔離重現，未修改產品程式或正式服務。

## 版本及雲端證據

- 事故時正式部署為 `698af9892b439e0ef127075a0d6ad9080532642b`，11 月 10 日 01:09 香港時間完成；下一次部署在 11 月 11 日 07:58，沒有這次時段內的部署切換。
- 現在正式部署為 `6a1017854a32c399ac564caa0c1d7ad50f0377c3`。事故版至本機版的塔防、shared/loading.js、入口及相關檔案已比對；主要受測程式沒有改動。正式 main.js 與本機一致，只有 LF／CRLF 差別；正式 session-start.js 與本機逐位元組一致。
- Buiosch：Singapore、Free、單一實例；以下是工具當次實際回報，沒有依賴舊聊天的配置。
- 16:58–17:18 的分鐘樣本 CPU 最高約 0.0309 核，工具配額 0.15 核；記憶體最高約 269.6 MiB，上限約 512 MiB。未見持續資源飽和，不能排除短暫尖峰或平台入口／網絡等待。
- `/api/tower-defense/session` 抽樣：17:03:01 為 201／3 ms，17:13:24 為 201／1 ms，均為零 SQL。這個 API 從房間記憶體建立答題 session，不會向 Supabase 重新下載題庫。老師建立房間時才讀取自訂題庫。
- 該窗口 error／warn 查詢沒有返回紀錄。應用日誌只抽樣約 2% 一般請求，另記錄慢請求及伺服器錯誤；缺少某部裝置的紀錄不代表它沒有失敗。HTTP 請求抵達 Node 前的等待，也不在 app duration 中。
- 原始工具證據：[cloud-evidence.json](../artifacts/tower-defense-ipad-audit-20261113/cloud-evidence.json)。

## 1. 題庫同步：重試沿用相同 HTTP 路徑（P1）

程式：[session-start.js](../tower-defense-app/public/js/session-start.js)、[startCampaign](../tower-defense-app/public/js/main.js#L202)、[建立答題 session](../tower-defense-app/routes/questions.js#L76)。

現有每次請求已設 10 秒完整回應期限，自動嘗試兩次，並用相同 startRequestId 防止遺失回覆後重複建立。它不是無限等待；本次測量約 20.94 秒後會顯示重新部署。

隔離測試保持 Socket.IO 連線正常，只讓 session HTTP 請求停滯。第一次兩次請求失敗；手動按 Retry 又送兩次至同一 HTTP 路徑，仍失敗。解除 HTTP 停滯後，第五次請求在原頁成功。這重現用戶描述的行為模式，**並未重現或解釋當天網絡為甚麼需要 3–4 分鐘才恢復**。

題庫同步階段尚未建立 Phaser，亦未下載遊戲地圖。因此圖片重量不能直接解釋這個階段；不能把「Syncing」當成 Supabase 正在慢查詢的證據。

建議：加入已驗證登入身分與房間成員權限的 Socket.IO session-start 後備通道，HTTP／socket 共用同一冪等識別；分辨連線、建立 session、素材下載及繪圖階段。不要只延長 timeout。開始重試時清除上次失敗提示，避免「正在同步」與「未能完成同步」同時顯示。

## 2. 空白遊戲：圖片處理沒有整體期限，且老師端過早顯示 playing（P1）

程式：[BattleScene preload/create](../tower-defense-app/public/js/BattleScene.js#L25)、[Phaser 初始化及提前回報 playing](../tower-defense-app/public/js/main.js#L237)。

現有 loader 的 20 秒期限涵蓋下載，沒有涵蓋下載後圖片的 blob 解碼。故障注入使四張圖片下載完成，但不完成圖片解碼；23 秒後，畫面已是遊戲 HUD，canvas 存在，場景未 ready，素材提示為 100%，沒有局部恢復面板，老師名單卻已顯示 playing。解除解碼停滯後，原場景可以繼續。

已在 Chromium 及 Windows WebKit 重現圖片處理缺口。這與圖 5 類似，仍不能單憑照片證實當天就是解碼停滯。

建議：為下載、解碼、場景建立及第一幀設定整體期限；只有首幀成功後才向老師回報 playing。超時提供保留答題 session 的重新載入場景操作。避免先讓學生看到可操作的空地圖。

## 3. WebGL 中斷：畫面消失，但遊戲時間繼續（P1）

Phaser 本身有 context lost／restore 處理，不能說它完全不支援恢復；缺的是應用層的暫停、提示及無法恢復時的出口。

使用真實 `WEBGL_lose_context` 擴充中斷繪圖：畫布消失、HTML HUD 保留，沒有恢復面板；模擬仍未暫停，整備時間由約 29.98 秒變為 27.48 秒。呼叫 restore 後 Phaser 可以恢復繪圖。重現畫布顏色受瀏覽器影響，白色和黑色本身不能判定是哪個故障。

建議：context lost 後暫停模擬、顯示重新準備畫面；設定恢復期限，必要時以相同局面重建 renderer／提供 Canvas 後備。要實測 Canvas 效能和視覺，不能直接假設它適合全部裝置。事件定義參考 [MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextlost_event)。

## 4. 圖 6 是平台首頁啟動，並非塔防題庫同步

程式：[首頁模組引用](../index.html)、[入口等待登入](../src/main.js)、[共用載入提示](../shared/loading.js)。

照片顯示白色首頁的 boot splash。首頁要先完成 JavaScript 模組依賴圖，之後才執行 checkSession 及 render。API fetch 的逾時不涵蓋瀏覽器下載這些模組的過程。

測試阻止 `/src/views/Settings.js` 完成下載，即使它不是學生正在使用的功能，也會阻止整個入口執行。32 秒後仍是「載入中」，只提供整頁重新載入；模組恢復後原頁成功顯示。這重現圖 6 類型畫面，不證明當天恰好是 Settings.js 卡住。

關閉整個 Safari 後恢復，只支持進一步檢查瀏覽器共用程序、連線或繪圖狀態，**不能單憑這一點確診 RAM 不足或 Safari bug**。需要實體 iPad 的版本、網絡與錯誤紀錄。

建議：在模組之外設啟動期限及可操作的錯誤畫面；首屏減少不必要依賴，管理／設定頁採按需載入。模組重新取得須有版本一致性，避免任意 cache bust 造成新舊程式混用。

## 5. 圖 7 是結束事件，需另核對老師操作

這張是「老師已結束本次戰役」，程式收到 `classroom:ended` 時會進入該狀態；它與 loader 停住不同。返回按鈕理應導向首頁，若首頁再卡住，會落入上一項。已向用戶查詢當時是否真的按過結束，以及是否在新課堂開始後仍停在舊結束畫面。未將它武斷歸因為網絡或 GPU。

## 其他可改善項目

遊戲中心每 3 秒讀取三種房間列表，沒有單次在途限制及隱藏分頁停止條件；25 部同時留在列表時約 25 次請求／秒。共用 loading 的背景路徑列的是 `/tower-defense/classrooms`，實際是 `/tower-defense/sessions`，故後者會走一般 GET 的多次重試。這是可放大不穩定網絡流量的程式問題，未證明它就是當天起因。

塔防只載入選中的 1600×900 地圖，該圖約 0.44–0.57 MB、RGBA 約 5.49 MiB。不可把舊寵物對戰約 168 MiB 的數字套用到這個塔防事故。

## 驗證與下一步

- 可重跑入口：`node scripts/audit-tower-defense-ipad.mjs`。使用 Express 真實 router、Socket.IO 真實協議、隔離 owner 資料及 Chromium，不載入 .env 或學校 DB。
- 25 個協議客戶端同時建立答題 session 全部成功，本機總耗時約 79 ms。這不是 25 部 iPad、校內 Wi-Fi 或正式 Free instance 的容量驗收。
- Windows WebKit 另以 `TD_AUDIT_ENGINE=webkit` 測試；不是實體 iPad Safari。兩引擎截圖及結果保存在 artifacts 同名目錄。
- 下一次課堂應記錄：iPad 型號／iPadOS、程式版本、所在階段、HTTP 發送與完成時間／request ID、socket 連線與 RTT、素材下載／處理進度、首幀、context loss。只記診斷資料，不含密碼、答案或學生姓名。
- 優先修復 session-start 後備、首幀期限和局部恢復，再改善首頁啟動及列表輪詢。先以故障注入驗收，之後用 25 部實體 iPad 冷載入及重連測試。

正式服務、付費方案、資料庫及產品程式未變更；本報告不表示上述建議已上線。
