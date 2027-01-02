'use strict';

// /privacy and /support: public pages, needed by the App Store and useful to parents.
// Facts only the school knows are in school.json; an empty one is shown as a marked blank.
const fs = require('node:fs');
const path = require('node:path');

const BLANKS = {
  nameZh: '學校中文全名', nameEn: 'school name', email: '聯絡電郵 / contact e-mail', phone: '電話 / telephone',
  addressZh: '學校地址', addressEn: 'school address', privacyContactZh: '負責私隱事務的職位', privacyContactEn: 'post in charge of privacy',
  retentionZh: '學校保存期限，例如學生離校後多久刪除', retentionEn: 'how long the school keeps records, for example how long after a pupil leaves', effectiveDate: '生效日期 / effective date'
};
const escape = text => String(text).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

function render(name, english, school = JSON.parse(read('school.json'))) {
  const fill = (_, key) => {
    if (!(key in BLANKS)) throw new Error('Unknown field in ' + name + ': ' + key);
    if (key === 'effectiveDate' && school[key] === 'publication')
      return english ? 'The date this policy is published.' : '本政策公布當日。';
    if (key === 'email' && school[key]) return `<a href="mailto:${encodeURI(escape(school[key]))}">${escape(school[key])}</a>`;
    return school[key] ? escape(school[key]) : `<mark class="blank">【${english ? 'To fill in' : '待填'}：${BLANKS[key]}】</mark>`;
  };
  const body = read(`${name}.${english ? 'en' : 'zh'}.html`).replace(/\{\{(\w+)\}\}/g, fill);
  const title = { privacy: ['私隱政策', 'Privacy policy'], support: ['支援', 'Support'] }[name][english ? 1 : 0];
  const product = english ? 'BuiO Learning' : '杯澳學習平台';
  return `<!doctype html>
<html lang="${english ? 'en' : 'zh-HK'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title} · ${product}</title>
<link rel="stylesheet" href="/shared/theme.css">
<style>${read('pages.css')}</style>
</head>
<body>
<header class="bui-bar"><a class="bui-back" href="/">${english ? 'Home' : '返回首頁'}</a><h1 class="bui-title">${title}</h1><a class="language" href="/${name}?lang=${english ? 'zh' : 'en'}" lang="${english ? 'zh-HK' : 'en'}">${english ? '中文' : 'English'}</a></header>
<main>
${body}
</main>
</body>
</html>
`;
}

function language(req) {
  if (req.query?.lang === 'en') return true;
  if (req.query?.lang === 'zh') return false;
  const cookie = /(?:^|;\s*)buiLang=(\w+)/.exec(req.headers.cookie || '');
  if (cookie) return cookie[1] === 'en';
  return !/\bzh\b/i.test(req.headers['accept-language'] || 'zh');
}

const page = name => (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'" });
  res.type('html').send(render(name, language(req)));
};

module.exports = { page, render, BLANKS };
