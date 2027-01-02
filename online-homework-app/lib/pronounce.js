'use strict';
// How well a word was said in Cantonese, from 0 to 100. The scoring itself is the one
// built and measured for 粵語學習 (chinese-app/README.md); it works whether or not that
// module is open. Azure hears the recording twice: once without knowing the word, to
// learn what was said, and once against the word.
const engine = require('../../chinese-app/lib/pronunciation');
const { analyzeWavQuality } = require('../../chinese-app/lib/audioQuality');
const core = require('../public/js/core.js');
const media = require('./media');

const configured = () => engine.isConfigured();
const nothing = why => ({ score: null, why });

// Never throws for a service that is down or busy: the recording still counts, and
// the teacher marks what could not be scored.
async function score(bytes, question) {
  if (!configured()) return nothing('off');
  const wav = await media.wav(bytes, core.SAYING_SECONDS + 2);
  const quality = analyzeWavQuality(wav);
  if (!quality.ok) return nothing({ 'too-short': 'short', 'too-quiet': 'quiet', clipping: 'loud' }[quality.reason] || 'unclear');
  let made;
  try { made = await engine.evaluatePronunciation(wav, question.word, core.jyutpingOf(question)); }
  catch (error) {
    console.warn('[online-homework] pronunciation not scored:', JSON.stringify({ status: error.statusCode || null, reason: String(error.message).replace(/https?:\S+|wss?:\S+/g, '').slice(0, 120) }));
    return nothing(error.statusCode === 503 || /429|quota|too many/i.test(error.message) ? 'busy' : 'down');
  }
  if (!Number.isFinite(made.score)) return nothing('unclear');
  const check = made.contentCheck || {};
  const sounds = (check.alignment || []).filter(pair => pair.expected);
  return {
    score: Math.round(made.score),
    heard: String(check.extractedText || made.transcript || '').slice(0, 30),
    // One entry for each character: the reading wanted, the reading heard, and how close.
    sounds: sounds.length === Array.from(question.word).length ? sounds.map(pair => ({ want: pair.expected, heard: pair.heard, score: Math.round(pair.score) })) : [],
  };
}
module.exports = { configured, score };
