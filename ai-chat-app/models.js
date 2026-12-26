'use strict';

// The AI models a teacher may choose from. Only those tried with real school tasks are here.
// How much each one uses is worked out from Cloudflare's price list (shared/ai-usage.js).
const workersAi = require('../shared/workers-ai');
const usage = require('../shared/ai-usage');

const MODELS = [
  { id: 'gemma', name: 'Gemma 4', model: '@cf/google/gemma-4-26b-a4b-it' },
  { id: 'qwen', name: 'Qwen 3.8', model: '@cf/qwen/qwen3.8-27b' },
];
const ANSWER = 700;         // tokens in an ordinary answer: about a page of Chinese

const known = model => MODELS.find(item => item.model === model);
const nameOf = model => known(model)?.name || String(model || '').split('/').pop();
/** Which choice a model is, or '' when it is not on the menu. */
const idOf = model => known(model)?.id || '';

/** Neurons for an ordinary answer without look-ups, and whether that is low, medium or high. */
function cost(model, body) {
  const exact = usage.neurons({ model, body, usage: { completion_tokens: ANSWER } }), step = exact < 100 ? 10 : 50;
  return { neurons: Math.max(step, Math.round(exact / step) * step), level: exact < 100 ? 'low' : exact < 250 ? 'medium' : 'high' };
}

/** `body`: what goes with every question (instructions and tools), which counts as well. */
function menu(body) {
  const { textModels, readModel } = workersAi.settings(), text = textModels[0], pictures = readModel || text;
  return [
    { id: 'auto', ...cost(text, body), text: nameOf(text), pictures: nameOf(pictures), picturesLevel: cost(pictures, body).level },
    ...MODELS.map(({ id, name, model }) => ({ id, name, ...cost(model, body) })),
  ];
}

/**
 * The models to try, in order. A teacher's own choice is kept to: another model could use
 * far more of the allowance, or quietly put a pupil's mistakes right. Left to the platform,
 * only the model that copies handwriting as it stands reads pictures.
 */
function pick(id, pictured) {
  const chosen = MODELS.find(item => item.id === id);
  if (chosen) return [chosen.model];
  const { textModels, readModel } = workersAi.settings();
  return pictured && readModel ? [readModel] : textModels;
}

module.exports = { menu, pick, idOf };
