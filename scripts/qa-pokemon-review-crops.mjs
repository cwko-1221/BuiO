import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = process.env.POKEMON_REVIEW_BASE || 'http://127.0.0.1:3189';
const hubPath = '/pokemon-acceptance/';
const output = path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/browser-qa');
await fs.mkdir(output, { recursive: true });

const hubResponse = await fetch(`${base}${hubPath}`);
if (!hubResponse.ok) throw new Error(`Hub returned HTTP ${hubResponse.status}`);
const hubHtml = await hubResponse.text();
const requestedSlugs = (process.env.POKEMON_REVIEW_SLUGS || '').split(',').map(x => x.trim()).filter(Boolean);
const slugs = requestedSlugs.length ? [...new Set(requestedSlugs)] : [...new Set([...hubHtml.matchAll(/pokemon-video\/([^"?#/]+)\//g)].map(m => m[1]))];
if (!slugs.length) throw new Error('No review pages found in the acceptance hub');

const browser = await chromium.launch({ headless: true });
const records = [];
try {
  for (const slug of slugs) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(`${base}/pokemon-video/${slug}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= 2 && [...document.querySelectorAll('.views canvas')].length === 4 &&
        [...document.querySelectorAll('.views canvas')].every(c => {
          const ctx = c.getContext('2d');
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          let opaque = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 0) opaque++;
          return opaque > 1000;
        });
    }, { timeout: 15000 }).catch(() => {});

    const record = await page.evaluate(() => {
      const canvases = [...document.querySelectorAll('.views canvas')];
      const labels = [...document.querySelectorAll('.views .caption')].map(x => x.textContent.trim());
      const alpha = canvases.map(c => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let transparent = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] === 0) transparent++;
        return +(transparent / (d.length / 4)).toFixed(3);
      });
      const alphaCorners = canvases.map(c => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
        return [[0,0],[w-1,0],[0,h-1],[w-1,h-1],[Math.floor(w/2),2]].map(([x,y]) => d[(y*w+x)*4+3]);
      });
      return {
        title: document.title,
        ready: document.querySelector('video')?.readyState ?? 0,
        crops: canvases.length,
        labels,
        alpha,
        alphaCorners,
        detachedFragmentsRemoved: window.pokemonDetachedFragmentsRemoved ?? 0,
        calibration: window.pokemonVideoCropCalibration ? {
          sampled: window.pokemonVideoCropCalibration.sample?.count,
          expected: window.pokemonVideoCropCalibration.source?.expectedFrames,
          allFrames: window.pokemonVideoCropCalibration.sample?.allFrames,
          valid: window.pokemonVideoCropCalibration.valid,
          reasons: window.pokemonVideoCropCalibration.reasons
        } : null,
        approved: window.reviewMetadata?.userApproved ?? false
      };
    });
    const status = response?.status() ?? 0;
    if (record.crops === 4) {
      await page.locator('.views').screenshot({ path: path.join(output, `${slug}-current.png`) });
    }
    const backingAudit = await page.evaluate(async () => {
      const selector = document.querySelector('#preview-bg');
      const cards = [...document.querySelectorAll('.view')];
      const canvases = [...document.querySelectorAll('.views canvas')];
      if (!selector || cards.length !== 4 || canvases.length !== 4) return { available: false };
      const pixelDigest = () => canvases.map(canvas => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 2166136261, transparent = 0;
        for (let i = 0; i < data.length; i++) {
          if (i % 4 === 3 && data[i] === 0) transparent++;
          hash = Math.imul(hash ^ data[i], 16777619);
        }
        return { hash: hash >>> 0, transparent };
      });
      const expectedColors = {
        '#f7f4ec': 'rgb(247, 244, 236)',
        '#101b22': 'rgb(16, 27, 34)',
        '#684078': 'rgb(104, 64, 120)'
      };
      const backgrounds = [];
      const initial = selector.value;
      const beforePixels = pixelDigest();
      const mapResponse = await fetch(new URL('../review-ground-backdrop.webp', location.href));
      for (const value of ['game-map', '#f7f4ec', '#101b22', '#684078']) {
        selector.value = value;
        selector.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(requestAnimationFrame);
        const style = getComputedStyle(cards[0]), computed = style.backgroundColor, image = style.backgroundImage;
        const matchesRequested = value === 'game-map'
          ? mapResponse.ok && image.includes('review-ground-backdrop.webp')
          : computed === expectedColors[value] && image === 'none';
        backgrounds.push({
          requested: value,
          computed,
          image,
          allCardsMatch: cards.every(card => {
            const other = getComputedStyle(card);
            return other.backgroundColor === computed && other.backgroundImage === image;
          }),
          matchesRequested,
          rgbaUnchanged: JSON.stringify(pixelDigest()) === JSON.stringify(beforePixels)
        });
      }
      selector.value = initial;
      selector.dispatchEvent(new Event('change', { bubbles: true }));
      return { available: true, initial, mapAssetStatus: mapResponse.status, backgrounds, pixelDigest: beforePixels };
    });
    const frameAudit = await page.evaluate(async () => {
      const video = document.querySelector('video'), canvases = [...document.querySelectorAll('.views canvas')];
      const fps = window.pokemonVideoCropCalibration?.source?.fps || 24;
      const expected = window.pokemonVideoCropCalibration?.sample?.count || 0;
      let checked = 0, badAlphaCorners = 0, blankViews = 0, fragmentsRemoved = 0, seekFailures = 0, pocketChecked = 0, pocketFailures = 0, grayGapProbes = 0, grayGapFailures = 0;
      const seen = new Set();
      const grayGapFailureDetails=[];
      const inspect = () => {
        const frame = Math.min(expected - 1, window.pokemonRenderedFrame);
        if (Number.isInteger(frame) && frame >= 0 && frame < expected && !seen.has(frame)) {
          seen.add(frame);
          if (window.reviewMetadata?.species === 'gyarados-attempt-1') {
            const probe=window.pokemonMatteProbe;
            if(!probe||probe.frame!==frame||probe.points.length!==2)grayGapFailures++;
            else for(const point of probe.points)if(point.sourceIsGray){grayGapProbes++;if(point.alpha>8){grayGapFailures++;grayGapFailureDetails.push({frame,...point});}}
          }
          if (window.reviewMetadata?.species === 'arcanine-attempt-1') {
            const pocket = window.pokemonPocketAudit;
            pocketChecked++;
            if (!pocket || pocket.frame !== frame || !['semantic','interior','exterior'].includes(pocket.status) || pocket.seedAlpha !== 0) pocketFailures++;
          }
          for (const canvas of canvases) {
            const ctx = canvas.getContext('2d'), data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            const w = canvas.width, h = canvas.height;
            for (const [x, y] of [[0,0],[w-1,0],[0,h-1],[w-1,h-1],[Math.floor(w/2),2]])
              if (data[(y*w+x)*4+3] !== 0) badAlphaCorners++;
            let visible = 0;
            for (let i = 3; i < data.length; i += 16) if (data[i] > 0) visible++;
            if (visible < 250) blankViews++;
          }
        }
      };
      video.currentTime = 0;
      await new Promise(requestAnimationFrame);
      inspect();
      try {
        video.playbackRate = 1;
        await video.play();
        const deadline = performance.now() + Math.max(8000, video.duration * 1500);
        await new Promise(resolve => {
          const tick = () => {
            inspect();
            if (video.ended || performance.now() >= deadline) resolve();
            else requestAnimationFrame(tick);
          };
          tick();
        });
      } catch { seekFailures++; }
      video.pause();
      for (let frame = 0; frame < expected; frame++) if (!seen.has(frame)) {
        const target = Math.min((frame + 0.5) / fps, Math.max(0, video.duration - 0.001));
        try {
          await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('seek timeout')), 2000);
            const done = () => { clearTimeout(timeout); resolve(); };
            video.addEventListener('seeked', done, { once: true });
            video.currentTime = target;
          });
        } catch { seekFailures++; continue; }
        const expectedFrame = Math.min(expected - 1, Math.floor(video.currentTime * fps));
        for (let wait = 0; wait < 30 && window.pokemonRenderedFrame !== expectedFrame; wait++)
          await new Promise(requestAnimationFrame);
        if (window.pokemonRenderedFrame !== frame) { seekFailures++; continue; }
        inspect();
      }
      checked = seen.size;
      fragmentsRemoved = window.pokemonDetachedFragmentsRemoved || 0;
      return { checked, expected, badAlphaCorners, blankViews, fragmentsRemoved, seekFailures, pocketChecked, pocketFailures, grayGapProbes, grayGapFailures, grayGapFailureDetails, allFramesSeen: checked === expected };
    });
    records.push({ slug, status, ...record, backingAudit, frameAudit, errors });
    const validBackings = backingAudit.backgrounds?.filter(bg => bg.allCardsMatch && bg.matchesRequested && bg.rgbaUnchanged).length ?? 0;
    console.log(`${slug}: HTTP ${status}; ${record.crops} views; frames ${frameAudit.checked}/${frameAudit.expected}; backings ${validBackings}/4; removed ${frameAudit.fragmentsRemoved} fragments; errors ${errors.length}`);
    await page.close();
  }
} finally {
  await browser.close();
}

const tiles = [];
for (const item of records) {
  const file = path.join(output, `${item.slug}-current.png`);
  try {
    const tile = await sharp(file).resize({ width: 900, height: 370, fit: 'contain', background: '#101b22' }).png().toBuffer();
    tiles.push({ input: tile, left: (tiles.length % 3) * 920, top: Math.floor(tiles.length / 3) * 400, slug: item.slug });
  } catch {}
}
const columns = 3, tileW = 920, tileH = 400, rows = Math.ceil(tiles.length / columns);
const composites = [];
for (let i = 0; i < tiles.length; i++) {
  const label = Buffer.from(`<svg width="900" height="22"><rect width="100%" height="100%" fill="#101b22"/><text x="8" y="16" fill="#fff" font-size="14" font-family="Arial">${tiles[i].slug}</text></svg>`);
  composites.push({ input: label, left: tiles[i].left, top: tiles[i].top });
  composites.push({ input: tiles[i].input, left: tiles[i].left, top: tiles[i].top + 22 });
}
await sharp({ create: { width: columns * tileW, height: rows * tileH, channels: 4, background: '#101b22' } })
  .composite(composites).png().toFile(path.join(output, 'crop-review-contact-current.png'));
const result = {
  hubStatus: hubResponse.status,
  reviewPages: records.length,
  withFourDirections: records.filter(x => x.crops === 4).length,
  records
};
await fs.writeFile(path.join(output, 'crop-review-current.json'), JSON.stringify(result, null, 2));
const failures = records.filter(x => x.status !== 200 || x.crops !== 4 || !x.calibration?.allFrames || !x.calibration?.valid || x.errors.length || x.alphaCorners?.some(corners => corners.some(a => a !== 0)) || !x.backingAudit?.available || x.backingAudit?.backgrounds?.some(bg => !bg.allCardsMatch || !bg.matchesRequested || !bg.rgbaUnchanged) || !x.frameAudit.allFramesSeen || x.frameAudit.badAlphaCorners || x.frameAudit.blankViews || x.frameAudit.seekFailures || x.frameAudit.pocketFailures || x.frameAudit.grayGapFailures);
console.log(`Summary: ${records.length} pages; ${failures.length} failed structural checks`);
if (failures.length) process.exitCode = 1;
