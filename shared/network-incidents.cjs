'use strict';
const express = require('express');

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const modules = new Set(('portal math ai-chat auth buzzer chinese class-games classroom classroom-audience english game games homework multiplication-checklist online-homework pet phonics pokemon-rpg quiz quiz-mode report room-type science-inquiry science-lab stats tower-defense whiteboard other').split(' '));
const operations = new Set(['login', 'identity', 'api', 'document', 'script', 'style', 'connect', 'answer', 'sync', 'socket', 'upload', 'stream']);
const outcomes = new Set(['timeout', 'slow', 'network', 'offline', 'http-timeout', 'http-error', 'resource-error', 'completed']);
const phases = new Set(['connection', 'headers', 'body', 'page', 'asset', 'ack', 'upload', 'heartbeat']);
const methods = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE']);
const actions = new Set(['quiz-grade', 'quiz-submit', 'homework-records', 'pet-access']);
const screens = new Set(['entry','teacher','student','class-teacher','class-student','practice','host','preview','material-changes','dashboard','login','quiz','topics','tags']);
const assets = new Set(['portal', 'shared', 'socket-sdk', 'pet', 'game-audio', 'other']);
const retention = 30 * 60_000;
const ms = n => Number.isFinite(n) && n >= 0 && n <= 86400000 ? Math.round(n) : null;

function clean(event) {
  if (!event || typeof event.id !== 'string' || !uuid.test(event.id) || !modules.has(event.page) || !modules.has(event.module)
    || !operations.has(event.operation) || !outcomes.has(event.outcome) || !phases.has(event.phase)
    || !Number.isSafeInteger(event.at) || ms(event.elapsedMs) === null || typeof event.online !== 'boolean') return null;
  return { id: event.id, page: event.page, module: event.module, operation: event.operation,
    outcome: event.outcome, phase: event.phase, at: event.at, online: event.online, elapsedMs: ms(event.elapsedMs),
    screen: screens.has(event.screen) ? event.screen : undefined,
    action: actions.has(event.action) ? event.action : undefined,
    browser: ['safari', 'other'].includes(event.browser) ? event.browser : undefined,
    visibility: ['visible', 'hidden'].includes(event.visibility) ? event.visibility : undefined,
    asset: assets.has(event.asset) ? event.asset : undefined,
    dnsMs: ms(event.dnsMs), connectMs: ms(event.connectMs), firstByteMs: ms(event.firstByteMs),
    responseEndMs: ms(event.responseEndMs), interactiveMs: ms(event.interactiveMs), loadEndMs: ms(event.loadEndMs),
    method: methods.has(event.method) ? event.method : undefined, headersMs: ms(event.headersMs),
    status: Number.isInteger(event.status) && event.status >= 100 && event.status <= 599 ? event.status : undefined,
    // Whether /health/live answered from the same tab when this incident happened.
    probe: ['ok', 'timeout', 'error', 'pending'].includes(event.probe) ? event.probe : undefined, probeMs: ms(event.probeMs),
    // Whether the paired hostname answered, and whether this request used it.
    backup: ['ok', 'timeout', 'error'].includes(event.backup) ? event.backup : undefined,
    route: event.route === 'backup' ? 'backup' : undefined };
}

function createNetworkIncidents() {
  const recent = new Map();
  let budget = 600, minute = 0;
  function remember(id, record) {
    while (recent.size) {
      const [oldest, first] = recent.entries().next().value;
      if (recent.size < 8192 && Date.now() - first.receivedAt <= retention) break;
      recent.delete(oldest);
    }
    recent.set(id, record);
  }
  const router = express.Router();
  router.post('/', express.json({ limit: '8kb' }), (req, res) => {
    if (req.get('Sec-Fetch-Site') === 'cross-site') return res.sendStatus(403);
    const batch = req.body?.events;
    if (!Array.isArray(batch) || !batch.length || batch.length > 12) return res.sendStatus(400);
    const events = batch.map(clean);
    if (events.includes(null)) return res.sendStatus(400);
    const now = Math.floor(Date.now() / 60000);
    if (minute !== now) { minute = now; budget = 600; }
    if (budget <= 0) return res.set('Retry-After', '60').sendStatus(429);
    budget--;
    for (const event of events) {
      const record = recent.get(event.id);
      const server = record && Date.now() - record.receivedAt <= retention ? record : null;
      console.info('[network-incident]', JSON.stringify({ client: event, server }));
    }
    return res.sendStatus(204);
  });
  return { remember, router };
}
module.exports = { createNetworkIncidents, uuid };
