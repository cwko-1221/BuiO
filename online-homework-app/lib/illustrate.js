'use strict';
// One press: a picture for the passage and matching ones for every question whose choices
// can be told apart by pictures. Planned together, so that they show the same people.
const ai = require('./ai');
const media = require('./media');
const repo = require('../repository');

const ROUND = 6; // questions planned in one answer
const LANES = 3; // drawings at the same time
const likeOf = async bytes => (await media.image(bytes, { side: 500 })).bytes;

/** `questions`: [{ id, prompt, script, options }]. Returns { image, look, sets: [{ id, images }], skipped, failed }. */
async function illustrate({ passage, title, cover, questions, assessment = questions, existingCover, look, style }, report, owner) {
  const rounds = [];
  for (let at = 0; at < questions.length || !rounds.length; at += ROUND) rounds.push(questions.slice(at, at + ROUND));
  const jobs = [], made = { image: null, look: { ...look }, sets: [], skipped: 0, failed: 0 };
  const planners = new Set();
  let coverCharacter = false, place = '', scene = '', stop = null;
  for (const [r, list] of rounds.entries()) {
    try {
      const plan = await ai.planPictures({ passage, title, assessment, list, look: made.look, cover: cover && r === 0 }, part => report('planPictures', 3 + 32 * (r + part) / rounds.length));
      if (plan.model) planners.add(plan.model);
      if (!r) coverCharacter = plan.coverCharacter;
      if (plan.look.text) made.look = { ...made.look, ...plan.look };
      place ||= plan.place; scene ||= plan.cover;
      list.forEach((question, i) => { const set = plan.sets[i]; if (set?.fits) jobs.push({ question, ...set }); else made.skipped++; });
    } catch (error) {
      // What has been planned is still drawn.
      if (!jobs.length && !scene) throw error;
      made.failed += list.length; stop = error;
    }
  }
  const total = jobs.length + (scene ? 1 : 0);
  let done = 0;
  const drawn = () => report('drawAll', 35 + 63 * ++done / total);
  if (total) report('drawAll', 35);
  const earlier = made.look.like && await repo.getMedia(made.look.like);
  let sample = earlier && earlier.ownerId === owner && /^image/.test(earlier.mime) ? await likeOf(earlier.bytes) : null;
  if (sample && existingCover && existingCover === made.look.like && assessment.length) {
    made.coverWarning = !await ai.reviewPictures({ passage, assessment, images: [sample] });
  }
  const name = made.look.en || '';
  const attempt = async work => { try { await work(); } catch (error) { made.failed++; if (['AI_QUOTA', 'AI_KEY'].includes(error.code) || !stop) stop = error; } drawn(); };
  const ended = () => stop && ['AI_QUOTA', 'AI_KEY'].includes(stop.code);
  if (scene) await attempt(async () => {
    const { mime, bytes } = await media.image(await ai.drawCover({ cover: scene, name: coverCharacter ? name : '', style, sample: coverCharacter ? sample : null }));
    if (!await ai.reviewPictures({ passage, assessment, images: [await likeOf(bytes)] })) return;
    made.image = await repo.putMedia(owner, mime, bytes);
    // Every later picture follows the people in this one.
    if (coverCharacter) { sample = await likeOf(bytes); made.look.like = made.image; }
  });
  const draw = async ({ question, who, scenes }) => {
    const reference = who ? sample : null;
    const raw = await ai.drawScenes({ scenes, who, name, place, style, sample: reference });
    const files = await Promise.all(raw.map(async bytes => (await media.image(bytes, { side: 640 })).bytes));
    if (!await ai.reviewPictures({ passage, assessment, question, sample: reference, images: files })) {
      made.skipped++;
      return;
    }
    const images = [];
    for (const bytes of files) images.push(await repo.putMedia(owner, 'image/jpeg', bytes));
    made.sets.push({ id: question.id, images });
    if (who && !sample) { made.look.like = images[0]; sample = await likeOf(files[0]); }
  };
  // Without a picture to follow, the first with the main character is drawn alone.
  jobs.sort((a, b) => b.who - a.who);
  while (jobs[0]?.who && !sample && !ended()) { const first = jobs.shift(); await attempt(() => draw(first)); }
  await Promise.all(Array.from({ length: LANES }, async () => { while (jobs.length && !ended()) { const job = jobs.shift(); await attempt(() => draw(job)); } }));
  made.failed += jobs.length;
  if (!made.image && !made.sets.length && stop) throw stop;
  if (!made.look.text) made.look = null;
  const { setModel, readModel } = ai.settings();
  made.models = { planners: [...planners], draw: total ? setModel : '', review: total ? readModel : '' };
  return { ...made, ...(ended() ? { stopped: stop.message } : {}) };
}
module.exports = { illustrate };
