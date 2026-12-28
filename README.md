# 杯澳個人化學習平台 V2

杯澳學校的整合式教學平台。學生與教師可從同一入口使用數學、中文、英文、互動白板、學習報告及多人闖關遊戲。

## Render 部署素材

Render 執行 `npm install` 時，`preinstall` 會在建置副本執行 `scripts/render-prune.mjs`，排除美術原稿、製作參考檔、QA 截圖及測試產物。完整清單列於腳本內。本機安裝與 Git 仍保留原檔，首次下載儲存庫的大小不變。

新增美術素材時，先將遊戲要載入的成品放入對應模組的公開資源目錄。若建置流程日後要直接讀取原稿，請先調整排除清單並重新驗證建置。可用 `node --test tests/render-prune.test.cjs` 在暫存目錄驗證環境判斷及保留範圍。

### 編譯、快取與還原

- 首次取得原始碼或切換至此版本後，在根目錄執行 `npm install`（或 `npm ci`）再啟動。請勿停用 lifecycle scripts。白板、科學實驗室、寵物樂園、首頁和 RPG 由 `scripts/build-platform.mjs` 建立，毋須將生成的 dist 提交到 Git。AI 助手內附的執行依賴不受影響。
- Render 的 postinstall 使用 `$XDG_CACHE_HOME/buio-build-v1`，每個模組保留一份成品。快取鍵包含原始碼、素材、鎖檔、建置腳本、Node 版本及 Vite 設定。跨模組新增 import 時須同步更新 fingerprint 的外部輸入清單。輸出逐檔驗證，缺損會重新編譯。沒有持久化快取時仍可完整建置。本機一律走完整建置。
- 建置日誌中的 `[build] HIT` 表示重用已驗證的成品，`BUILD` 表示重新編譯。必要時設 `BUIO_BUILD_CACHE=off` 繞過快取，或使用 Render 的 Clear build cache & deploy。建置完成後，只有與 public 同一路徑且內容相同的寵物與 RPG 媒體會改用相對連結。設 `BUIO_DEDUP=off` 可改回獨立檔案。要恢復原設定，移除對應開關並重新部署。
- 上線後用 `npm run check:cdn` 檢查正式網域的 Cloudflare 命中狀態，使用與部署相同版本的本機建置。完整及精簡模型分別驗證，Cloudflare 快取鍵必須包含 `quality` 查詢參數。API、登入轉址、白板與報告等受保護路徑不應由共用快取提供。請勿啟用全站 Cache Everything。
- 完整建置後執行 `npm run audit:cdn -- --local`，以隔離測試資料逐個檢查公開資源的 HTTP 狀態、Cloudflare 快取標頭及受保護路徑。需要測試環境的 Chromium。執行 `npm run audit:cdn -- --live` 會在正式站按目錄和副檔名各抽一個小檔案，連續請求兩次。第二次須為 HIT，REVALIDATED 仍有回源。這項抽查不代表實際流量命中率。
- Cloudflare 保留既有寵物規則。另以 Cache Rules 的 Eligible for cache 配合來源標頭，限 `app.buioplatform.com` 的 GET、HEAD 及以下組合。科學實驗室 `/science-lab/assets/` 的 glb、wasm，`/shared/`、`/buzzer/assets/` 和 `/homework/js/` 的 mjs，以及 `/game/images/` 和 `/arcade/games/` 的 json。請勿覆蓋來源 TTL 或忽略查詢參數。
- `cdn-policy.cjs` 對可更換的程式和圖集資料設定 60 秒邊緣快取、一般影音 1 小時、第三方套件 30 天、指定建置目錄的雜湊檔名 1 年。瀏覽器沿用各模組原設定。更新同名素材時請同步更新引用版本，緊急更新可在 Cloudflare 清除受影響的 URL。

## 現有模組

- 數學練習：`/math`
- 互動白板：`/whiteboard`
- 教師學習報告：`/report.html`
- 中文學習：`/chinese`
- 英文學習：`/english`
- 多人闖關遊戲：`/game`
- 晶核守衛塔防：`/tower-defense`
- 奇趣科學島 3D 模擬實驗室：`/science-lab`
- 科學探究閣：`/science-inquiry`（學生影片分享、壓縮及老師審核）
- 網上功課：`/online-homework`（十九種題型，包括圖片、聆聽、錄音、寫作、相片和數學工具；Cloudflare AI 協助出題，自動批改或老師評分）
- AI 聊天助手：`/ai-chat`（只限老師；使用同一組 Cloudflare AI 設定。可查閱考績、數學練習、乘數表、欠交功課、網上功課、科學和字詞練習，只讀不改；文字中的學生姓名會先換成代號才交給 AI；可附最多 4 張圖片（保留 14 天，姓名要由老師自行遮蓋），也可製作互動小遊戲並在隔離框內即時試玩。學生使用 AI 的規範由管理員在 `/admin/ai-rules` 設定和試用，不影響老師；學生版還未開放。本機試用：`node scripts/start-online-homework-test.mjs --port=3300`）
- 寵物樂園養成與俯視冒險：`/pet`

