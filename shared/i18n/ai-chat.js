// AI 聊天助手 — the teachers' AI chat page.
(function () {
  'use strict';
  var rows = {
    title: ['AI 聊天助手', 'AI Assistant'], pageTitle: ['AI 聊天助手｜杯澳公立學校', 'AI Assistant | Bui O Public School'], back: ['返回平台', 'Back to platform'], booting: ['正在載入…', 'Loading…'],
    newChat: ['新對話', 'New chat'], chats: ['對話紀錄', 'Chats'], noChats: ['還沒有對話。', 'No chats yet.'], keepNote: ['只有你看得到。會保留最近 {n} 個對話。', 'Only you can see these. The latest {n} are kept.'], close: ['關閉', 'Close'],
    today: ['今天', 'Today'], week: ['最近七天', 'Last 7 days'], older: ['較早', 'Earlier'],
    remove: ['刪除對話', 'Delete chat'], removeAsk: ['刪除「{title}」？刪除後不能還原。', 'Delete “{title}”? This cannot be undone.'],
    hello: ['想我幫忙做甚麼？', 'What can I help with?'], helloNote: ['直接輸入問題，或揀一個開始，再改〔 〕內的字。', 'Type a question, or pick a starting point and change the parts in 〔 〕.'],
    lookupsTitle: ['查學生資料', 'Look up pupils\' records'], startsTitle: ['備課和寫文件', 'Prepare and write'],
    ask: ['輸入問題或要求…', 'Ask or describe what you need…'], askLabel: ['你的問題', 'Your message'], send: ['發送', 'Send'], stop: ['停止', 'Stop'],
    note: ['AI 可能出錯，使用前請核對。學生姓名會先換成代號才交給 AI。', 'AI can be wrong, so check before use. Pupils\' names are swapped for codes before the AI sees them.'],
    looked: ['已查閱', 'Looked up'], reading: ['正在整理資料…', 'Reading the records…'], coded: ['姓名沒有傳送給 AI', 'Names were not sent to the AI'],
    'tool.find_pupils': ['學生名單', 'Pupil list'], 'tool.exam_results': ['考績成績', 'Exam results'], 'tool.math_practice': ['數學練習', 'Maths practice'], 'tool.math_mistakes': ['數學錯題', 'Maths mistakes'], 'tool.multiplication_tables': ['乘數表', 'Times tables'],
    'tool.missing_homework': ['欠交功課', 'Missing homework'], 'tool.online_homework': ['網上功課', 'Online homework'], 'tool.science_lab': ['科學實驗室', 'Science lab'], 'tool.word_practice': ['字詞練習', 'Word practice'],
    you: ['你', 'You'], ai: ['AI 助手', 'AI Assistant'], thinking: ['正在想…', 'Thinking…'], writing: ['仍在寫，請稍等…', 'Still writing…'],
    copy: ['複製', 'Copy'], copied: ['已複製，可貼到 Word', 'Copied. You can paste it into Word'], copyFailed: ['未能複製，請自行選取文字。', 'Could not copy. Please select the text yourself.'],
    again: ['重新回答', 'Try another answer'], more: ['繼續寫', 'Keep writing'], moreText: ['請接着上文繼續寫，不要重複已寫的部分。', 'Please continue from where you stopped, without repeating anything.'], retry: ['再試一次', 'Try again'],
    'cut.length': ['內容較長，還未寫完。', 'This is long and not finished yet.'], 'cut.stopped': ['已停止。', 'Stopped.'], 'cut.lost': ['連線中斷，內容未寫完。', 'The connection was lost before it finished.'], noAnswer: ['這個問題還未有回答。', 'This question has no answer yet.'],
    fillFirst: ['請先填上標示的部分。', 'Fill in the marked part first.'], tooLong: ['內容太長，最多 8,000 字。', 'That is too long. The limit is 8,000 characters.'],
    notReady: ['AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 'AI is not set up. An administrator needs to add the Cloudflare account ID and Workers AI key.'],
    offline: ['連不上學校網站，請檢查網絡後再試。', 'Cannot reach the school site. Check your connection and try again.'], signIn: ['請重新登入。', 'Please sign in again.'],
    'error.FAILED': ['未能完成，請再試。', 'That did not work. Please try again.'], 'error.AI_QUOTA': ['今日的免費 AI 用量已用完，早上八時會重設。', 'Today\'s free AI allowance is used up. It resets at 8 a.m.'], 'error.AI_BUSY': ['AI 現在太忙，請稍後再試。', 'The AI is busy. Please try again shortly.'],
    'error.AI_TIMEOUT': ['AI 太久沒有回應，請再試。', 'The AI took too long to answer. Please try again.'], 'error.AI_UNREACHABLE': ['暫時連不上 AI，請稍後再試。', 'The AI cannot be reached right now. Please try later.'], 'error.AI_MODEL': ['AI 模型已停用或不可用，請管理員更換模型。', 'The AI model is no longer available. An administrator needs to change it.'],
    'error.AI_KEY': ['Cloudflare 拒絕了 AI 金鑰，請管理員檢查設定。', 'Cloudflare refused the AI key. An administrator needs to check it.'], 'error.AI_REJECTED': ['AI 未能處理這個要求，請修改內容後再試。', 'The AI could not handle that request. Change it and try again.'], 'error.AI_UNCHECKED': ['AI 沒有查閱資料就想回答，為免數字出錯，已取消。請寫明學生姓名或班別，再試一次。', 'The AI tried to answer without looking anything up, so the answer was cancelled. Name the pupil or class and try again.'], 'error.AI_FORMAT': ['AI 沒有給出回答，請再試。', 'The AI gave no answer. Please try again.'],

    // Starting points. The parts in 〔 〕 are there to be changed.
    'pupil.name': ['一位學生的成績', 'One pupil\'s results'], 'pupil.about': ['考績、練習和跟進建議', 'Exams, practice and next steps'], 'pupil.text': ['〔學生姓名〕的〔數學〕成績怎樣？列出考績和練習的表現、最弱的課題，並建議怎樣跟進。', 'How is 〔pupil\'s name〕 doing in 〔Maths〕? List exam and practice results and the weakest topics, and suggest next steps.'],
    'weak.name': ['全班數學弱項', 'A class\'s weak topics'], 'weak.about': ['哪些課題要重教，誰需要幫忙', 'What to reteach, and who needs help'], 'weak.text': ['P〔3〕全班的數學練習哪些課題最弱？哪幾位學生最需要幫忙？', 'Which maths topics is P〔3〕 weakest at, and which pupils need the most help?'],
    'missing.name': ['欠交功課', 'Missing homework'], 'missing.about': ['誰仍未補交', 'Who still owes work'], 'missing.text': ['P〔3〕由〔本月一日〕到今天的欠交功課情況怎樣？列出仍未補交的學生、科目和次數。', 'What homework is P〔3〕 missing from 〔the 1st of this month〕 to today? List the pupils, subjects and how many are still missing.'],
    'exam.name': ['考績分析', 'Exam analysis'], 'exam.about': ['全級平均、名次和變化', 'Averages, places and changes'], 'exam.text': ['分析 P〔5〕最近一次〔數學〕考績：平均分、最高和最低分、哪些學生需要跟進，並和以往比較。', 'Analyse P〔5〕’s latest 〔Maths〕 exam: the average, highest and lowest marks, who needs follow-up, and how it compares with before.'],
    'plan.name': ['教案', 'Lesson plan'], 'plan.about': ['目標、流程和物資', 'Aims, steps and materials'], 'plan.text': ['為小〔三〕〔中文〕科設計一節 35 分鐘的教案，課題是〔標點符號〕。請列出學習目標、教學流程和時間、所需物資。', 'Design a 35-minute lesson for Primary 〔3〕 〔English〕 on 〔the past tense〕. List the aims, the steps with timings, and the materials needed.'],
    'sheet.name': ['工作紙', 'Worksheet'], 'sheet.about': ['題目連答案', 'Questions with answers'], 'sheet.text': ['為小〔四〕〔數學〕科擬一張工作紙，課題是〔分數加法〕，共〔10〕題，由淺入深，最後附答案。', 'Write a worksheet for Primary 〔4〕 〔Maths〕 on 〔adding fractions〕, with 〔10〕 questions from easy to hard and the answers at the end.'],
    'game.name': ['課堂活動', 'Class activities'], 'game.about': ['短時間的活動點子', 'Ideas for short activities'], 'game.text': ['為小〔二〕學生設計 3 個學習〔乘法〕的課堂活動，每個不超過 10 分鐘，寫明玩法和物資。', 'Suggest 3 activities for Primary 〔2〕 pupils learning 〔multiplication〕, each under 10 minutes, with how to play and what is needed.'],
    'explain.name': ['解釋概念', 'Explain an idea'], 'explain.about': ['用學生明白的說法', 'In words pupils understand'], 'explain.text': ['用小〔四〕學生明白的說法解釋〔為甚麼會有四季〕，加一個生活例子，再問 3 條問題檢查學生是否明白。', 'Explain 〔why we have four seasons〕 in words a Primary 〔4〕 pupil understands. Add an everyday example and 3 questions to check understanding.'],
    'level.name': ['調節深淺', 'Change the level'], 'level.about': ['同一篇文字，三個程度', 'One text, three levels'], 'level.text': ['把以下文字改寫成三個程度：較淺、一般、較深，給小〔三〕學生閱讀。\n\n〔在這裏貼上文字〕', 'Rewrite the text below at three levels, easier, standard and harder, for Primary 〔3〕 pupils.\n\n〔Paste the text here〕'],
    'letter.name': ['家長通告', 'Letter to parents'], 'letter.about': ['中英對照', 'Chinese and English'], 'letter.text': ['寫一封給家長的通告，內容是〔學校旅行〕，日期是〔三月二十日〕，要提醒家長〔帶備雨具和食水〕。語氣親切有禮，中英對照。', 'Write a letter to parents about 〔the school picnic〕 on 〔20 March〕, reminding them to 〔bring an umbrella and water〕. Keep it warm and polite, in English and Traditional Chinese.'],
    'comment.name': ['評語', 'Comments'], 'comment.about': ['讚賞和改善建議', 'Praise and next steps'], 'comment.text': ['寫 6 句給小〔五〕學生〔作文〕的評語，包括讚賞和具體的改善建議，每句不超過 30 字。', 'Write 6 comments on Primary 〔5〕 pupils\' 〔writing〕, with praise and clear next steps, each under 25 words.'],
    'polish.name': ['修飾文字', 'Improve a text'], 'polish.about': ['改正錯處，保留原意', 'Fix mistakes, keep the meaning'], 'polish.text': ['改正以下文字的錯處，令它更通順，保留原意，再列出主要修改。\n\n〔在這裏貼上文字〕', 'Correct the text below and make it read well without changing the meaning. Then list the main changes.\n\n〔Paste the text here〕']
  };
  var entries = {};
  for (var key in rows) entries['ac.' + key] = { 'zh-HK': rows[key][0], 'en-US': rows[key][1] };
  window.BuiI18n.register(entries);
}());
