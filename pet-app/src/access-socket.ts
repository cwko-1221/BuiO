// Use existing game connections only. A connected socket never grants access,
// it just lets the gate replace its long poll with a periodic HTTP check.
export function trackAccessSocket(socket: { on(event: 'connect' | 'disconnect', fn: () => void): void }, signal: AbortSignal) {
  let live = false;
  function notify(connected: boolean) {
    if (live === connected || (connected && signal.aborted)) return;
    live = connected;
    window.dispatchEvent(new CustomEvent('pet:access-socket', { detail: { socket, connected } }));
  }
  socket.on('connect', () => notify(true));
  socket.on('disconnect', () => notify(false));
  signal.addEventListener('abort', () => notify(false), { once: true });
}
