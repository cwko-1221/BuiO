'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { test } = require('node:test');
const { Server } = require('socket.io');
const { observeSocketHealth } = require('../shared/socket-health');

async function fixture(t) {
  const http = createServer();
  const io = new Server(http, { pingInterval: 1000, pingTimeout: 250 });
  io.engine.on('connection', connection => {
    if (connection.transport.name === 'polling') connection.transport.closeTimeout = 50;
  });
  const failure = Promise.withResolvers();
  t.mock.method(console, 'warn', (tag, json) => {
    if (tag === '[socket-transport]') failure.resolve(JSON.parse(json));
  });
  observeSocketHealth(io);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(() => io.close());
  const base = 'http://127.0.0.1:' + http.address().port;
  const request = new URL('/socket.io/?EIO=4&transport=polling', base);
  const ws = new URL('/socket.io/?EIO=4&transport=websocket', base);
  ws.protocol = 'ws:';
  return { io, request, ws, log: failure.promise };
}

async function establishPolling(f) {
  const opened = await (await fetch(f.request)).text();
  assert.equal(opened.at(0), '0');
  f.request.searchParams.set('sid', JSON.parse(opened.slice(1)).sid);
  const post = await fetch(f.request, { method: 'POST', body: '40{"transportRevision":1}' });
  assert.equal(await post.text(), 'ok');
  assert.match(await (await fetch(f.request)).text(), /^40/);
}

test('identifies the first heartbeat with no next HTTP poll', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  await establishPolling(f);
  const log = await f.log;
  assert.equal(log.reason, 'ping timeout');
  assert.equal(log.pingPollingState, 'no-pending-request');
  assert.equal(log.pollRequests, 2);
  assert.equal(log.lastPingFlushedMs, null);
  assert.equal(log.lastPongMs, null);
  assert.equal(log.transportRevision, 1);
});

test('distinguishes sent HTTP heartbeat with no return packet', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  await establishPolling(f);
  assert.equal(await (await fetch(f.request)).text(), '2');
  const log = await f.log;
  assert.equal(log.reason, 'ping timeout');
  assert.equal(log.pingPollingState, 'ready');
  assert.equal(log.pollRequests, 3);
  assert.equal(log.lastPongMs, null);
  assert.ok(log.lastPingFlushedMs >= 220);
});

test('WebSocket closing write is reported without emitting private error text', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  const connected = once(f.io, 'connection');
  const browser = new WebSocket(f.ws);
  t.after(() => browser.close());
  browser.addEventListener('message', ({ data }) => {
    if (data.at(0) === '0') browser.send('40');
  });
  const [socket] = await connected;
  const transport = socket.conn.transport.socket;
  transport.close();
  socket.emit('teacher-state', 'unrelated fixture data');
  const log = await f.log;
  assert.equal(log.reason, 'transport error');
  assert.equal(log.errorKind, 'write-after-close');
  assert.equal(log.joinedRoom, false);
  assert.doesNotMatch(JSON.stringify(log), /fixture data|WebSocket is not open|readyState|node_modules/);
});

test('an abrupt WebSocket close is distinguished from a write error', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  const connected = once(f.io, 'connection');
  const browser = new WebSocket(f.ws);
  t.after(() => browser.close());
  browser.addEventListener('message', ({ data }) => {
    if (data.at(0) === '0') browser.send('40');
  });
  const [socket] = await connected;
  socket.conn.transport.socket.terminate();
  const log = await f.log;
  assert.equal(log.reason, 'transport close');
  assert.equal(log.webSocketCloseCode, 1006);
  assert.equal(log.errorKind, undefined);
});

async function upgradeWithQueuedPing(t, f, answerPing) {
  await establishPolling(f);
  const sid = f.request.searchParams.get('sid');
  const connection = f.io.engine.clients[sid];
  await once(connection, 'packetCreate').then(([packet]) => assert.equal(packet.type, 'ping'));
  f.ws.searchParams.set('sid', sid);
  const browser = new WebSocket(f.ws);
  t.after(() => browser.close());
  const first = Promise.withResolvers(), second = Promise.withResolvers();
  let count = 0;
  browser.addEventListener('open', () => browser.send('2probe'));
  browser.addEventListener('message', ({ data }) => {
    if (data === '3probe') browser.send('5');
    if (data !== '2') return;
    if (answerPing) browser.send('3');
    if (++count === 1) first.resolve();
    if (count === 2) second.resolve();
  });
  await first.promise;
  assert.equal(connection.transport.name, 'websocket');
  return { connection, nextPing: second.promise };
}

test('switching transport preserves the deadline for a missing first pong', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  const { connection } = await upgradeWithQueuedPing(t, f, false);
  const log = await f.log;
  assert.equal(connection.readyState, 'closed');
  assert.equal(log.upgradeHeartbeatExpired, true);
  assert.equal(log.initialTransport, 'polling');
  assert.equal(log.transport, 'websocket');
  assert.ok(log.lastPingFlushedMs >= 220);
});

test('a pong on the upgraded WebSocket cancels the extra deadline', { timeout: 5000 }, async t => {
  const f = await fixture(t);
  const { connection, nextPing } = await upgradeWithQueuedPing(t, f, true);
  await nextPing;
  assert.equal(connection.readyState, 'open');
});
