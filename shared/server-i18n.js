'use strict';

// Every module answers the browser with Chinese `message` text — validation
// errors, confirmations, import summaries. Rewriting each route would mean
// touching a hundred files and rewording each one at its call site, so instead
// the translation happens once, on the way out: res.json is wrapped and any
// message/reason/error field that matches a known Chinese string is swapped for
// its English twin. Anything not on the list is passed through untouched, so a
// student's name or a question's text can never be mangled by a near-miss.

const EXACT = new Map(Object.entries({
  // --- auth / accounts (math-app/routes/auth.js) -------------------------
  '登入成功': 'Signed in',
  '已登出': 'Signed out',
  '請輸入學號和密碼': 'Enter your ID and password',
  '學號不存在': 'That ID does not exist',
  '密碼錯誤': 'Wrong password',
  '未登入': 'Not signed in',
  '服務暫時繁忙，請稍後再試': 'The service is temporarily busy. Please try again shortly.',
  '請先登入': 'Please sign in first',
  '請先登入。': 'Please sign in first.',
  '這是示範帳戶，正在前往示範學校，可能需要一分鐘。請在那裏再登入一次。': 'This is a demonstration account. Opening the demonstration school, which can take a minute. Please sign in again there.',
  '這個遊戲不在 App 內提供，請用網站。': 'This game is not part of the app. Please use the website.',
  '請先登入平台。': 'Please sign in to the platform first.',
  '權限不足，僅限教師存取': 'Teachers only',
  '請先輸入 Admin 密碼': 'Enter the Admin password first',
  'Admin 已解鎖': 'Admin unlocked',
  'Admin 密碼不正確': 'Wrong Admin password',
  '模組設定不正確。': 'That module setting is not valid.',
  '不支援的語言': 'Unsupported language',
  '語言設定已更新': 'Language updated',
  '參數不完整': 'Some details are missing',
  '缺少學號或姓名': 'Missing ID or name',
  '請填寫完整資訊 (學號/教師編號、姓名、密碼)': 'Please fill in every field (ID, name, password)',
  '學號格式不正確': 'That ID is not in a valid format',
  '無效的學生 ID': 'Invalid student ID',
  '學號屬於教師帳戶': 'That ID belongs to a teacher account',
  '此帳號已經存在': 'That account already exists',
  '帳號建立成功': 'Account created',
  '帳號已成功刪除': 'Account deleted',
  '無法刪除自己目前登入的帳號': 'You cannot delete the account you are signed in with',
  '找不到該帳號': 'Account not found',
  '更新成功': 'Updated',
  '不允許更新此欄位': 'That field cannot be updated',
  '密碼最少需要 6 個字元': 'A password needs at least 6 characters',
  '請提供有效的教師編號': 'Enter a valid teacher ID',
  '密碼過長，請使用不超過 72 位元組的密碼': 'The password is too long. Use no more than 72 bytes.',
  '兩次輸入的新密碼不一致': 'The new passwords do not match',
  '找不到該教師帳戶': 'Teacher account not found',
  '教師密碼已更新': 'Teacher password updated',
  '請提供有效的學號': 'Enter a valid student ID',
  '找不到該學生帳戶': 'Student account not found',
  '學生密碼已更新': 'Student password updated',
  '班號必須是 1 至 99 的整數': 'Class number must be a whole number from 1 to 99',
  '請提供學生資料': 'Please supply the student rows',
  '每次最多匯入 200 名學生': 'Up to 200 students can be imported at a time',
  'Excel 內有重複學號': 'That Excel file has duplicate student IDs',

  // --- quiz / stats (math-app) ------------------------------------------
  '沒有進行中的測驗': 'No quiz is in progress',
  '沒有進行中的測驗，請先取得題目': 'No quiz in progress — fetch some questions first',
  '答案資料格式不正確，請重試。': 'The answer format is invalid. Please try again.',
  '測驗已更改，請重新載入。': 'The quiz has changed. Please reload.',
  '找不到這一題，請重新載入。': 'This question is unavailable. Please reload.',
  '請提供答案陣列': 'Please supply the answers array',
  '答案已提交': 'Answers submitted',
  '此題型不在你的年級範圍。': 'That question type is outside your year level.',
  '學年不正確': 'Invalid academic year',
  '班級不正確，只支援 P1 至 P6。': 'Invalid class — only P1 to P6 are supported.',
  '請提供要停用的級別。': 'Please say which levels to switch off.',
  '至少要保留一個級別，否則學生沒有題目可以做。': 'Keep at least one level on, or students will have nothing to answer.',
  '未知的題目級別：': 'Unknown question level: ',

  // --- homework ---------------------------------------------------------
  '科長設定已儲存': 'Monitor settings saved',
  '記錄已更新': 'Record updated',
  '記錄已刪除': 'Record deleted',
  '請為所有學生選擇狀態': 'Choose a status for every student',
  '學生狀態資料不正確': 'The student status data is not valid',
  '請新增 1 至 12 份功課': 'Add between 1 and 12 pieces of homework',

  // --- online homework --------------------------------------------------
  '找不到這份功課。': 'Homework not found.',
  '只有出題老師可以修改這份功課。': 'Only the teacher who made this homework can change it.',
  '功課已派發，不能再改題目。請先收回，或複製一份再改。': 'This homework has been given out, so its questions are fixed. Take it back or make a copy.',
  '這份功課已在另一個分頁或裝置更新，請重新載入。': 'This homework was changed in another tab or device. Please reload.',
  '這份功課未派發。': 'This homework has not been given out.',
  '已有學生開始作答，不能收回。你可以複製一份再改。': 'Pupils have already started, so it cannot be taken back. You can make a copy.',
  '未能接受這個答案。': 'That answer could not be accepted.',
  '老師已關閉這份功課。': 'Your teacher has closed this homework.',
  '還有題目未完成，請先做完。': 'Some questions are unfinished.',
  '評分不正確。': 'That mark is not valid.',
  '這位學生未交功課。': 'This pupil has not handed in the homework.',
  '找不到題庫。': 'Question set not found.',
  '請選擇計算課題。': 'Choose a calculation topic.',
  '請先輸入功課名稱。': 'Enter a homework name first.',
  '請先加入最少一題。': 'Add at least one question first.',
  '截止日期不正確。': 'The due date is not valid.',
  '請選擇圖片或錄音。': 'Choose a picture or a recording.',
  '檔案太大，請選擇 10 MB 以下的檔案。': 'That file is too large. Choose one under 10 MB.',
  '請先輸入主題。': 'Enter a topic first.',
  '請選擇題型和題數。': 'Choose the question types and how many.',
  '每次最多生成 15 題。': 'Up to 15 questions can be made at a time.',
  '請先輸入主題或課文。': 'Enter a topic or a passage first.',
  '沒有地方需要配圖。': 'Nothing needs a picture.', '請先輸入句子，並用 [ ] 括着答案。': 'Enter the sentence first, with each answer in [ ].', 'AI 想不到合適的干擾詞，請自行輸入。': 'The AI found no suitable wrong words. Please type your own.',
  '請先描述圖片。': 'Describe the picture first.', '請先輸入選項。': 'Enter the options first.',
  '不支援這個 AI 功能。': 'That AI feature is not available.',
  'AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。': 'AI is not set up. An administrator needs to add the Cloudflare account ID and Workers AI key.',
  '請先輸入內容。': 'Type something first.',
  '內容太長，最多 8000 字。': 'That is too long. The limit is 8,000 characters.',
  '上一個回答還未完成，請稍等或先按停止。': 'The last answer is still being written. Wait, or press Stop.',
  '找不到這個對話。': 'That conversation cannot be found.',
  '這個對話已很長，請開新對話。': 'This conversation is very long. Please start a new one.',
  '內容有學生的個人資料，不會傳送給 AI。': 'This contains pupils’ personal details, so it was not sent to the AI.',
  '上一個 AI 要求仍在處理，請稍等。': 'Your last AI request is still running. Please wait.',
  '找不到這個 AI 要求，請重新生成。': 'That AI request was lost. Please try again.',
  '未能完成，請再試。': 'It could not be finished. Please try again.',
  '朗讀錄音未設定。請管理員加入 Azure 語音金鑰。': 'Recorded reading is not set up. An administrator needs to add the Azure Speech key.',
  '這份功課的朗讀錄音正在製作，請稍等。': 'The reading for this homework is still being made. Please wait.',
  '試聽次數太密，請稍後再試。': 'Too many samples at once. Please wait a moment.',
  '有粵拼不正確，未能讀出。': 'One of the Jyutping readings is not valid, so it could not be read.',
  '粵拼不正確。每個字要有一個讀音和聲調，例如：zoeng2 daai6。': 'That Jyutping is not valid. Give each character a sound and a tone, such as zoeng2 daai6.',
  '請輸入 1 至 12 個中文字。': 'Enter 1 to 12 Chinese characters.',
  'Azure 拒絕了語音金鑰，請管理員檢查設定。': 'Azure refused the speech key. An administrator needs to check it.',
  '語音服務太忙，或本月免費額度已用完。': 'The speech service is busy, or this month’s free allowance is used up.',
  '暫時未能製作朗讀，請稍後再試。': 'The reading could not be made just now. Please try again later.',
  'AI 太久沒有回應，請再試。': 'The AI took too long to answer. Please try again.',
  '暫時連不上 AI，請稍後再試。': 'The AI cannot be reached right now. Please try later.',
  '今日的免費 AI 用量已用完，早上八時會重設。': 'Today’s free AI allowance is used up. It resets at 8 a.m.',
  'AI 模型已停用或不可用，請管理員更換模型。': 'The AI model is no longer available. An administrator needs to change it.',
  'AI 現在太忙，請稍後再試。': 'The AI is busy. Please try again shortly.',
  'Cloudflare 拒絕了 AI 金鑰，請管理員檢查設定。': 'Cloudflare refused the AI key. An administrator needs to check it.',
  '找不到這個 AI 帳戶。': 'That AI account was not found.',
  'AI 未能處理這個要求，請修改內容後再試。': 'The AI could not handle that request. Change it and try again.',
  '找不到這份作品。': 'That piece of work was not found.',
  '這份作品沒有文字或相片。': 'This work has no words or photos.',
  '找不到這份作品的相片。': 'The photos of this work were not found.',
  'AI 正在看其他作品，請稍等。': 'The AI is busy with other work. Please wait.',
  'AI 給出的內容不完整，請再試一次。': 'The AI’s answer was incomplete. Please try again.',
  'AI 出的題目未能通過核對，請再試一次，或把主題寫得具體一點。': 'The AI’s questions did not pass the check. Please try again, or make the topic more specific.',
  'AI 未能畫出圖片，請再試。': 'The AI could not draw a picture. Please try again.',
  'AI 未能完成，請再試。': 'The AI could not finish. Please try again.',
  '不能讀取這張圖片，請改用 JPG 或 PNG。': 'That picture could not be read. Use a JPG or PNG.',
  '不能讀取這段錄音，請再錄一次。': 'That recording could not be read. Please record again.',
  '錄音太長，請再錄一次。': 'That recording is too long. Please record again.',
  '有一段錄音未能送出，請再錄一次。': 'One recording could not be sent. Please record it again.',
  '不能讀取這個檔案，請再試。': 'That file could not be read. Please try again.',
  '不能讀取這張相片，請再拍一次。': 'That photo could not be read. Please take it again.',
  '有一張相片未能送出，請再拍一次。': 'One photo could not be sent. Please take it again.',
  '字詞或粵拼不正確。': 'The word or its Jyutping is not valid.',
  '這一題不可以錄音作答。': 'This question does not take a spoken answer.',
  '這份功課已經交了。': 'This homework has already been handed in.',

  // --- assessment report ------------------------------------------------
  '只限老師使用': 'Teachers only',
  '請選擇 Excel 檔案': 'Please choose an Excel file',
  '檔案不是有效的 .xls 或 .xlsx Excel 檔案': 'That file is not a valid .xls or .xlsx workbook',
  'Excel 內沒有可用的考評工作表': 'That workbook has no usable assessment sheets',
  '此項目沒有原始 Excel 檔案': 'This entry has no original Excel file',
  '無法讀取已解析的考評資料': 'Could not read the parsed assessment data',
  '沒有可遷移的考評資料': 'There is no assessment data to migrate',
  '遷移資料缺少檔名': 'The migration data has no filename',

  // --- Cantonese module -------------------------------------------------
  '找不到作業': 'Assignment not found',
  '找不到項目': 'Item not found',
  '找不到題目': 'Question not found',
  '找不到該題目': 'Question not found',
  '找不到嘗試': 'Attempt not found',
  '部分題目找不到': 'Some questions could not be found',
  '缺少 assignmentId': 'Missing assignmentId',
  '缺少 assignmentId 或 itemId': 'Missing assignmentId or itemId',
  '缺少 category': 'Missing category',
  '缺少 category / traditionalText / englishMeaning': 'Missing category / traditionalText / englishMeaning',
  '缺少 category 或 itemIds': 'Missing category or itemIds',
  '缺少 file': 'Missing file',
  '缺少 text': 'Missing text',
  '缺少 targetClassname / targetGroup / title': 'Missing targetClassname / targetGroup / title',
  '缺少作業或題目資料': 'Missing assignment or question data',
  '缺少音檔': 'Missing audio file',
  '只接受圖片檔': 'Image files only',
  '必須提供 5 個練習項目': 'Exactly 5 practice items are required',
  '請剛好選擇 5 題': 'Pick exactly 5 questions',
  '每個項目都需要中文與英文翻譯': 'Every item needs both the Chinese and the English',
  '該類別已存在相同的題目': 'That category already has this question',
  'Azure 粵語發音評估尚未設定。': 'Azure Cantonese pronunciation scoring is not configured.',
  'Azure 粵語語音辨識尚未設定。': 'Azure Cantonese speech recognition is not configured.',
  'Azure 語音服務等候逾時，請再試一次。': 'The Azure speech service timed out. Please try again.',
  'Supabase Storage 尚未設定。': 'Supabase Storage is not configured.',
  '缺少發音評估參考文字。': 'The pronunciation check has no reference text.',
  '題目的粵拼資料不完整，今次不評分。': 'This question is missing Jyutping data, so it will not be scored.',
  '未取得音素層級分數，今次結果不會當作通過。': 'No phoneme-level score came back, so this attempt will not count as a pass.',
  '未能清楚辨識讀音，請再錄一次。': 'That reading was not clear enough — please record again.',
  '辨識信心太低，今次不評分，請在較近咪高峰的位置再錄。': 'Recognition confidence was too low to score. Move closer to the microphone and record again.',
  '同一時間評分的同學太多，請等幾秒再按錄音。': 'Too many classmates are being scored right now. Wait a few seconds and record again.',
  '錄音內容是空的，請重新錄音。': 'The recording is empty. Please record again.',
  '錄音太短，請按下錄音後完整讀出答案。': 'That recording is too short — press record and read the whole answer.',
  '收音太小聲，請把 iPad 或咪高峰移近一點再試。': 'That was too quiet. Move the iPad or microphone closer and try again.',
  '環境聲音太嘈，未能公平評分；請靠近咪高峰再試。': 'It is too noisy to score fairly. Move closer to the microphone and try again.',
  '聲音過大而失真，請稍為遠離咪高峰再試。': 'That was loud enough to distort. Move back a little and try again.',
  '錄音必須是 WAV 格式。': 'The recording must be a WAV file.',
  '錄音必須是單聲道 16-bit PCM WAV。': 'The recording must be mono 16-bit PCM WAV.',
  'WAV 錄音缺少音訊資料。': 'The WAV recording has no audio data.',
  'WAV 錄音資料不完整。': 'The WAV recording is incomplete.',

  // --- English spelling -------------------------------------------------
  '每個單字必須是 2–12 個英文字母': 'Each word must be 2–12 English letters',

  // --- Phonics ----------------------------------------------------------
  '只可選擇英式或美式英語': 'Choose either British or American English',
  '只有老師可以預覽口音。': 'Only teachers can preview the accent.',
  '教師預覽不會寫入學生進度': 'Teacher previews are not written to student progress',
  '班級無效': 'Invalid class',
  '學年不存在': 'That academic year does not exist',
  '學年無效': 'Invalid academic year',
  '找不到這個 Phonics 單字': 'That phonics word was not found',
  '無效的 Phonics 單字。': 'Invalid phonics word.',
  'audioType 只可為 word、segment 或 blend': 'audioType must be word, segment or blend',
  'segmentIndex 無效': 'Invalid segmentIndex',
  'blendLength 無效': 'Invalid blendLength',

  // --- Quiz games / question banks --------------------------------------
  '只有老師可以選擇課堂題庫。': 'Only teachers can choose the class question bank.',
  '缺少題庫名稱。': 'The question bank needs a name.',
  '年級選項無效。': 'Invalid grade.',
  '科目選項無效。': 'Invalid subject.',
  '至少需要一條題目。': 'At least one question is needed.',
  '題庫不存在。': 'That question bank does not exist.',
  '題庫不存在或沒有題目。': 'That question bank does not exist, or has no questions.',
  '題庫不存在或無權限。': 'That question bank does not exist, or is not yours.',
  '示範題庫無法修改。': 'The demo question bank cannot be edited.',
  '示範題庫無法刪除。': 'The demo question bank cannot be deleted.',
  '遊戲題庫需要 Postgres 資料庫（開發模式可使用示範題庫）。': 'Game question banks need a Postgres database (the demo bank works in development).',
  '未有學生加入。': 'No students have joined yet.',
  '不能再加場了。': 'No more arenas can be added.',
  '找不到這個場。': 'That arena was not found.',
  '這個場已經滿了，請選另一個。': 'That arena is full. Please pick another.',
  '這個場沒有開始，請選另一個。': 'That arena did not start. Please pick another.',
  '這個遊戲不能更改場數。': 'The number of arenas cannot be changed in this game.',
  '這一隊已經滿了，請選另一隊。': 'That team is full. Please pick the other one.',
  '現在不能轉場。': 'You cannot change arena now.',
  '遊戲已經結束。': 'The game is over.',
  '無法產生房間代碼': 'Could not generate a room code',
  '搵唔到呢個房間，請檢查代碼。': 'That room could not be found — check the code.',

  // --- Tower defence ----------------------------------------------------
  '請先加入老師建立的塔防房間。': 'Join your teacher’s tower-defence room first.',
  '你尚未加入這個塔防房間。': 'You have not joined this tower-defence room.',
  '老師已結束這個課堂。': 'Your teacher has ended this class.',
  '老師尚未開始，或課堂已經結束。': 'Your teacher has not started yet, or the class has ended.',
  '這個課堂已經結束。': 'This class has ended.',
  '這條題目已經失效。': 'That question is no longer valid.',
  '遊戲答題連線已失效，請重新開始。': 'The quiz connection dropped. Please start again.',
  '找不到這個房間，請重新選擇。': 'That room was not found. Please pick again.',
  '找不到所選題庫。': 'The chosen question bank was not found.',
  '目前只可使用內置題庫。': 'Only the built-in question bank is available right now.',
  '塔防題庫的每一題必須有四個選項。': 'Every tower-defence question needs four choices.',
  '房間狀態不正確。': 'The room is not in the right state.',
  '無法選擇這個戰場。': 'That battlefield cannot be chosen.',
  '戰役已經開始，不能更換戰場。': 'The campaign has started — the battlefield cannot be changed.',
  '暫時無法建立房間代碼，請再試一次。': 'Could not create a room code just now. Please try again.',

  // --- maths: question-type names, categories and tiers -----------------
  // These reach the browser as `name`/`category` on tag rows, so translating
  // them here covers the quiz card, the radar chart and the type picker at once.
  '加法': 'Addition',
  '減法': 'Subtraction',
  '乘法': 'Multiplication',
  '除法': 'Division',
  '功課記錄已被更新，請核對最新記錄後再儲存。': 'This homework record has changed. Review the latest saved record before saving again.',
  '記錄版本不正確': 'The record version is invalid',
  '混合': 'Mixed',
  '其他': 'Other',
  '未知': 'Unknown',
  '銅': 'Bronze',
  '銀': 'Silver',
  '金': 'Gold',
  '鑽': 'Diamond',
  '2個數加法 (18以內、無進位)': 'Add 2 numbers (up to 18, no carrying)',
  '2個數加法 (18以內、有進位)': 'Add 2 numbers (up to 18, with carrying)',
  '2個數減法 (18以內、無退位)': 'Subtract 2 numbers (up to 18, no borrowing)',
  '2個數加法 (2位數、有進位、和<100)': 'Add 2 numbers (2-digit, carrying, sum < 100)',
  '3個數加法 (2位數、無進位、和<100)': 'Add 3 numbers (2-digit, no carrying, sum < 100)',
  '3個數加法 (2位數、有進位、和<100)': 'Add 3 numbers (2-digit, carrying, sum < 100)',
  '2個數加法 (3位數、有進位、和<1000)': 'Add 2 numbers (3-digit, carrying, sum < 1000)',
  '3個數加法 (3位數、有進位、和<1000)': 'Add 3 numbers (3-digit, carrying, sum < 1000)',
  '2個數減法 (3位數、無退位)': 'Subtract 2 numbers (3-digit, no borrowing)',
  '2個數減法 (3位數、有退位)': 'Subtract 2 numbers (3-digit, borrowing)',
  '3個數加減混合 (3位數、由左至右、結果<1000)': 'Add and subtract 3 numbers (3-digit, left to right, result < 1000)',
  '個位乘個位 (2/3/4/5/10 乘法表)': 'Single × single (2/3/4/5/10 times tables)',
  '個位乘個位 (6/7/8/9 乘法表)': 'Single × single (6/7/8/9 times tables)',
  '表內除法 (無餘數)': 'Times-table division (no remainder)',
  '表內除法 (有餘數，只寫商)': 'Times-table division (remainder, quotient only)',
  '2位數乘1位數 (無進位)': '2-digit × 1-digit (no carrying)',
  '2位數乘1位數 (有進位)': '2-digit × 1-digit (with carrying)',
  '3位數乘1位數 (無進位)': '3-digit × 1-digit (no carrying)',
  '3位數乘1位數 (有進位)': '3-digit × 1-digit (with carrying)',
  '3個數連乘': 'Multiply 3 numbers',
  '2位數÷1位數 (有餘數，只寫商)': '2-digit ÷ 1-digit (remainder, quotient only)',
  '3位數÷1位數 (無餘數)': '3-digit ÷ 1-digit (no remainder)',
  '3位數÷1位數 (有餘數，只寫商)': '3-digit ÷ 1-digit (remainder, quotient only)',
  '3個數四則混合 (先乘除後加減、無括號)': 'Mixed operations, 3 numbers (× ÷ before + −, no brackets)',
  '3個數四則混合 (有小括號)': 'Mixed operations, 3 numbers (with parentheses)',
  '2位數乘2位數 (無進位)': '2-digit × 2-digit (no carrying)',
  '2位數乘2位數 (有進位)': '2-digit × 2-digit (with carrying)',
  '3位數乘2位數 (無進位)': '3-digit × 2-digit (no carrying)',
  '3位數乘2位數 (有進位)': '3-digit × 2-digit (with carrying)',
  '2位數÷2位數 (有退位、無餘數)': '2-digit ÷ 2-digit (borrowing, no remainder)',
  '2位數÷2位數 (有退位、有餘數，只寫商)': '2-digit ÷ 2-digit (borrowing, remainder, quotient only)',
  '3位數÷2位數 (有退位、無餘數)': '3-digit ÷ 2-digit (borrowing, no remainder)',
  '3位數÷2位數 (有退位、有餘數，只寫商)': '3-digit ÷ 2-digit (borrowing, remainder, quotient only)',
  '4個數四則混合 (含小括號)': 'Mixed operations, 4 numbers (with parentheses)',
  '4個數四則混合 (含中括號)': 'Mixed operations, 4 numbers (with square brackets)',
  '兩位數加法 (無進位)': '2-digit addition (no carrying)',
  '兩位數減法 (無退位)': '2-digit subtraction (no borrowing)',
  '兩位數÷一位數 (整除)': '2-digit ÷ 1-digit (exact)',
  '三位數÷一位數 (商中間有零)': '3-digit ÷ 1-digit (zero inside the quotient)',
  '三位數÷一位數 (商尾數有零)': '3-digit ÷ 1-digit (zero at the end of the quotient)',
  '需要大量練習，建議從基礎概念重新學習': 'Needs a lot of practice — go back to the basics',
  '需要加強練習，注意計算步驟': 'Needs more practice — watch the working steps',
  '接近達標，再多練習幾次即可掌握': 'Nearly there — a few more rounds should do it',
  '表現良好，繼續保持': 'Doing well — keep it up',

  '你未獲委任為科長，無權進入欠交功課模組。': 'You are not a subject monitor, so the missing-homework module is not open to you.',
  '科任老師設定已儲存': 'Subject-teacher settings saved',
  '學年或班別不正確': 'The academic year or class is not valid',
  '科任老師設定資料不正確': 'The subject-teacher settings are not valid',
  '任教老師必須是現有教師帳戶': 'The assigned teacher must be an existing teacher account',
  '你未獲委任教授此班別及科目': 'You are not assigned to teach this class and subject',
  '老師已結束課堂': 'Your teacher has ended the class',
  '課堂可見範圍設定不正確。': 'The classroom visibility settings are invalid.',
  '未能讀取課堂設定，請稍後重試。': 'Could not load classroom settings. Please try again shortly.',
  '課堂已關閉，請重新開啟。': 'The classroom has closed. Please open it again.',
  '只可設定自己的課堂。': 'You can only configure your own classroom.',
  '你不屬於這個課堂。': 'You are not eligible to join this classroom.',
  '所選班級或組別沒有學生。': 'There are no students in the selected classes or groups.',
  '老師尚未開啟課堂，或課堂已關閉': 'Your teacher has not started the class, or it has already closed',
  '老師連線中斷超過保留時間，課堂已關閉，請重新加入新課堂': 'The class closed because the teacher did not reconnect in time. Please join a new class',
  '預覽學生': 'Preview student',

  // --- homework subjects (sent as `name` on each subject row) -----------
  '中文 A組': 'Chinese, Group A',
  '中文 B組': 'Chinese, Group B',
  '英文 A組': 'English, Group A',
  '英文 B組': 'English, Group B',
  '數學 A組': 'Maths, Group A',
  '數學 B組': 'Maths, Group B',
  '常識': 'General Studies',
  '人文': 'Humanities',
  '科學': 'Science',
  '視藝': 'Visual Arts',
  '音樂': 'Music',
  '體育': 'PE',
  '電腦': 'Computing',
  '普通話': 'Putonghua',

  // --- phonics accents (sent as accentLabel and inside the accents map) ---
  '英式英語': 'British English',
  '美式英語': 'American English',

  // --- classroom sockets (acks, not res.json — translated in the browser) --
  '建立房間失敗。': 'Could not create the room.',
  '老師已關閉房間。': 'Your teacher closed the room.',
  '老師已離開，房間已關閉。': 'Your teacher left, so the room has closed.',

  // --- names of the banks and games that ship with the platform ----------
  '晶核學院綜合題庫': 'Bastion Academy Mixed Bank',
  '示範題庫（常識問答）': 'Demo Bank (General Knowledge)',
  '無限跳跳跳': 'Endless Jump',
  '晶核守衛戰': 'Crystal Bastion',

  // --- Pet paradise -----------------------------------------------------
  '學生功能只供學生使用。': 'This is a student-only feature.',
  '缺少防重複提交識別碼。': 'Missing the duplicate-submission token.',
  '請提供防止重複提交識別碼。': 'Please supply a duplicate-submission token.',
  // --- arcade games (arcade-app/server) ----------------------------------
  '取題請求識別碼不正確。': 'That question request is not valid.',
  '請先看清楚題目，稍後再答。': 'Take a moment to read carefully, then answer.',
  '找不到由你開啟的課堂。': 'No class opened by you was found.',
  '課堂正由另一個分頁控制。': 'Another tab is running this class.',
  '請先以老師身份登入。': 'Please sign in as a teacher first.',
  '找不到這個遊戲。': 'That game was not found.',
  '正在建立房間。': 'The room is being created.',
  '你尚未加入這個房間。': 'You have not joined this room yet.',
  '房間已滿。': 'The room is full.',
  '請稍後再試。': 'Please try again shortly.',
  '暫時未能完成，請再試。': 'That could not be completed. Please try again.',
  // --- buzzer ---
  '每題分數須為 1 至 10000 的整數。': 'Points per question must be a whole number from 1 to 10000.',
  '請選擇有效的科目組別。': 'Choose a valid subject group.',
  '找不到搶答課堂。': 'That buzz class was not found.',
  '請保持搶答畫面開啟，並等待時鐘同步。': 'Keep the buzz page open and wait for the clock to synchronize.',
  '網絡未能同步，請重新連線。': 'The network could not synchronize. Please reconnect.',
  '只有學生可以搶答。': 'Only pupils can buzz.',
  '無效題號。': 'That question number is not valid.',
  '本題尚未準備好或已結束。': 'This question is not ready yet or has ended.',
  '有學生未同步或已離線，請確認所有同學已準備好後再搶答。': 'A pupil is not synchronized or is offline. Check that everyone is ready, then try again.',
  '只有老師可以操作。': 'Only teachers can do this.',
  '老師已結束課堂。': 'Your teacher has ended the class.',
  '有學生重新連線，請確認所有同學已準備好後再搶答。': 'A pupil has reconnected. Check that everyone is ready, then try again.',
  '本題已開始，請待本題結束後加入。': 'This question has started. Join when it has ended.',
  '題目已更新，請重試。': 'The question has changed. Please try again.',
  '請先完成或取消本題。': 'Finish or cancel this question first.',
  '請等待學生加入課堂。': 'Wait for pupils to join the class.',
  '這一題已結束。': 'This question has ended.',
  '請先加入課堂。': 'Join the class first.',
  '本題已同步或已結束。': 'This question is already synchronized or has ended.',
  '未能及時同步本題。': 'This question could not be synchronized in time.',
  '尚未開始或已有同學搶答。': 'It has not started yet, or a classmate has already buzzed.',
  '請選擇正確或錯誤。': 'Choose correct or incorrect.',
  '本題已評分。': 'This question has been judged.',
  '請等待學生搶答。': 'Wait for a pupil to buzz.',
  '題目已更新。': 'The question has changed.',
  '目前沒有可取消的題目。': 'There is no question to cancel.',
  '無效操作。': 'That action is not valid.',
  '只有學生可以操作。': 'Only pupils can do this.',
  '搶答系統暫時未能連線，請重試。': 'The buzz service cannot connect right now. Please try again.',
}));

