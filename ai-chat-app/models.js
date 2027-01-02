'use strict';

// Only Workers AI models draw on the shared Neuron allowance. The others have a daily number of requests.
const workersAi = require('../shared/workers-ai');
const ai = require('../shared/ai');
const google = require('../shared/google-ai');
const openrouter = require('../shared/openrouter');
const usage = require('../shared/ai-usage');

const MODELS = [
  { id: 'gemma', name: 'Gemma 4', model: '@cf/google/gemma-4-26b-a4b-it' },
  { id: 'qwen', name: 'Qwen 3.8', model: '@cf/qwen/qwen3.8-27b' },
];
const ANSWER = 700;         // tokens in an ordinary answer: about a page of Chinese

const known = model => MODELS.find(item => item.model === model);
const nameOf = model => known(model)?.name || String(model || '').split('/').pop();
/** Which choice a model is, or '' when it is not on the menu. */
const idOf = model => known(model)?.id || openrouter.idOf(model) || google.idOf(model);

/** Neurons for an ordinary answer without look-ups, and whether that is low, medium or high. */
function cost(model, body) {
  const exact = usage.neurons({ model, body, usage: { completion_tokens: ANSWER } }), step = exact < 100 ? 10 : 50;
  return { neurons: Math.max(step, Math.round(exact / step) * step), level: exact < 100 ? 'low' : exact < 250 ? 'medium' : 'high' };
}

/** `body`: what goes with every question (instructions and tools), which counts as well. */
function menu(body) {
  const { bestModels, readModel } = workersAi.settings(), text = bestModels[0], pictures = readModel || text;
  const cloud = [
    { id: 'auto', ...cost(text, body), text: nameOf(text), pictures: nameOf(pictures), picturesLevel: cost(pictures, body).level },
    ...MODELS.map(({ id, name, model }) => ({ id, name, ...cost(model, body) })),
  ];
  const first = [[openrouter, 'openrouter'], [google, 'google']].filter(([from]) => from.configured());
  if (!first.length) return cloud;
  const auto = openrouter.configured() ? [{ id: 'auto', first: 'openrouter', level: 'openrouter' }] : workersAi.configured() ? [cloud[0]] : [{ id: 'auto', level: 'manualOnly' }];
  return [...auto, ...first.flatMap(([from, level]) => from.models().map(({ id, name, logs }) => ({ id, name, level, ...(logs ? { logs } : {}) }))),
    ...(workersAi.configured() ? cloud.slice(1) : [])];
}

/**
 * GLM is a first choice in both chat and work. Cloudflare can finish the reply
 * when GLM fails. Google can hand off to the same automatic order.
 * Left to the platform, the strongest comes first: GLM, then Qwen, then Gemma. It cannot see, and Nemotron's maker keeps what it is
 * sent, so pictures, which may show pupils or their work, go to Cloudflare's model that copies
 * handwriting as it stands. For the same reason Nemotron gives way once pupils come into it
 * (`pupils`). Google requires a manual selection.
 */
async function pick(id, { pictured = false, work = false, pupils = false } = {}) {
  const chosen = MODELS.find(item => item.id === id);
  if (chosen) return [chosen.model];
  const { bestModels, readModel } = workersAi.settings(), cloud = pictured && readModel ? [readModel] : bestModels;
  if (openrouter.isChoice(id) && openrouter.configured() && !(id === 'nemotron' && pupils)) {
    if (pictured && id === 'glm') return cloud;
    const first = openrouter.modelOf(id);
    if (!workersAi.configured()) return [first];
    if (id === 'glm') return [first, ...cloud];
    return work ? [first, ...(pictured ? [] : openrouter.open(['glm'])), ...cloud] : [first];
  }
  const automatic = await ai.order({ free: pictured ? [] : ['glm'], cloud });
  if (google.isGoogle(id) && google.configured()) return [google.modelOf(id), ...automatic];
  return automatic;
}
/** Cloudflare's alone, the lightest first, and all that a pupil's question may go to. */
function forPupils(pictured = false) {
  const { textModels, readModel } = workersAi.settings();
  return pictured && readModel ? [readModel] : textModels;
}

// Tool calls can rebuild the candidate list. Keep failures on the reply itself.
function remaining(job, candidates) {
  job.failedModels ??= new Set();
  return [...new Set(candidates)].filter(model => !job.failedModels.has(model));
}

function announceFallback(job, model) {
  if (job.lastFallback === model || ![...job.failedModels].some(google.isModel)) return;
  job.lastFallback = model;
  job.tell({ fallback: idOf(model) });
}

module.exports = { menu, pick, forPupils, idOf, remaining, announceFallback };