Mario Kart／Quiz Kart 實驗模組已移除，`/kart/*` 不再是有效路由。

### 晶核守衛戰

完整單人塔防戰役包含三張可自由選擇的 ImageGen 原創科幻地圖、7 條分流路線與多個怪物入口、每章 15 波、9 種普通敵人與 3 名獨立 Boss、6 種可升至四級的高質素防禦塔、3 種主動技能、三種難度與最佳分數記錄。所有塔與敵人使用透明 3D 預渲染精靈，配合待機、懸浮、受擊、死亡、後座力及升級動畫；追蹤火箭、扇形噴火、雪花霜域、雷電、光束、爆炸和技能效果由 WebGL 粒子系統即時產生。每波有 30 秒整備倒數，玩家必須按難度答對指定數量的四選一題目取得知識鑰匙才可開戰；擊破敵人的少量殘骸晶幣不能取代答題。音樂、攻擊和介面音效均由 WebAudio 即時合成。

## 本機啟動

需要 Node.js 及 npm。首次使用先安裝依賴：

```bash
npm install
npm run dev
```

然後開啟 <http://127.0.0.1:3000>。

## 設定

主要環境變數由 `config.js` 讀取：

- `PORT`：HTTP 連接埠，預設為 `3000`
- `NODE_ENV`：`development` 或 `production`
- `SESSION_SECRET`：正式環境必須設定的 session 密鑰
- `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_AI_TOKEN`：網上功課的 AI 出題和老師的 AI 聊天助手；金鑰需 Workers AI 的 Read 和 Edit 權限；另加 Account Analytics 的 Read，AI 聊天助手便顯示 Cloudflare 的實際每日用量，否則由平台估算。未設定時，其他功能照常可用
- `CLOUDFLARE_ACCOUNT_ID2`、`CLOUDFLARE_AI_TOKEN2`、`CLOUDFLARE_ACCOUNT_ID3`、`CLOUDFLARE_AI_TOKEN3`…（依編號順序可繼續新增至 `4`、`5`、`6` 或更多，以及可選的 `CLOUDFLARE_ACCOUNT_NAME`、`CLOUDFLARE_ACCOUNT_NAME2`…）：額外的 Cloudflare AI 帳戶；設定後可在 AI 聊天助手與網上功課的「今日 AI 額度」面板手動切換，全校同步，目前帳戶額度用完時亦會自動轉用下一個帳戶
- `CLOUDFLARE_AI_TEXT_MODEL`、`CLOUDFLARE_AI_IMAGE_MODEL`：可選，更換 AI 模型；文字模型可用逗號列出後備模型。學生的 AI 按列出的次序使用；老師的功能固定先用較強的 Qwen 3.8，再用其他
- `OPENROUTER_API_KEY`（及可選的 `OPENROUTER_API_KEY2`、`OPENROUTER_API_KEY3`…、帳戶名稱 `OPENROUTER_ACCOUNT_NAME`、`OPENROUTER_ACCOUNT_NAME2`…）：可選，[OpenRouter 金鑰](https://openrouter.ai/settings/keys)。設定並重啟後，老師的 AI 聊天（「對話」和「工作」）及網上功課的 AI 出題會先用免費模型 GLM 5.3（`z-ai/glm-5.3:free`），次數用完、太忙或未能回應時會自動轉用下一個 OpenRouter 帳戶，全部用完再自動轉用 Cloudflare，先用 Qwen 3.8，再用 Gemma 4（出題時 Nemotron 排在兩者之間）。老師亦可自選 Nemotron 3.5 Super VL（`nvidia/nemotron-3.5-super-vl:free`），並在 AI 聊天助手與網上功課的額度面板查看合併餘額及手動切換帳戶（全校同步）。平台只會呼叫這兩個 `:free` 模型，不會產生費用。未設定時全部使用 Cloudflare。
- OpenRouter 的免費次數由整個帳戶共用：每分鐘 20 次、每日 50 次，累計購買滿 10 credits 後為每日 1,000 次。「工作」每一步算一次。頁頂的餘額由 OpenRouter 提供。
- 以下只用 Cloudflare：學生的 AI 聊天（OpenRouter 的條款要求年滿 18 歲）、批改學生已提交的作品、「自動」模式下的圖片，以及所有繪圖。NVIDIA 會記錄送到免費 Nemotron 的內容，並要求不要送出個人資料，所以涉及學生紀錄或附件時，平台會改用其他模型。老師在 AI 聊天附上的文字會先把學生姓名換成代號，圖片則會原樣送出。
- `GEMINI_API_KEY`（及可選的 `GEMINI_API_KEY2`、`GEMINI_API_KEY3`…、帳戶名稱 `GEMINI_ACCOUNT_NAME`、`GEMINI_ACCOUNT_NAME2`…）：可選，Google AI Studio 金鑰，設定後只供老師手動選用（設 `GOOGLE_AI=off` 可停用）。多個金鑰會自動合併每日估算額度，老師可在 AI 聊天助手與網上功課手動切換帳戶（全校同步），目前帳戶額度用完或金鑰被拒時亦會自動轉用下一個 Google 帳戶。請確認[支援地區](https://ai.google.dev/gemini-api/docs/available-regions)。
  - 老師在 AI 聊天助手選用 Google 時，如模型在輸出前繁忙或逾時，文字對話及工作會依序嘗試已設定且可用的 OpenRouter GLM 5.3、Cloudflare Qwen 3.8 和 Gemma 4。圖片沿用 Cloudflare 讀圖模型。學生對話仍只使用 Cloudflare。
- `AZURE_SPEECH_KEY`、`AZURE_SPEECH_REGION`：網上功課的朗讀錄音（與中文朗讀評估共用）。只在老師製作或試聽時使用；未設定時，學生會聽到裝置內置的語音
- `SESSION_MAX_AGE_DAYS`：登入 cookie 有效期，預設為 365 日；可按學校的裝置政策調短
- `DB_RETRY_ATTEMPTS`：資料庫唯讀查詢遇到暫時連線錯誤時的重試次數，預設為 2
- `DB_RETRY_BACKOFF_MS`：資料庫重試的初始退避時間，預設為 250 毫秒
- `DB_SLOW_QUERY_MS`：記錄慢資料庫查詢的門檻，預設為 1000 毫秒
- `SUPABASE_DB_URL`：設定後使用 PostgreSQL；未設定時使用本機 JSON 資料庫
- `CORS_ORIGINS`：正式環境允許的來源，以逗號分隔
- `MOCK_AUTH`：只供非正式環境測試登入

## 驗證

執行完整靜態與遊戲回歸測試：

```bash
npm run check
```

檢查生產依賴安全性：

```bash
npm run check:security
```

服務狀態可由 `/health` 或 `/api/health` 查詢，回應包含版本、環境、運行時間及資料庫模式。

需要已啟動伺服器的整合測試，可分別執行 `check:network-live`、`check:session-live`、`check:settings-live`、`check:host-ui-live`、`check:launchers-live`、`check:lasers-live` 及 `check:checkpoint-live`。

塔防模擬及平衡測試可執行 `npm run check:tower-defense`；伺服器啟動後，以 `npm run check:tower-defense-live` 驗證三張地圖、答題經濟、塔管理、技能、音效狀態、勝負結算及響應式畫面。

科學實驗室以 `npm run build:science-lab` 建立正式資源；`npm run check:science-lab` 驗證 5 個探究、科學安全、狀態保存及資源預算，`npm run check:science-lab-live` 驗證觸控版面、登入保護及非 WebGL 後備模式，`npm run check:science-lab-physics` 則以真實指標手勢回歸碰撞、浮力、摩擦、接線及其他科學狀態。

寵物樂園以 `npm run build:pet` 建立正式資源；`npm run check:pet` 驗證養成、經濟、素材及安全規則，`npm run check:pet-live` 則在桌面、iPad 橫向及手機尺寸驗收學生與老師完整流程。詳細內容見 `pet-app/README.md`。

科學探究閣以 `npm run check:science-inquiry` 驗證 JSON/PostgreSQL 審核、點讚及真實影片壓縮；`npm run check:science-inquiry-live` 在獨立測試資料庫啟動服務，驗證瀏覽器上傳、鏡頭錄影、老師發佈及下架、影片存取權限和手機版面。設定及限制見 `science-inquiry-app/README.md`。