// Messages the server builds at runtime, matched against the finished string.
const PATTERNS = [
  [/^第 (\d+) 題未完成，請先修改。$/, 'Question $1 is unfinished. Please complete it first.'],
  [/^金幣必須是 0 至 (\d+) 的整數。$/, 'Coins must be a whole number from 0 to $1.'],
  [/^已更新 (\d+) 項狀態$/, 'Updated $1 status entries'],
  [/^請填寫第 (\d+) 份功課名稱$/, 'Give homework #$1 a name'],
  [/^成功新增 (\d+) 名學生，更新 (\d+) 名學生$/, 'Added $1 students and updated $2'],
  [/^所有學生已升級；現時學年為 (.+)$/, 'All students moved up — the current academic year is $1'],
  [/^找不到第 (\d+) 題$/, 'Question $1 was not found'],
  [/^請先完成今天的隨機練習（(\d+)\/(\d+)）。$/, 'Finish today’s random practice first ($1/$2).'],
  [/^未知的標籤: (.+)$/, 'Unknown tag: $1'],
  [/^(P[1-6]) · A組$/, '$1 · Group A'],
  [/^(P[1-6]) · B組$/, '$1 · Group B'],
  [/^(P[1-6])（全級）$/, '$1 (whole year)'],
  [/^仍有 (\d+) 位學生未選擇戰場。$/, '$1 students have not chosen a battlefield yet.'],
  [/^「(.+)」未設定正確答案。$/, '“$1” has no correct answer set.'],
  [/^「(.+)」需要 2-4 個選項。$/, '“$1” needs 2–4 choices.'],
  [/^題庫「(.+)」少於 (\d+) 題$/, 'Question bank “$1” has fewer than $2 questions'],
  [/^第 (\d+) 個工作表沒有有效科目資料$/, 'Sheet $1 has no usable subject data'],
  [/^第 (\d+) 個工作表沒有有效學生資料$/, 'Sheet $1 has no usable student data'],
  [/^第 (\d+) 個工作表缺少 (.+)$/, 'Sheet $1 is missing $2'],
  [/^第 (\d+) 個工作表資料格式不正確$/, 'Sheet $1 is not in the expected format'],
  [/^第 (\d+) 個工作表與同一檔案內另一工作表的學年、年級、班別及考績期重複$/,
   'Sheet $1 repeats the year, form, class and assessment period of another sheet in the same file'],
  [/^(.+) \(只寫商\)$/, '$1 (quotient only)'],
  [/^(.+)（最簡分數）$/, '$1 (simplest form)'],
  [/^(.+) 無效$/, 'Invalid $1'],
];

