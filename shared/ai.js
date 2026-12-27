'use strict';

// Which AI answers a teacher: the strongest that can. OpenRouter's free GLM 5.3 comes first, then
// Cloudflare Workers AI (Qwen, then Gemma) when it is busy, has run out or cannot answer. Google stands between them, but is switched off (google-ai.js).
// Used by AI 聊天助手 and 網上功課. What pupils ask, and the work they hand in, goes to
// workers-ai.js only.
const workersAi = require('./workers-ai');
const google = require('./google-ai');
const openrouter = require('./openrouter');

const outside = model => openrouter.isModel(model) || google.isModel(model);   // not Cloudflare's, so not in its allowance
const configured = () => openrouter.configured() || google.configured() || workersAi.configured();
/**
 * The models to try, in order. GLM's provider keeps nothing, so it may be sent what a teacher
 * works with; `free` may add 'nemotron' only where no pupil's record can be part of it.
 * It is weaker than Qwen and stronger than Gemma, and stands between them.
 * `ids`: Google's, best first. `cloud`: Cloudflare's, best first.
 */
async function order({ free = ['glm'], ids = ['gemma31', 'flash38', 'gemini'], cloud = workersAi.settings().bestModels } = {}) {
  const open = openrouter.open(free), ours = workersAi.configured() ? cloud : [], strong = ours.filter(model => /qwen/i.test(model));
  const lesser = open.filter(openrouter.logs), first = [...open.filter(model => !lesser.includes(model)), ...await google.open(ids)];
  const all = [...first, ...strong, ...lesser, ...ours.filter(model => !strong.includes(model))];
  if (all.length) return all;
  // Nothing else to turn to: those that are resting are asked all the same.
  return openrouter.configured() ? free.map(openrouter.modelOf) : google.configured() ? ids.map(google.modelOf).filter(Boolean) : cloud;
}
function stream(model, { thinking, ...body }, options) {
  const from = openrouter.isModel(model) ? openrouter : google.isModel(model) ? google : null;
  return from ? from.stream(model, { ...body, thinking }, options) : workersAi.stream(model, body, options);
}
const PASSING = new Set(['AI_MODEL', 'AI_BUSY', 'AI_TIMEOUT', 'AI_REJECTED']);
/** Whether the next model may take over after `model` failed like this. */
const passes = (model, error) => PASSING.has(error.code) || (outside(model) && /^(?:GEMINI|OPENROUTER)_|^AI_(?:UNREACHABLE|FORMAT)$/.test(error.code));
const resting = model => openrouter.resting(model) || google.resting(model);

module.exports = { configured, order, stream, passes, outside, resting, logs: openrouter.logs };
