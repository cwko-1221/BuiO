'use strict';

// Before a new presentation is made the teacher is asked what is still open: how long, which look,
// pictures or none, for whom, which activities. The platform asks, so it costs nothing and takes no
// time; what the request already says is not asked again. The answers are held to in agent/work.js.
const drawing = require('./drawing');

const LOOKS = { daisy: '雛菊粉彩', paper: '黃紙手寫', pixel: '像素太空', capsule: '彩色膠囊', grove: '深綠典雅', bold: '螢光大字', sticky: '便利貼', stripes: '彩虹斜紋', window: '懷舊電腦', block: '粗框彩塊', cobalt: '鈷藍方格', night: '星夜', poster: '藍橙海報', tablet: '大地色塊' };
const GAMES = { quiz: '選擇題', cards: '翻卡', match: '配對', sort: '分類', order: '排次序', fill: '填空', timer: '計時活動', wheel: '抽籤轉盤' };
const FOR = { P1: '小一學生', P2: '小二學生', P3: '小三學生', P4: '小四學生', P5: '小五學生', P6: '小六學生', staff: '老師', parents: '家長' };
const MOST_PAGES = 40;

const DECK = /ppt|powerpoint|簡報|投影片|課件|\bpresentations?\b|\bslides?\b|slide ?show/i;
const OTHER = /\bword\b|docx?\b|excel|xlsx?\b|試算表|工作紙|教案|通告|\bworksheets?\b/i;
const ABOUT = /怎樣|怎麼|如何|點樣|為甚麼|為什麼|\bhow (?:to|do|can|should)\b|\bwhy\b/i;
// 「直接做」 and 「你決定」 leave everything to the AI.
const FREE = /不用(?:再)?問|不要(?:再)?問|直接(?:做|製作|開始|生成|整)|(?:由|全部)?(?:你|AI)\s?(?:自己|自行)?(?:決定|選|揀)|隨便|\b(?:just make|no questions|don'?t ask|you (?:decide|choose|pick)|up to you)\b/i;
const PPT = /ppt|power ?point/i, WEB = /互動|網頁|網上播放|\bhtml\b|\binteractive\b|\bweb\b/i;
const SAID = {
  format: text => PPT.test(text) || WEB.test(text),
  pages: text => /(?:\d+|(?:[二兩三四五六七八九]?十[一二三四五六七八九]?|[二兩三四五六七八九]))\s*(?:張|頁)(?!\s*(?:圖|相|插|工作紙|卡))|\b\d+[\s-]*(?:pages?|slides?)\b/i.test(text),
  // 「水彩風格的插圖」 is how the pictures look, not the slides.
  style: text => new RegExp(`風格|色系|外觀|\\b(?:style|theme)\\b|${Object.values(LOOKS).join('|')}`, 'i').test(drawing.brushIn(text) ? text.replace(/[^。，；,;\n]*(?:插圖|插畫|圖片|配圖|圖像|畫風|illustrations?|pictures?|images?|drawings?)[^。，；,;\n]*/gi, '') : text),
  pictures: text => drawing.wants(text) || drawing.refuses(text),
  brush: text => Boolean(drawing.brushIn(text)) || (drawing.refuses(text) && !drawing.wants(text)),
  grade: text => /小[一二三四五六]|[一二三四五六]年級|\bP\.?\s?[1-6](?!\d)|\bPrimary\s?[1-6]\b|[初高]小|家長|老師|同事|教師|校董|科組|會議|\b(?:parents?|teachers?|staff|meeting)\b/i.test(text),
  games: text => /選擇題|小測|翻卡|配對|分類|排序|排次序|填空|計時|轉盤|抽籤|\b(?:quiz\w*|flip|match\w*|sort\w*|timer|wheel)\b/i.test(text),
};
const NAMES = ['format', 'pages', 'style', 'pictures', 'brush', 'grade', 'games'], ONLY_WEB = ['style', 'pictures', 'brush', 'games'], ENOUGH = ['format', 'pages', 'style', 'pictures', 'brush'];
const formatIn = text => (PPT.test(text) ? 'ppt' : WEB.test(text) ? 'web' : '');

/** A request for a new presentation in so many words; anything less clear is left to the AI, and asked about when it begins to make one. */
const isDeck = text => DECK.test(text) && !OTHER.test(text) && !ABOUT.test(text);
/** What to ask, { format (when known), questions }, or null when nothing important is open. */
function open(text, { format = formatIn(text) } = {}) {
  if (FREE.test(text)) return null;
  const questions = NAMES.filter(name => (name === 'format' ? !format : !SAID[name](text)) && !(format === 'ppt' && ONLY_WEB.includes(name)));
  return questions.some(name => ENOUGH.includes(name)) ? { format, questions } : null;
}
const intro = text => (/\p{Script=Han}/u.test(text) ? '製作前，想先了解以下幾點。選好後按「開始製作」，也可以直接打字回答。' : 'A few questions before I start. Choose below and press Start, or just type your answer.');

/** The teacher's choices as the page sends them, with anything else left out; null when there are none. */
function clean(wish) {
  if (!wish || typeof wish !== 'object') return null;
  const pages = Math.round(Number(wish.pages)), out = {
    ...(['web', 'ppt'].includes(wish.format) ? { format: wish.format } : {}),
    ...(pages >= 3 && pages <= MOST_PAGES ? { pages } : {}),
    ...(Object.hasOwn(LOOKS, String(wish.style)) ? { style: wish.style } : {}),
    ...(['none', 'some', 'all'].includes(wish.pictures) ? { pictures: wish.pictures } : {}),
    ...(drawing.brushOf(wish.brush) ? { brush: wish.brush } : {}),
    ...(Object.hasOwn(FOR, String(wish.grade)) ? { grade: wish.grade } : {}),
  }, games = Array.isArray(wish.games) ? Object.keys(GAMES).filter(name => wish.games.includes(name)) : [];
  if (games.length) out.games = games;
  return out;
}
/** The choices as the AI is told of them. */
function words({ format, pages, style, pictures, brush, grade, games }) {
  const said = [
    format && (format === 'web' ? '做互動網頁簡報（make_web_slides）' : '做 PowerPoint（make_slides）'),
    pages && `共約 ${pages} 張${pages > 14 ? '。內容較多，先做前 10 張，其餘每次用 insert 加入最多 8 張，直到足夠' : ''}`,
    style && `style 用 ${style}（${LOOKS[style]}）`,
    pictures && { none: '不要配圖', some: '重點幾頁要配圖，在封面和最需要看圖的投影片填 draw', all: '每一頁都要配圖：cover、section、points、picture、quiz、fill 都填 draw；其他版面放不下圖，互動和圖表照常使用' }[pictures],
    brush && pictures !== 'none' && `插圖的畫風是「${drawing.BRUSHES[brush].name}」，由平台處理，draw 只寫畫面`,
    grade && `給${FOR[grade]}看，內容和用字要配合`,
    games && `互動要有：${games.map(name => `${GAMES[name]}（${name}）`).join('、')}，每種至少一張`,
  ].filter(Boolean);
  return `\n\n（系統提示：老師已回答製作要求，必須照做，不要再問；沒有提到的由你決定。${said.length ? `${said.join('；')}。` : ''}）`;
}

/** Words typed in reply to the questions, rather than something else altogether. */
const replies = text => text.length <= 200 && !/算了|不做|取消|唔使|\b(?:never ?mind|cancel)\b/i.test(text) && (FREE.test(text) || drawing.brushIn(text, true) || NAMES.some(name => SAID[name](text)) || /^\s*(?:好|可以|開始|ok|yes|start)/i.test(text));
/**
 * The conversation with a request, its questions and the answers read as one request, so that files and
 * pictures that came with it still count. What is kept of the conversation does not change.
 */
function merged(chat) {
  const last = chat.messages.at(-1), asked = chat.messages.at(-2), first = chat.messages.at(-3);
  if (last?.role !== 'user' || !asked?.ask || first?.role !== 'user' || !(last.wish || replies(last.text))) return chat;
  // 「水彩」 alone answers how the pictures should look, and so that there should be some.
  const brush = !last.wish && !drawing.refuses(last.text) && drawing.brushIn(last.text, true), wish = last.wish || (brush ? { brush, pictures: /每一?[張頁]|\bevery\b/i.test(last.text) ? 'all' : 'some' } : null);
  const both = name => { const all = [...(first[name] || []), ...(last[name] || [])]; return all.length ? { [name]: all } : {}; };
  return { ...chat, messages: [...chat.messages.slice(0, -3), { ...first, ...last, ...(wish ? { wish } : {}), text: `${first.text}\n\n${last.text}`, ...both('pictures'), ...both('papers'), answered: true }] };
}

module.exports = { isDeck, open, intro, clean, words, merged, LOOKS, GAMES };
