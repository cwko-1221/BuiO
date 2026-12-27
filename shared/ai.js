'use strict';

// Which AI answers a teacher: OpenRouter's free models first, then Cloudflare Workers AI when they
// have run out or cannot answer. Google stands between them, but is switched off (google-ai.js).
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
 * `ids`: Google's, best first. `cloud`: Cloudflare's.
 */
async function order({ free = ['glm'], ids = ['gemma31', 'flash38', 'gemini'], cloud = workersAi.settings().textModels } = {}) {
  const first = [...openrouter.open(free), ...await google.open(ids)];
  if (workersAi.configured() || first.length) return [...first, ...(workersAi.configured() ? cloud : [])];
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
