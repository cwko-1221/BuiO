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
  return [{ id: 'auto', first: first[0][1], level: first[0][1] }, ...first.flatMap(([from, level]) => from.models().map(({ id, name, logs }) => ({ id, name, level, ...(logs ? { logs } : {}) }))),
    ...(workersAi.configured() ? cloud.slice(1) : [])];
}

const CODE = /程式|編碼|\bcode\b|\bprogram(?:s|ming)?\b/i, REASON = /推理|證明|深入分析|邏輯|\breason(?:s|ing)?\b|\bprove\b/i, MARKING = /批改|改卷|手寫|\bmark(?:s|ing)?\b|handwrit/i;
/**
 * The models to try, in order. A teacher's own choice is kept to: another model could use
 * far more of the allowance, or quietly put a pupil's mistakes right. Work takes many
 * requests, so when a free quota runs out half way Cloudflare finishes it all the same.
 * Left to the platform, the strongest comes first: GLM, then Qwen, then Gemma. It cannot see, and Nemotron's maker keeps what it is
 * sent, so pictures, which may show pupils or their work, go to Cloudflare's model that copies
 * handwriting as it stands. For the same reason Nemotron gives way once pupils come into it
 * (`pupils`). Google, when it is on, gets the model that suits the question.
 */
async function pick(id, { pictured = false, page = false, work = false, question = '', pupils = false } = {}) {
  const chosen = MODELS.find(item => item.id === id);
  if (chosen) return [chosen.model];
  const { bestModels, readModel } = workersAi.settings(), cloud = pictured && readModel ? [readModel] : bestModels;
  if (openrouter.isChoice(id) && openrouter.configured() && !(id === 'nemotron' && pupils)) {
    if (pictured && id === 'glm') return cloud;
    return work && workersAi.configured() ? [openrouter.modelOf(id), ...(id === 'glm' || pictured ? [] : openrouter.open(['glm'])), ...cloud] : [openrouter.modelOf(id)];
  }
  if (google.isGoogle(id) && google.configured()) return work && workersAi.configured() ? [google.modelOf(id), ...cloud] : [google.modelOf(id)];
  const ids = pictured && MARKING.test(question) ? ['gemini', 'flash38'] : work ? undefined : page || CODE.test(question) ? ['flash38', 'gemma31', 'gemini'] : REASON.test(question) ? ['gemini', 'gemma31', 'flash38'] : undefined;
  return ai.order({ free: pictured ? [] : ['glm'], ids, cloud });
}
/** Cloudflare's alone, the lightest first, and all that a pupil's question may go to. */
function forPupils(pictured = false) {
  const { textModels, readModel } = workersAi.settings();
  return pictured && readModel ? [readModel] : textModels;
}

module.exports = { menu, pick, forPupils, idOf };
