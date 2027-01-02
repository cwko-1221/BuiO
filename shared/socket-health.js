'use strict';

const { monitorEventLoopDelay } = require('node:perf_hooks');

function pollingState(transport) {
  if (transport.name !== 'polling') return null;
  if (transport.writable) return 'ready';
  return transport.req ? 'writing-response' : 'no-pending-request';
}

function transportErrorKind(error) {
  const message = error?.message || '';
  const detail = error?.description;
  // Engine.IO may wrap a ws error as a string or a stack. Only allow fixed error codes through.
  const code = [error?.code, detail?.code, message, typeof detail === 'string' ? detail : null]
    .filter(value => typeof value === 'string')
    .join(' ')
    .match(/\b(?:ECONNRESET|ECONNABORTED|EPIPE|ETIMEDOUT|WS_ERR_[A-Z_]+)\b/)?.[0];
  if (code && code.length <= 48) return code;
  if (message === 'write error') {
    return typeof detail === 'string' && /^Error: WebSocket is not open: readyState [23] /.test(detail)
      ? 'write-after-close' : 'write-error';
  }
  if (message === 'poll connection closed prematurely') return 'poll-aborted';
  if (message === 'data request connection closed prematurely') return 'post-aborted';
  if (message === 'overlap from client') return 'poll-overlap';
  if (message === 'data request overlap from client') return 'post-overlap';
  return 'other';
}

function observeSocketHealth(io) {
  const engineTimings = new WeakMap();
  const loop = monitorEventLoopDelay({ resolution: 50 });
  loop.enable();
  const reset = setInterval(() => loop.reset(), 30_000).unref();
  io.httpServer.once('close', () => { clearInterval(reset); loop.disable(); });
  io.engine.on('connection', connection => {
    const initialTransport = connection.transport;
    const timing = {
      connectedAt: performance.now(), initialTransport: initialTransport.name,
      pollRequests: initialTransport.name === 'polling' ? 1 : 0,
    };
    function observeWebSocketClose(transport) {
      if (transport.name !== 'websocket') return;
      transport.socket.prependOnceListener('close', code => {
        if (Number.isInteger(code)) timing.webSocketCloseCode = code;
      });
    }
    engineTimings.set(connection, timing);
    observeWebSocketClose(initialTransport);
    if (initialTransport.name === 'polling') {
      initialTransport.on('ready', () => { timing.pollRequests++; });
    }
    let upgradeHeartbeat;
    connection.on('upgrading', () => { timing.upgradeAt = performance.now(); });
    connection.on('upgrade', transport => {
      timing.upgradedAt = performance.now();
      observeWebSocketClose(transport);
      if (connection.protocol !== 4 || timing.pingAt === undefined || timing.pongAt >= timing.pingAt) return;
      // Engine.IO clears the active heartbeat timer when discarding polling.
      // A PING already in flight or queued still needs a bounded response window.
      const due = (timing.pingFlushedAt ?? timing.upgradedAt) + io.engine.opts.pingTimeout;
      upgradeHeartbeat = setTimeout(() => {
        if (connection.readyState !== 'open') return;
        timing.upgradeHeartbeatExpired = true;
        connection.close(true);
      }, Math.max(0, due - performance.now())).unref();
    });
    connection.prependOnceListener('close', (reason, detail) => {
      clearTimeout(upgradeHeartbeat);
      if (reason === 'transport error') timing.errorKind = transportErrorKind(detail);
    });
    connection.on('packetCreate', packet => {
      if (packet.type === 'ping') {
        timing.pingAt = performance.now();
        timing.pingFlushedAt = undefined;
        timing.pingPollingState = pollingState(connection.transport);
      }
    });
    connection.on('flush', packets => {
      if (packets.some(packet => packet.type === 'ping')) timing.pingFlushedAt = performance.now();
    });
    connection.on('packet', packet => {
      if (packet.type === 'pong') {
        timing.pongAt = performance.now();
        clearTimeout(upgradeHeartbeat);
      }
    });
  });

  function watch(namespace) {
    namespace.on('connection', socket => {
      let visibility = 'unknown';
      socket.on('transport:visibility', value => {
        if (value === 'visible' || value === 'hidden') visibility = value;
      });
      socket.on('disconnect', reason => {
        const timing = engineTimings.get(socket.conn) || {};
        const abnormalClose = reason === 'transport close' && timing.webSocketCloseCode === 1006;
        if (reason !== 'ping timeout' && reason !== 'transport error' && !abnormalClose && !timing.upgradeHeartbeatExpired) return;
        const now = performance.now();
        const age = at => at === undefined ? null : Math.round(now - at);
        const transportRevision = socket.handshake.auth?.transportRevision;
        console.warn('[socket-transport]', JSON.stringify({
          namespace: namespace.name, reason, visibility, transport: socket.conn.transport.name,
          joinedRoom: Boolean(socket.data.roomId || socket.data.code),
          transportRevision: Number.isSafeInteger(transportRevision) && transportRevision >= 1 && transportRevision <= 99 ? transportRevision : null,
          connectedMs: age(timing.connectedAt), lastPingQueuedMs: age(timing.pingAt),
          lastPingFlushedMs: age(timing.pingFlushedAt), lastPongMs: age(timing.pongAt),
          initialTransport: timing.initialTransport, pollRequests: timing.pollRequests,
          pingPollingState: timing.pingPollingState, upgradeStartedMs: age(timing.upgradeAt),
          upgradedMs: age(timing.upgradedAt), errorKind: timing.errorKind,
          webSocketCloseCode: timing.webSocketCloseCode,
          upgradeHeartbeatExpired: timing.upgradeHeartbeatExpired,
          serverLoopMaxMs: Math.round(loop.max / 1e6),
        }));
      });
    });
  }
  watch(io.of('/'));
  io.on('new_namespace', watch);
}

module.exports = { observeSocketHealth };
