// The classroom connection. It joins again by itself after a drop, and questions fall back to plain requests when a
// school network leaves the socket open but silent.
import { english, preview, uuid, wait, server } from './kit.js';

const failure = (reply, status = reply?.status || 0) => Object.assign(new Error(server(reply?.message) || (english ? 'The connection is slow. Trying again.' : '連線較慢，正在重試。')), { status, code: reply?.code, waitMs: reply?.waitMs, slow: !reply });

export class Room extends EventTarget {
  constructor({ rejoin }) {
    super(); this.rejoin = rejoin; this.joined = false; this.offset = 0; this.wasUp = false;
    this.socket = io('/arcade', { auth: { preview }, tryAllTransports: true, reconnectionDelayMax: 4000 });
    this.socket.on('connect', async () => { if (this.wasUp && this.joined) await this.again(); this.wasUp = true; this.tell('link', { up: true }); });
    this.socket.on('disconnect', () => this.tell('link', { up: false }));
    this.socket.on('connect_error', () => { window.BuiNetwork?.checkRoute?.(); this.tell('link', { up: false }); });
    this.socket.onAny((event, data) => { if (data?.serverNow) this.sync(data.serverNow); this.tell(event, data); });
  }
  tell(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  on(type, act) { const listen = event => act(event.detail); this.addEventListener(type, listen); return () => this.removeEventListener(type, listen); }
  sync(serverNow) { this.offset = serverNow - Date.now(); }
  now() { return Date.now() + this.offset; }
  get up() { return this.socket.connected; }

  async call(event, body = {}, { timeout = 6000 } = {}) {
    let reply; try { reply = await this.socket.timeout(timeout).emitWithAck(event, body); } catch { throw failure(null); }
    if (reply?.serverNow) this.sync(reply.serverNow);
    if (!reply?.ok) throw failure(reply || {});
    return reply;
  }
  async again() {
    for (let i = 0; i < 4 && this.up; i++) try { const reply = await this.call(...this.rejoin()); this.tell('back', reply); return; }
    catch (error) { if (error.status && error.status < 500 && error.status !== 429) { this.joined = false; this.tell('gone', error); return; } await wait(700 * (i + 1)); }
  }
  /** Asks over the socket; when that is slow or down, the same request goes over HTTP. Both carry the same id, so it counts once. */
  async ask(event, path, body) {
    let last;
    for (let i = 0; i < 6; i++) {
      if (this.up) try { return await this.call(event, body, { timeout: i ? 5000 : 3500 }); } catch (error) {
        if (error.code === 'NOT_JOINED') { await this.again(); continue; } if (error.status && error.status !== 429 && error.status < 500 || error.waitMs > 1200) throw error; last = error; }
      if (!preview) try {
        const response = await window.fetch(`/api/arcade${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, code: this.code }) }), reply = await response.json();
        if (reply.ok) return reply; last = failure(reply); if (last.status < 500 && last.status !== 429) throw last;
      } catch (error) { if (error.status && error.status < 500 && error.status !== 429) throw error; last = error; }
      await wait(600 + i * 500);
    }
    throw last;
  }
  question() { return this.ask('question:next', '/question', { requestId: uuid() }).then(reply => reply.question); }
  answer(token, choice) { return this.ask('question:answer', '/answer', { token, choice }); }
}
