# AI 助手試驗版

用 Pi 完整版（`@earendil-works/pi-coding-agent`）做的獨立試驗，不屬於網站，也不會開啟真實資料庫。學生全部虛構。

- 開啟：`npm start`，然後到 http://localhost:3400（只限這部電腦）
- 測試：`npm test`（用假的 AI，不用額度）
- 命令行試一次真的 AI：`node try.mjs "P3 成績 PPT"`，加 `--qwen` 或 `--model=…` 換模型
- AI 用 `.env` 的第二個 Cloudflare 帳戶（`CLOUDFLARE_ACCOUNT_ID2`、`CLOUDFLARE_AI_TOKEN2`），每日免費 10,000 neurons，早上八時重設

| 檔案 | 用途 |
|---|---|
| `lib/agent.mjs` | 工具、指示、完成前的檢查、用量上限。Pi 的檔案和指令工具全部不提供 |
| `lib/check.mjs` | 數字有沒有來源、算式對不對 |
| `lib/layout.mjs`、`lib/files.mjs` | 版面、PowerPoint、Word、Excel、預覽 |
| `skills/*/SKILL.md` | 技能。加一個資料夾就多一項 |
| `lib/school.mjs` | 虛構學校和現有的唯讀查詢工具 |
