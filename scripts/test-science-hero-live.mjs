// The words on the front page of 奇趣科學島 must never lie on the penguin or the glassware,
// from the smallest phone to a wide screen. A phone zoomed out in Safari is as wide as a tablet.
//   node scripts/test-science-hero-live.mjs [--safari]
import assert from 'node:assert/strict';
import { start } from './lib-online-homework-live.mjs';

const { base, errors, open, shot, wide, finish, shots } = await start('science-hero');
let failure;
const bad = [];
try {
  // Both languages side by side, each with a sign-in of its own.
  await Promise.all(['zh-HK', 'en-US'].map(async language => {
    const { page, context } = await open('T1', { viewport: { width: 780, height: 1300 } });
    await context.clearCookies({ name: 'buiLang' });
    await context.addCookies([{ name: 'buiLang', value: language, url: base }]);
    for (const [width, height] of [[320, 640], [390, 844], [560, 900], [700, 1000], [701, 1000], [780, 1300], [834, 1100], [1024, 768], [1180, 820], [1360, 800], [1361, 800], [1440, 900], [1920, 1000]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${base}/science-lab`);
      await page.waitForSelector('.experiment-card');
      const at = await page.evaluate(() => {
        const hero = document.querySelector('.catalog-hero'), box = hero.getBoundingClientRect(), style = getComputedStyle(hero), before = getComputedStyle(hero, '::before');
        // Where the picture lies, and in it the penguin and the glassware (of 1600 by 700).
        let left, top, scale;
        if (before.content !== 'none' && before.backgroundImage !== 'none') { scale = parseFloat(before.width) / 1600; left = box.right - parseFloat(before.right) - 1600 * scale; top = box.bottom - parseFloat(before.bottom) - 700 * scale; }
        else if (/cover/.test(style.backgroundSize)) { scale = Math.max(box.width / 1600, box.height / 700); left = box.right - 1600 * scale; top = box.top + (box.height - 700 * scale) / 2; }
        else { scale = innerWidth * 0.62 / 700; left = box.right + 18 - 1600 * scale; top = box.bottom - 700 * scale; }
        const things = [[535, 235, 765, 535], [800, 30, 1470, 535]].map(([a, b, c, d]) => [left + a * scale, top + b * scale, left + c * scale, top + d * scale]);
        const words = [...hero.querySelectorAll('h1, p, button, .hero-proof span')].flatMap(node => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects(), ...(node.matches('.primary-button') ? [node.getBoundingClientRect()] : [])]; }).filter(item => item.width);
        return { hit: words.filter(w => things.some(([a, b, c, d]) => w.left < c && w.right > a && w.top < d && w.bottom > b)).length, out: words.filter(w => w.right > box.right || w.bottom > box.bottom).length, seen: things[0][0] >= box.left || innerWidth <= 700 };
      });
      if ([390, 780, 1024, 1360, 1440].includes(width)) await shot(page, `${language}-${width}`);
      console.log(language, width, JSON.stringify(at));
      if (at.hit || at.out || !at.seen || await wide(page) > 0) bad.push(`${language} ${width}`);
    }
  }));
  assert.deepEqual(bad, [], 'words lie on the picture, or run out of the page');
  assert.deepEqual(errors, []);
  console.log(`Science front page passed. Screenshots: ${shots}`);
} catch (error) { failure = error; }
await finish(failure);
if (failure) throw failure;
