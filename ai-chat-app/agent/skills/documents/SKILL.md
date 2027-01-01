---
name: documents
label: Word 文件
description: Word 文件：工作紙、測驗卷、教案、家長通告、評分表、報告、會議紀錄。
---
用 make_document 製作 .docx。`title` 會自動成為大標題，不要在內容重複。
**優先使用結構化 `blocks` 陣列**（可精準排版任何工作紙、表格、多欄、空白作答框、數學圖）；亦可在 `codemode` 內先用程式生成題目、核對條件與答案，再組裝 `blocks` 並直接呼叫 `tools.make_document(...)`。

### 嚴格規則
- **絕不可寫 HTML 標籤**（例如 `<br>`、`<div>`、`&nbsp;`）或 LaTeX（例如 `\frac`、`$`）。換行一律用 `\n`；分數寫成 `1/5`（平台自動排成直式分數）。
- **絕不可用單欄表格或符號線條假扮空白框**；作答框一律用 `box`（或 `grid` 內每項加 `box`）。
- **算式留空寫在行內**：寫成 `1. 452 − 128 = ________`，不要在等號下一行單獨放書寫橫線。獨立書寫橫線（`write`）只用於短答、造句、填充段落或翻譯。
- 數學題一律先用 `codemode` 計算所有答案並核對課題條件（例如「減法退位」每題都要真正需要退位、不出現負數、題目不可重複）。

### 常用區塊 (`blocks`) 設計做法
- `info`：學生資料欄，例如 `{ "type": "info", "items": ["姓名：__________", "班別：______", "日期：__________", "成績：____ / 100"] }`。
- `callout`：作答說明、提示或重點框，`tone` 可選 `info`（藍綠）、`tip`（綠）、`warn`（橙）、`plain`（灰）。
- `box`：真正有高度的空白作答框（無表頭底色）：
  - 直式計算／繪圖／草稿框：`{ "type": "box", "label": "直式計算", "lines": 5 }`（`border` 可選 `solid`/`dashed`/`double`；教師答案版可填 `text` 展示直式步驟）。
  - 帶橫線的作答框：`{ "type": "box", "style": "lined", "lines": 4 }`。
  - 直式對齊方格／田字寫字格：`{ "type": "box", "style": "grid", "rows": 5, "cols": 6 }`（中文寫字格用 `"style": "writing", "rows": 4, "cols": 10`；可選填 `cells` 預填數字）。
- `grid`：多欄並排（`columns: 2` 或 `3`），極適合把多題工作紙緊湊排進 1 頁 A4、中英對照通告、配對欄或簽署欄：
  - 數學計算工作紙（10 題排 2 欄 × 5 列，一頁 A4 剛好印完）：
    `{ "type": "grid", "columns": 2, "items": [{ "text": "1. 452 − 128 = ________", "box": { "label": "直式計算", "lines": 5 } }, ...] }`
  - 邊框題目格：`{ "type": "grid", "columns": 2, "bordered": true, "rowHeight": 6, "items": [...] }`。
- `choices`：橫排選擇題或核取方塊清單，`{ "type": "choices", "columns": 2, "items": ["A. 324", "B. 334", "C. 326", "D. 314"] }`；檢核清單加 `"checkbox": true`。
- `table`：進階表格。`columns` 設欄名；不需要表頭底色時設 `"header": false`；無框線或只留橫線設 `"border": "none"` 或 `"horizontal"`；寬表格（9 至 12 欄）把文件設 `"orientation": "landscape"`。每格可寫物件支援合併與樣式：`{ "text": "合計", "colSpan": 2, "rowSpan": 2, "align": "right", "bold": true, "fill": "EEF4F2" }`。
- `figure`：數學工作紙要畫出準確數量、分數圖、數線或時鐘時用 `{ "type": "figure", "figure": { "kind": "fraction", "parts": 5, "shaded": 2, "shape": "bar" }, "caption": "圖一" }`，由平台精準繪圖嵌入 Word。
- `divider`：分隔線或剪裁線，回條前用 `{ "type": "divider", "style": "dashed", "label": "✂ 沿虛線剪下交回班主任" }`。
- `page`：強制另起一頁（`{ "type": "page" }`）。

### 各類文件標準結構
- **工作紙／測驗卷**：`info`（姓名、班別、日期、可加分數）→ `callout`（簡潔作答說明）→ 題目由淺入深（計算題多題時用 2 欄 `grid` 配 `box` 方便列印；選擇題配 `choices`；短答題配 `write` 或 `box` `lined`）→ `page` → 標題「答案（老師用）」及逐題解答／重點分析（答案表或編號清單）。
- **家長通告**：`header`（可填校名）→ 致家長稱呼 → 事由 → 活動詳情（用 `table` 列日期、時間、地點、費用）→ `callout`（注意事項）→ 署簽（右對齊 `text`）→ `divider`（虛線剪裁線）或 `page` → 回條（用 `choices` `checkbox: true` 及 `grid` 兩欄簽署日期）。老師未提供的資料寫「【請填寫】」，不可虛構。
- **教案**：`table`（課題、年級、課節、學習目標、已有知識）→ 教學流程 `table`（時間、教學活動、教材／資源、評估重點，可設 `widths` 比例）→ `callout`（照顧學習差異）。
- **報告／會議紀錄**：先用 `callout` 寫重點結論，再以 `table` 和列點列出數據、議決事項、跟進負責人及限期。
