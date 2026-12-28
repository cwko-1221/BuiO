import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { layoutDeck, W, H } from '../lib/layout.mjs';
import { readMarkdown, slidesHtml, documentHtml, writeSpreadsheet } from '../lib/files.mjs';
import { createSources, checkSums } from '../lib/check.mjs';
const ExcelJS = createRequire(import.meta.url)('exceljs');
const inside = pages => pages.every(page => page.boxes.every(box => box.x >= 0 && box.y >= 0 && box.x + box.w <= W + 0.01 && box.y + box.h <= H + 0.01));

test('long tables run on, and nothing leaves the slide', () => {
  const { pages, problems } = layoutDeck({ title: 'x', slides: [{ layout: 'table', title: '七位學生要先跟進', columns: ['學生', '中文', '英文'], rows: Array.from({ length: 34 }, (_, i) => [`學生${i}`, i, i]) }] });
  assert.ok(pages.length >= 3); assert.equal(pages.flatMap(page => page.boxes).filter(box => box.type === 'table').reduce((sum, box) => sum + box.rows.length, 0), 34);
  assert.deepEqual(problems, []); assert.ok(inside(pages));
});
test('what the AI must put right is named', () => {
  const { problems } = layoutDeck({ title: 'x', slides: [{ layout: 'points', title: '太長', points: Array(7).fill('這是一段非常長的文字'.repeat(12)) }, { layout: 'chart', title: '各科成績', labels: ['a', 'b'], series: [{ name: 's', values: [1] }] }, { layout: 'chart', title: '數學最弱，只有 62%', labels: ['a'], series: [{ name: 's', values: [1] }] }] });
  assert.match(problems[0], /第 1 張.*放不下/); assert.match(problems.join(), /第 2 張：標題/); assert.match(problems.join(), /1 個數值/); assert.doesNotMatch(problems.join(), /第 3 張/);
});
test('text from the AI cannot become page code', () => {
  const bad = '<img src=x onerror=alert(1)>', { pages } = layoutDeck({ title: bad, slides: [{ layout: 'chart', title: bad, labels: [bad], series: [{ name: bad, values: [1] }], points: [bad] }, { layout: 'table', title: bad, columns: [bad], rows: [[bad]] }] });
  assert.doesNotMatch(slidesHtml(pages) + documentHtml({ title: bad, blocks: readMarkdown(`# ${bad}\n${bad}\n- ${bad}\n\n| ${bad} |\n|---|\n| ${bad} |`) }), /<img/);
});
test('figures are matched to what was found', () => {
  const found = createSources(); found.add('[1,270,261] 平均 1,234.5');
  assert.deepEqual(found.missing('270 分，1234.5，P3，10 題'), []); assert.deepEqual(found.missing('93.7%'), [93.7]);
});
test('answers on a worksheet are worked out by the platform', () => {
  assert.deepEqual(checkSums('1. 32 - 7 = __________\n2. 45 − 18 = ____\n---\n1. 25\n2. 28'), { right: 1, wrong: ['第 2 題 45 − 18 = 28（應為 27）'] });
  assert.deepEqual(checkSums('3 + 4 × 2 = 11，17 ÷ 5 = 3...2，2026/12/27'), { right: 1, wrong: [] });
  assert.equal(checkSums('12 × 3 = 35').wrong.length, 1);
});
test('column names may come as the first row', () => {
  const { problems } = layoutDeck({ title: 'x', slides: [{ layout: 'table', title: '兩人要跟進', rows: [['學生', '分數'], ['甲', 3], ['乙', 4]] }, { layout: 'table', title: '兩人要跟進', rows: [['甲', 3], ['乙', 4]] }] });
  assert.equal(problems.length, 1); assert.match(problems[0], /第 2 張.*columns.*2 個欄名/);
});
test('formulas in a spreadsheet stay formulas', async () => {
  const book = new ExcelJS.Workbook(); await book.xlsx.load(await writeSpreadsheet({ sheets: [{ name: 'a/b', columns: ['甲', '和'], rows: [[2, '=SUM(A2:A2)']] }] }));
  assert.equal(book.worksheets[0].getCell('B2').formula, 'SUM(A2:A2)');
});
