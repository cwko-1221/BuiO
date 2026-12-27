// Prepares the open Chinese typefaces of the web presentations, once, when one is added or changed:
//   node ai-chat-app/agent/deck/fonts.mjs <folder with the full .ttf files> <node_modules with subset-font>
// Each keeps the characters schools use (Big5 level 1, Cantonese, signs) and is stored compressed. A
// presentation then carries only the characters it shows. All are under the SIL Open Font License.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const [from, modules] = process.argv.slice(2).map(item => path.resolve(item)), here = path.join(import.meta.dirname, 'fonts');
const subset = createRequire(path.join(modules, 'x.js'))('subset-font');
const bytes = [];
for (let a = 0xa4; a <= 0xc6; a++) for (let b = 0x40; b <= 0xfe; b++) if ((b <= 0x7e || b >= 0xa1) && (a << 8 | b) <= 0xc67e) bytes.push(a, b);
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => String.fromCodePoint(first + i)).join('');
const text = new TextDecoder('big5').decode(Uint8Array.from(bytes)).replace(/\ufffd/g, '') + range(0x20, 0x7e) + range(0xa1, 0xff) + range(0x100, 0x17f) + range(0x2010, 0x2027) + range(0x2030, 0x2044) + range(0x2460, 0x2473) + range(0x3001, 0x3017) + range(0x3105, 0x3129) + range(0xff01, 0xff5e)
  + '嘅咗喺啲嘢冇佢哋嚟咁噉咩唔嗰嗮晒揾搵攞嘞喎啱掂瞓冚揸乜嘥孭攰諗睇畀俾嬲氹拎冧嗌嚿嘈噃咯囉啩嘛嗱瞅餸靚靓叻曱甴鎅𠝹𨋢癐𢫏㩒埞氈枱裏綫啓衞麵台粧峯羣牀鷄説悦脱税鋭閲温藴着祕鈎箒豔滙嚐鰂蠔粿綉匯瀆擤鯇鱷蜥蜴蝌蚪蟑螂蜻蜓蜈蚣螳蚱蜢鼴鼬狸獺鵝鸚鵡鵪鶉鴿鷹鷺蘿蔔薯菠蘿檸檬榴槤荔枝蔗糭餃餛飩餅鍋鏟扳鉗鑷秤砝碼滾筒轆軌跡瞳虹膜腎臟腺胰膀胱脊椎韌帶囊氧氮碳矽鋁鋅汞鹼酸溶液濾酵霉菌藻苔蘚蕨孢萼蕊柱雌雄'
  + '←↑→↓↔⇒√∞≈≠≤≥△▲□■○●◎☆★♪♥♡✓✔✗✕°′″÷×±·…‧、。，；：？！「」『』（）《》〈〉〔〕【】—～￥€£¥²³½¼¾⅓⅔％＋－＝';
for (const [name, file, options = {}] of [['round', 'huninn.ttf'], ['hand', 'iansui.ttf'], ['pixel', 'cubic.ttf'], ['serif', 'serif.ttf', { wght: 600 }], ['sans', 'sans.ttf', { wght: 500 }], ['black', 'sans.ttf', { wght: 900 }]]) {
  const made = await subset(fs.readFileSync(path.join(from, file)), text, { targetFormat: 'sfnt', noHinting: true, keepFeatures: ['kern', 'locl', 'mark'], ...(Object.keys(options).length ? { variationAxes: options } : {}) });
  fs.writeFileSync(path.join(here, `${name}.ttf.br`), zlib.brotliCompressSync(made, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }));
  console.log(name, made.length, fs.statSync(path.join(here, `${name}.ttf.br`)).size);
}
