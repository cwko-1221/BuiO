'use strict';
// The one place that talks to Azure's text to speech. Returns 24 kHz 16-bit mono
// sound and the moment, in milliseconds, at which each <bookmark> was reached.
const settings = () => ({ key: String(process.env.AZURE_SPEECH_KEY || '').trim(), region: String(process.env.AZURE_SPEECH_REGION || '').trim() });
const configured = () => { const { key, region } = settings(); return Boolean(key && /^[a-z0-9]+$/.test(region)); };

function speakSsml(ssml, timeout = 100000) {
  const sdk = require('microsoft-cognitiveservices-speech-sdk');
  const { key, region } = settings();
  const config = sdk.SpeechConfig.fromSubscription(key, region);
  config.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Raw24Khz16BitMonoPcm;
  return new Promise((resolve, reject) => {
    const voice = new sdk.SpeechSynthesizer(config, null);
    const marks = {};
    let over = false;
    const end = (act, value) => { if (over) return; over = true; clearTimeout(timer); try { voice.close(); } catch { /* Already closed. */ } act(value); };
    const timer = setTimeout(() => end(reject, new Error('timeout')), timeout);
    voice.bookmarkReached = (_, event) => { marks[event.text] = event.audioOffset / 10000; };
    voice.speakSsmlAsync(ssml, result => {
      if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) end(resolve, { pcm: Buffer.from(result.audioData), marks });
      else end(reject, new Error(result.errorDetails || 'failed'));
    }, error => end(reject, new Error(String(error))));
  });
}
module.exports = { configured, speakSsml };
