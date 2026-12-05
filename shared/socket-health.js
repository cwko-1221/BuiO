'use strict';

const { monitorEventLoopDelay } = require('node:perf_hooks');

function observeSocketHealth(io) {
  const engineTimings = new WeakMap();
  const loop = monitorEventLoopDelay({ resolution: 50 });
  loop.enable();
  const reset = setInterval(() => loop.reset(), 30_000).unref();
  io.httpServer.once('close', () => { clearInterval(reset); loop.disable(); });
  io.engine.on('connection', connection => {
    const timing = { connectedAt: performance.now() };
    engineTimings.set(connection, timing);
    connection.on('packetCreate', packet => {
      if (packet.type === 'ping') {
        timing.pingAt = performance.now();
        timing.pingFlushedAt = undefined;
      }
    });
    connection.on('flush', packets => {
      if (packets.some(packet => packet.type === 'ping')) timing.pingFlushedAt = performance.now();
    });
    connection.on('packet', packet => {
      if (packet.type === 'pong') timing.pongAt = performance.now();
    });
  });

  function watch(namespace) {
    namespace.on('connection', socket => {
      let visibility = 'unknown';
      socket.on('transport:visibility', value => {
        if (value === 'visible' || value === 'hidden') visibility = value;
      });
      socket.on('disconnect', reason => {
        if (reason !== 'ping timeout' && reason !== 'transport error') return;
        const timing = engineTimings.get(socket.conn) || {};
        const now = performance.now();
        const age = at => at === undefined ? null : Math.round(now - at);
        console.warn('[socket-transport]', JSON.stringify({
          namespace: namespace.name, reason, visibility, transport: socket.conn.transport.name,
          connectedMs: age(timing.connectedAt), lastPingQueuedMs: age(timing.pingAt),
          lastPingFlushedMs: age(timing.pingFlushedAt), lastPongMs: age(timing.pongAt),
          serverLoopMaxMs: Math.round(loop.max / 1e6),
        }));
      });
    });
  }
  watch(io.of('/'));
  io.on('new_namespace', watch);
}

module.exports = { observeSocketHealth };
