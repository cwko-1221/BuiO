'use strict';

// Tells when the AI states a pupil's or a class's figures without having looked them up.
// Asking it not to is not enough: it was seen to answer 「欠交 0 次」 out of nothing.
const RECORDS = /成績|分數|幾分|名次|排名|平均|考績|考試|測驗|表現|進度|答對|答錯|錯題|錯在|弱|欠交|補交|交齊|未交|功課|練習|乘數表|實驗|比較|數學|英文|中文|\b(?:results?|marks?|scores?|rank|average|exams?|progress|doing|weak\w*|missing|homework|practi[cs]e|compare|maths?|english|chinese)\b/i;
const CLASS = /P\s?[1-6]|[一二三四五六]年級|小[一二三四五六]|[1-6]\s?[A-Z]?班|全校|全班|Primary [1-6]/i;
const MAKING = /寫|遊戲|教具|轉盤|設計|擬|出\s?[\d一二三四五六七八九十]*\s?[條道題]|出題|教案|工作紙|通告|改寫|翻譯|解釋|活動|\b(?:write|design|plan|create|draft|translate|explain|worksheet|activit|games?\b|interactive)/i;
const CHANGE = /刪除|刪去|刪掉|取消|更改|修改|改為|改成|加入|新增|登記|重設|\b(?:delete|remove|change|update|add|reset|cancel)\b/i;
const CODE = /X\d{3}/;
const CLAIM = /\d|[零一二兩三四五六七八九十]\s?(?:次|分|份|題|名)|沒有|未有|查不到|找不到|未能|交齊|\b(?:no|not|none|cannot|unable)\b/i;

/** What the last question is about, or '' when it asks for no records. Oldest first, with codes for names. */
function asksRecords(questions) {
  const last = questions.at(-1) || '';
  // 「佢欠交功課呢？」「P5嗰個」 lean on the question before.
  const asked = last.length <= 24 && !MAKING.test(last) ? questions.slice(-3).join('\n') : last;
  return RECORDS.test(asked) ? asked : '';
}
const named = asked => CODE.test(asked) || (CLASS.test(asked) && !MAKING.test(asked));
/** The teacher wants something on the platform changed, which the assistant cannot do. */
const wantsChange = questions => CHANGE.test(questions.at(-1) || '') && named(asksRecords(questions.slice(-1)));
/** The answer will need records: nothing is shown until they have been read. */
const needsRecords = questions => !wantsChange(questions) && named(asksRecords(questions));
/** This answer, given without reading any record, states or denies something only records can tell. */
function unsupported(questions, answer) {
  const asked = wantsChange(questions) ? '' : asksRecords(questions);
  return Boolean(asked) && (named(asked) || CODE.test(answer)) && CLAIM.test(answer.replace(/X\d{3}|P\s?[1-6]/g, ''));
}
module.exports = { needsRecords, wantsChange, unsupported };
