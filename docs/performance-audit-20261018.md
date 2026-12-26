# 平台延遲及卡住調查：2026 年 10 月 18 日

**結論：已重現數個獨立缺陷，應同時處理回覆遺失、對戰輸入延遲及素材負載。** 現時證據支持先修應用程式，再改善 Render 的運算及靜態資源供應。Supabase 的日常查詢、容量和連線快照暫未顯示它是主要持續瓶頸。

本次是診斷及優化方案，沒有部署程式、改動正式資料、建立索引、重啟服務或更改付費方案。所有故障注入和多用戶運算測試均使用隔離的本地資料。

**1. 檢查對象與證據範圍**

- 正式網站：[buiosch.onrender.com](https://buiosch.onrender.com)，Render 服務 `Buiosch`，新加坡、Free、1 個 instance、512 MiB 記憶體上限。工具回報 CPU quota 為 0.15 核；官方現行 Free 規格頁寫 0.1 核，因此容量判讀以該服務的實際 telemetry 為準。
- 正式部署 commit：`1106e7ea4662b2cdada3e4b20a07766cc02abf52`，2026-10-15 23:49 香港時間 live。本機原工作目錄停在較早 commit；本次另取正式版本建立測試快照，沒有切換原工作目錄。
- Supabase：`BuiO`，`ap-southeast-1` 新加坡，Free，`ACTIVE_HEALTHY`。
- Render 日誌主要覆蓋 10 月 13–18 日；另查閱 10 月 11 日起的 DB 慢查詢日誌。取出 286 個去重後的 request 樣本，其中 33 個超過 1 秒。伺服器會記錄全部登入、全部慢請求及約 2% 的其他請求，因此這些樣本不能用來計算整站 p95 或慢請求比例。
- 瀏覽器測試使用正式版本、Chrome、1024×768／觸控設定。GPU 是桌面 RTX 3070；CPU 4 倍限速亦不會模擬 iPad 的 GPU 和記憶體限制。這不是實體 iPad 或學校 Wi-Fi 的驗收。

證據目錄：[測量及重現檔案](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018)。

**2. 已重現：多人闖關收到不到回覆時，畫面沒有恢復途徑（P0）**

`player:join`、`player:question`、`player:answer` 使用 Socket.IO callback，但客戶端沒有 ack deadline。取題時會先凍結操作並隱藏關閉按鈕；答題時會先鎖定所有答案。

在本地保留連線、讓伺服器正常處理、只丟棄客戶端收到的回覆：

| 測試 | 6.5 秒後的畫面與狀態 |
| --- | --- |
| 取題回覆遺失 | socket 仍 connected，題目浮層維持「載入中」，0 個答案，關閉按鈕不可見 |
| 交答案回覆遺失 | socket 仍 connected，4 個答案全部 disabled，沒有回饋，關閉按鈕不可見 |

由於程式沒有後續 deadline 或回復狀態，以上等待可持續至其他流程介入。共用 HTTP fetch 重試不涵蓋這些 Socket.IO callback。這是一條能直接解釋「有時卡住，要 reload」的已重現路徑，尚未證明每次使用者卡住都走同一路徑。

修法：為入房、取題及交答案設有界回覆時間，保留返回／重試操作；重新連線後重新加入房間並取得權威的題目、能量及答題結果。交答案需要題目 ID／操作 ID 與冪等回覆，避免遺失回覆後重送導致重複計分或答到下一題。

程式：[main.js:97](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/main.js:97)、[取題:316](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/main.js:316)、[交答案:356](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/main.js:356)。

證據：[game-ack.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/game-ack.json)、[卡在載入中的截圖](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/game-question-ack-lost.png)、[重現程式](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/game-ack-audit.cjs)。

**3. 已重現：多人闖關的素材下載沒有單檔逾時（P0）**

多人闖關沒有設定 Phaser loader timeout。已安裝的 Phaser 4.2.1 預設 XHR timeout 為 0、iPad／桌面最大並行下載為 32。載入提示只監察進度，沒有替素材請求加上取消期限。

阻止一張天空圖片完成回應後，其他素材完成，loader 停在 **97.9%**，場景未建立，`loaderTimeout=0`、`loading=true`。這可令一個停滯請求拖住整個進場流程。此項與前次已修的寵物／塔防 loader 不同，現時闖關仍沿用預設設定。

修法：加入例如 15–20 秒單檔期限、有限次重試、列明仍未完成的必要素材，讓玩家在原場景／房間重新準備；可選背景使用替代圖。逐區預載之後要確保玩家接近邊界前素材已就緒。

程式：[GameScene.js:56](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/GameScene.js:56)、[遊戲設定:182](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/main.js:182)。依賴預設：[Config.js:564](C:/Users/kochu/Documents/BuiO/node_modules/phaser/src/core/Config.js:564)。證據：[game-loader.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/game-loader.json)。

**4. 已重現：寵物對戰的操作需要等待整個網絡來回（P0／P1）**

伺服器模擬以 60 Hz 運作、畫面狀態以約 20 Hz 回傳。客戶端送出操作後，等待伺服器的新狀態才改變角色位置；現有視覺位置混合可柔化跳動，但沒有本地移動預測及輸入確認後的校正。

透過本地 WebSocket proxy，對兩個方向各加入固定延遲，量度瀏覽器 keydown 至客戶端權威角色 x 首次改變，各 4 次：

| 人工加入的網絡 RTT | 量得的狀態反應時間 |
| --- | --- |
| 0 ms | 52–99 ms |
| 150 ms | 214–248 ms |
| 300 ms | 364–399 ms |

期間畫面約 60 FPS，frame p95 約 16.8 ms；CPU 4 倍限速下亦約 60 FPS。由此可確認畫面幀率好，仍然可以有明顯操作延遲。上述數字不是學校實測 RTT，也未計入角色位置視覺混合帶來的額外感知等待。

本次執行環境至正式站的 WebSocket control ping：首個約 6.54 秒，其後 5 個約 330–333 ms。HTTP 多數約 330–855 ms，另有一個 20 KB loading.js 請求耗時 14.1 秒，重測為 0.51–0.86 秒。這證明此測試路徑存在基礎延遲及偶發尾部等待；無法由這些數字單獨判斷延遲發生在學校、上游網絡、代理或服務哪一段。

修法：本地先呈現移動／起手動畫，伺服器仍裁定命中、扣血及獎勵；為輸入加入 sequence acknowledgment，再用權威狀態修正。對手使用按時間排列的 snapshot buffer 吸收 jitter。調高傳送頻率本身不會消除網絡來回時間。

程式：[pvp-client.ts:52](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/pvp-client.ts:52)、[controller.ts:100](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/controller.ts:100)、[BattleScene.ts:141](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/BattleScene.ts:141)。證據：[browser.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/browser.json)、[live-ws.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-ws.json)。

**5. 已重現：寵物對戰的後備連線及停滯偵測不足（P0）**

寵物使用 `transports:['websocket','polling']`，未設定 `tryAllTransports`，connect_error 亦沒有切換 transport。封鎖 WebSocket upgrade、保留 HTTP polling 正常時：寵物 socket 一直未連線、仍選 websocket；同一測試中的多人闖關能以 polling 成功連線。這與 [Socket.IO 官方選項文件](https://socket.io/docs/v4/client-options/#tryalltransports) 描述的預設行為一致。

另一個測試只停送 `duel:frame` 3.5 秒，保留其他訊息及心跳：socket 仍 connected，遊戲沒有顯示等候／重新同步提示。現時 UI 主要看 transport connected 與 phase，沒有根據最後遊戲畫面更新時間判斷失速。

修法：加入可靠的 transport fallback，為首次連線設合理期限；記錄最後 frame 的年齡、seq 與伺服器 tick。超過約 1–2 秒沒有新狀態時提供重新同步流程，保留本局及結算識別。以伺服器狀態恢復，避免把一次連線問題變成重新扣款。

程式：[連線設定:27](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/pvp-client.ts:27)、[狀態提示:101](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/controller.ts:101)。證據同 browser.json 的 `blockedWebSocket` 與 `staleFrames`。

**6. 已量度：寵物對戰的圖片及材質明顯偏重（P1）**

| 場景／項目 | 本次測量 |
| --- | --- |
| 寵物初次入房，測試貓 | 約 1.11 MB、40 個非 Socket.IO HTTP 回應 |
| 同一玩家由入房至貓對豬對戰，累計冷載入 | 約 13.45 MB，其中圖片約 12.66 MB、共 93 個非 Socket.IO HTTP 回應 |
| 貓的戰鬥圖集 | 5 頁、下載約 3.71 MB、展開像素約 59 MiB |
| 豬的戰鬥圖集 | 5 頁、下載約 3.23 MB、展開像素約 59 MiB |
| 該次對戰當下 Phaser 全部 texture sources | 像素估算約 167.9 MiB |
| 多人闖關冷載入 | 約 6.11 MB、132 個非 Socket.IO HTTP 回應，其中圖片約 5.56 MB |
| 闖關當下 Phaser texture sources | 像素估算約 69.7 MiB |

像素估算採 `width × height × 4`；它不是量測到的 GPU 實際用量，未包括瀏覽器解碼副本、DOM 圖片、mipmap、render targets 及驅動額外開銷。2048×2048 的圖，即使 WebP 只有約 700 KB，展開仍是 16 MiB。貓與豬的十頁圖集佔了大部分戰鬥材質。

闖關在人工設定 **5 Mbps、80 ms latency** 的單一瀏覽器測試，約 **11.0 秒**建立場景；相機及首畫面還要短暫穩定。實際遊戲畫面已另行等待並截圖確認。若以 25 位同學都走同一冷載入路徑計，寵物約 336 MB、闖關約 153 MB；這是流量算例，沒有把它當成已量得的學校頻寬。

現有圖片已用 WebP；有些 JS 已壓縮，hashed 寵物圖片也已有一年瀏覽器快取。正式抽樣圖片回應為 `CF-Cache-Status: DYNAMIC`、無 Age；Render 設定亦是 no-cache edge profile。首次使用及未命中瀏覽器快取的裝置仍需向 origin 取檔。

修法按影響排序：

1. 為較弱裝置輸出較低解析度圖集，並按最終顯示尺寸驗收。兩邊尺寸各減半會令像素量變為四分之一；下載體積須另量。
2. 把角色舊頁中仍使用的格子與新攻擊動畫重新打包，移除重複／未使用格子。保留所有必要動作和 timing。
3. 只載入當局選定角色、必要技能與場景；闖關先準備起點和鄰近區域，其後按路線預取。現時 preload 包括全部 checkpoint 背景及 fallback 人物 26 張 PNG，使用寵物角色時仍會排隊下載這些 fallback frames。
4. 小卡／頭像使用獨立縮圖，避免為小面積預覽解碼完整圖集。
5. 為房間、衣服及場景 texture 加使用中引用與有上限的淘汰策略。大亂鬥本身已有 ownedTextures 清理，不應移除現有清理機制。
6. 把公開、帶 hash 的 JS／CSS／圖片放到實際 CDN，例如 Render Static Site；登入、學習紀錄及金幣 API 保持原有動態存取。核對跨域載入、發布版本及舊局使用的 hash，才切換資源 URL。

僅清除硬碟上的未引用舊圖片，不會減少目前一局實際載入的像素。應以 Network 與 textures 的實際清單為準。

程式：[素材 preload:26](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/src/brawl/BattleScene.ts:26)、[圖集擴充](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/lib/brawl/assets.cjs)、[闖關 preload:56](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/game-app/public/js/v2/GameScene.js:56)。證據：[assets.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/assets.json)、browser.json。

**7. 已重現：密碼驗證可阻塞共用遊戲主執行緒（P0／P1）**

HTTP、所有 Socket.IO 遊戲、權限更新及報表共用同一 Node process。登入採 `bcryptjs`；雖然呼叫使用 await，其 CPU 計算仍在同一 JavaScript 執行緒分批執行。

使用合成密碼、cost 10 的本地測試：單次 compare 約 58 ms；25 個同時 compare 約 1,461 ms，10 ms 心跳 timer 的最大間隔達 **1,469 ms**。這重現了「密碼運算進行時，其他遊戲 timer 暫停」的機制。正式樣本亦有登入耗時 693 ms 而 SQL 只有 3 ms；不應把這段全部算成 Supabase 延遲。

修法：把密碼計算移到有界 worker pool，或使用有實際背景執行能力且相容現有 hash 的實作；控制同時運算數量，保留現有密碼強度。報表與 replay 等 CPU 工作亦需隔離，並配合足夠的 CPU 配額。worker thread 可保護 event loop，但在同一個很小的 quota 下仍會爭用 CPU。

程式：[auth.js:67](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/math-app/routes/auth.js:67)、[共用程序](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/server.js:202)。證據：[cpu.json](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/cpu.json)。

**8. 正式日誌：部分耗時在 SQL 以外，需分拆量度（P1）**

| 香港時間 | 請求 | 總耗時 | 累計 sqlMs | poolWaitMs |
| --- | --- | ---: | ---: | ---: |
| 10 月 15 日 13:18:32 | POST /api/pet/brawl | 2,601 ms | 139 ms | 0 ms |
| 10 月 15 日 23:28:10 | GET /api/homework/class-analysis | 5,513 ms | 422 ms | 19 ms |
| 10 月 17 日 22:40:05 | POST /api/homework/class-analysis | 4,729 ms | 910 ms | 2 ms |
| 10 月 16 日 09:25:37 | POST /api/auth/login | 693 ms | 3 ms | 0 ms |

`sqlMs` 是客戶端累計時間，並行查詢可以重疊，也會包含網絡及排程等待；不能把總時間減 sqlMs 當成精確 CPU 時間。以上樣本支持增加 replay 排隊／執行、Excel 解析、密碼驗證、JSON 處理及回應輸出等 phase metrics。

每次週報預覽會讀取及解開 Excel 工作簿，再取得各級 roster 及計算結果。可按工作簿版本／學年／紀錄版本快取解析結果，資料變更時失效；重型報表工作移到 worker 或獨立工作程序。本地首次 require ExcelJS 曾阻塞 6.36 秒，其中 CPU 約 0.45 秒，這個 Windows 冷模組載入數字不能直接套用到 Render Linux；它只顯示同步冷載入也值得獨立量度。

正式寵物 replay 已有單 worker 與有界 queue；17 個抽樣慢 brawl 請求仍達約 1–2.6 秒，應先拆出 queue 與 execution，避免再次只延長 timeout。程式：[weekly-reports.js:127](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/homework-app/lib/weekly-reports.js:127)、[verifier.cjs](C:/Users/kochu/Documents/BuiO/artifacts/performance-audit-20261018/live-source/pet-app/lib/brawl/verifier.cjs)。

**9. Render：建議升級運算，但現有圖表未證實持續爆 CPU／OOM**

目前 Free instance 同時負責下載、登入、資料 API 及即時對戰。Free 在閒置 15 分鐘後可能休眠，再啟動約需一分鐘；它亦可被平台重新啟動。這是可解釋部分首次等待的已知條件。[Render Free 文件](https://render.com/docs/free)

本次讀取 /health 時 uptime 已超過 60 小時，故沒有把當次請求稱為 cold start。10 月 15 日課堂時段的分鐘樣本 CPU 峰值約 0.0327 核，16 日約 0.0220 核，低於工具回報 0.15 核上限；記憶體亦未接近 512 MiB。較早 13 日、前次修正前的分鐘樣本 CPU 峰值約 0.0976 核。這些樣本不能排除亞秒級停頓或 event-loop 阻塞，也沒有建立 OOM 或持續記憶體洩漏的證據。

付費選項：`0.5c-512mb` 約 US$7／月可作最低成本基線；若要同時承擔整班遊戲、登入及報表，建議以 `1c-2g` 約 US$25／月進行容量驗收。這些是 compute 費用，另有適用的工作區及流量費用；規格及價格已查閱 [Render 定價](https://render.com/pricing) 與 [compute plans](https://render.com/docs/compute-plans)。升級可改善容量及服務啟動條件，仍需修復上面的 callback、fallback 和素材問題。

先採垂直擴容。房間和正在進行的寵物模擬保存在 process 的 Map，增加多個 instances 前，要完成 Socket.IO adapter、房間擁有者路由及共享／恢復策略，否則不同請求可能到達沒有該局狀態的 instance。

另有舊服務 `BuiO`／buio.onrender.com 在 Ohio，已被手動暫停。需確認校內書籤均使用現用的新加坡網址。

**10. Supabase：有可改善項目，暫未見主要持續瓶頸**

- 同在新加坡；/health 的 Render 至 DB 單次診斷查詢約 3–4 ms。這只代表輕量查詢，不能代表所有 SQL。
- Database 約 117 MB；Free database 上限現為 500 MB。[Supabase 計費文件](https://supabase.com/docs/guides/platform/billing-on-supabase)
- `max_connections=60`；兩次快照分別約 8 個該 database 的後端，以及全庫 14 個連線；沒有 idle in transaction 或正在被其他 pid 阻擋的查詢。
- 累計 database cache hit 約 99.997%。熱門學年 roster 查詢平均約 0.512 ms；寵物 bootstrap 複合查詢平均約 7.535 ms。
- SQL 統計自 2026-08-17 起累計。434,278 次 roster 查詢及其他數十萬次查詢不是今天每分鐘的流量；本次兩次量測間這幾個 counter 亦沒有增加。
- 早前錢包 FOR UPDATE 曾有約 1.79 秒最慢值，但這是累計最大值；本次沒有發現當下鎖競爭。
- Performance Advisor 有 12 個缺少覆蓋外鍵的索引提示，全部為 INFO。包含 petbrawlduelseats(matchid)、petcoinpusherpayouts(playid)、petbrawlruns(petid) 等，適合逐一對照查詢及刪除父紀錄的成本後補索引。[Supabase 外鍵索引說明](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)

建議保留現有 region 與有界的 app pool（max 10），先量度 queue、連線建立及 SQL 本身。普通應用查詢目前缺少統一的 statement／lock deadline；可按操作設定期限並確保 timeout 會取消工作及釋放／回滾連線。不要只加一層 Promise.race，讓底層 SQL 繼續佔住連線。

連線模式應依實際部署連線字串及工作負載確認。長駐 Node server 不必因看到 Supavisor 就直接改成 transaction mode；需確認 session 功能及 prepared statements 相容。[Supavisor 官方 FAQ](https://supabase.com/docs/guides/troubleshooting/supavisor-faq-YyP5tI)

目前沒有該課堂的 Supabase CPU／I/O／egress 配額曲線，故未聲稱已排除所有 DB 峰值或配額問題。現有證據不足以把 Supabase 升級列為首個性能修復；先處理已重現的遊戲及伺服器缺陷。

**11. 其他實際故障及已部署改善**

10 月 14 日 Phonics TTS 日誌反覆出現 Google Cloud `BILLING_DISABLED`／403；這是語音生成不能成功的設定問題，可能表現成反覆等候或重試，需要另外修復計費／服務設定。它不能解釋所有遊戲 lag。

正式版本已包含前次的改動：HTTP JSON body deadline、部分相同讀取合併、在線 roster 去重、約 20 Hz 的 volatile 最新畫面傳送、replay 單 worker／有界 queue，以及寵物／塔防 loader 有限重試。這些已核對，沒有再當成尚未實施的方案。

簡單行走的對戰 packet 樣本平均 JSON 約 1.68 KB；啟用有延續字典的 deflate 後，該合成樣本平均約 57 bytes／frame，未計協定及控制訊息，實戰技能亦會較大。完整狀態仍可再精簡，但這份數據不支持把對戰訊息體積列為最優先原因。闖關亦已有 viewport culling；本次畫面約 256 個 children、實際 render list 38 個、326 個 physics bodies，沒有把已移除的全場繪製再列成未修缺陷。

**12. 建議落地順序與驗收**

| 次序 | 工作 | 驗收要求 |
| --- | --- | --- |
| 第一批 | 闖關 ack deadline／結果重新同步；闖關素材期限／恢復；寵物 transport fallback／frame watchdog | 遺失取題、交答案及 join 回覆、素材停滯、WebSocket 被封鎖、遊戲 frame 停送時，都能在有界時間恢復或提供可操作的狀態，不靠整頁 reload |
| 第二批 | 密碼運算離開主執行緒；報表解析快取／隔離；Render 有 CPU 餘量的 instance | 同時登入與對戰，監測 event-loop delay、server tick lag、replay queue；整班負載下仍持續更新 |
| 第三批 | 寵物本地輸入預測／權威校正；對手 jitter buffer | 150／300 ms RTT 下本地起手仍即時，伺服器結果一致；恢復、碰撞及攻擊不漂移 |
| 第四批 | 圖集輕量版、重新打包、fallback 素材按需下載、逐區預取、CDN、texture 淘汰 | 對照同一組角色及路線，冷載入與材質像素量明顯下降；舊 iPad 連玩 20–30 分鐘、重複換角色／場景亦穩定 |
| 第五批 | 針對實際查詢補索引、DB 操作期限、按需要再調 pool／方案 | 在指定上課時間量得的 SQL p95、lock wait、pool queue 有改善，且交易結果一致 |

正式上課應記錄：裝置型號／Safari 版本、同時人數、香港時間、入場耗時、下載失敗檔案、FPS p95／長幀、socket transport、RTT／jitter、最後 frame 年齡、重連原因、event-loop delay、各房間 tick lag、DB pool waitingCount、replay queue 及各操作 phase。只記錄診斷所需識別，不收集密碼、題目答案或學生個資。

建議先以 25–30 個隔離用戶及實體 iPad，分別測試「全部同時冷載入」、「部分登入、部分對戰」、「老師產生報表時對戰」、「單張圖片停滯」、「回覆遺失及斷線重連」。本次完成的是機制重現與雲端唯讀調查，未把桌面模擬結果當成正式課堂容量承諾。
