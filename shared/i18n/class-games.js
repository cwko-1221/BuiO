// 老師的遊戲 — games teachers made with the AI assistant and gave to pupils.
(function () {
  'use strict';
  var rows = {
    title: ['老師的遊戲', 'Teachers\' Games'], pageTitle: ['老師的遊戲｜杯澳公立學校', 'Teachers\' Games | Bui O Public School'], back: ['返回平台', 'Back to platform'], booting: ['正在載入…', 'Loading…'], retry: ['再試一次', 'Try again'],
    by: ['{name} 製作', 'Made by {name}'], nonePupil: ['老師還未有給你的遊戲。', 'Your teachers have not given you any games yet.'],
    leave: ['離開', 'Leave'], again: ['重新開始', 'Start again'], broken: ['這個遊戲出現問題。可以按「重新開始」，仍不行就告訴老師。', 'Something went wrong in this game. Try starting again. If that does not help, tell your teacher.'], brokenTeacher: ['這個遊戲出現錯誤。請回到 AI 聊天助手修正，再更新給學生。', 'This game ran into an error. Fix it in the AI Assistant, then update it for pupils.'],
    teacherNote: ['在 AI 聊天助手製作遊戲後，按「給學生玩」，就會在這裏出現。', 'Make a game in the AI Assistant and choose “Give to pupils”. It then appears here.'], noneTeacher: ['還沒有發佈遊戲。', 'You have not published any games yet.'], make: ['去製作遊戲', 'Make a game'],
    open: ['開放中', 'Open'], shut: ['已收回', 'Taken back'], 'for': ['{audience}（{n} 人）', '{audience} ({n})'], everybody: ['所有學生', 'All pupils'], everyClass: ['所有班級', 'All classes'],
    'try': ['試玩', 'Try it'], who: ['改對象', 'Change who'], whoTitle: ['誰可以玩「{title}」', 'Who may play “{title}”'], save: ['儲存', 'Save'], close: ['收回', 'Take back'], reopen: ['重新開放', 'Open again'], remove: ['刪除', 'Delete'], removeAsk: ['刪除「{title}」？學生不能再玩，也不能還原。', 'Delete “{title}”? Pupils can no longer play it, and this cannot be undone.'],
    offline: ['連不上學校網站，請檢查網絡後再試。', 'Cannot reach the school site. Check your connection and try again.'], 'error.FAILED': ['未能完成，請再試。', 'That did not work. Please try again.'], 'error.SIGN_IN': ['請重新登入。', 'Please sign in again.'],
    'error.NO_GAME': ['老師已收回這個遊戲。', 'This game has been taken back.'], 'error.MODULE_HIDDEN': ['「老師的遊戲」暫時停用。', 'Teachers\' Games is closed for now.'], 'error.ACCOUNT_CHANGED': ['登入帳戶已變更，請重新載入。', 'The signed-in account has changed. Please reload.'],
  };
  var entries = {};
  for (var key in rows) entries['cg.' + key] = { 'zh-HK': rows[key][0], 'en-US': rows[key][1] };
  window.BuiI18n.register(entries);
}());