function translate(text) {
  if (typeof text !== 'string' || !text) return text;
  const exact = EXACT.get(text);
  if (exact) return exact;
  for (const [pattern, replacement] of PATTERNS) {
    if (pattern.test(text)) return text.replace(pattern, replacement);
  }
  return text;
}

// Only fields that carry prose are rewritten, and only when the whole string
// matches an entry above. A teacher's own bank title or a student's name never
// matches, so it travels through untouched; the built-in banks do match, which
// is how their names follow the reader's language.
const TEXT_FIELDS = new Set([
  'message', 'reason', 'error', 'hint', 'detail',
  'title', 'setTitle', 'name', 'tagName', 'label', 'questionText',
  'category', 'advice', 'suggestion',
  'accentLabel', 'en-gb', 'en-us',
]);

function translateBody(value, depth = 0) {
  if (depth > 6 || value == null) return value;
  if (Array.isArray(value)) return value.map(item => translateBody(item, depth + 1));
  if (typeof value !== 'object') return value;
  const out = Array.isArray(value) ? [] : {};
  for (const [key, item] of Object.entries(value)) {
    if (TEXT_FIELDS.has(key) && typeof item === 'string') out[key] = translate(item);
    else out[key] = translateBody(item, depth + 1);
  }
  return out;
}

function resolveLang(req) {
  if (req?.session?.language) return req.session.language;
  const raw = req?.headers?.cookie;
  if (raw) {
    const match = /(?:^|;\s*)buiLang=([^;]+)/.exec(raw);
    if (match) return decodeURIComponent(match[1]);
  }
  return 'zh-HK';
}

function middleware(req, res, next) {
  if (resolveLang(req) !== 'en-US') return next();
  const original = res.json.bind(res);
  // Assessment data: a subject's name is also the key its marks are stored
  // under, and the report page has its own English names. Only messages change.
  const report = /^\/api\/report(\/|$)/.test(req.path || '');
  res.json = body => original(report && body && typeof body === 'object' && !Array.isArray(body)
    ? { ...body, ...(typeof body.message === 'string' && { message: translate(body.message) }) }
    : translateBody(body));
  next();
}

const api = { translate, translateBody, resolveLang, middleware };

// Socket.IO acknowledgements never pass through res.json, so the pages that
// talk over a socket load this same file in the browser and translate the
// message where they display it.
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BuiServerI18n = api;
