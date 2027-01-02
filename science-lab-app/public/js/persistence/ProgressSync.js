const ENDPOINT = '/api/science-lab/progress';
// An experiment running on its heater changes every second; one save this often
// is enough, because finishing an experiment and leaving the page save at once.
const ROUTINE_MS = 15000;
const SOON_MS = 400;
// Browsers refuse a leaving-the-page request with a larger body than 64 KB.
const LEAVING_BYTES = 60000;

/** Keeps one account's ProgressStore and the server in step. */
export class ProgressSync {
  constructor(accountId, { onUpdate = () => {} } = {}) {
    this.accountId = accountId;
    this.onUpdate = onUpdate;
    this.loaded = false;
    this.stopped = false;
    this.failures = 0;
    this.timer = null;
    this.due = Infinity;
    this.sending = null;
    this.leftWith = '';
  }

  /** 'saved', 'waiting' or 'signin' — what the notebook tells the student. */
  get state() {
    if (this.stopped) return 'signin';
    return this.loaded && !this.store.pending().length ? 'saved' : 'waiting';
  }

  async start(store) {
    this.store = store;
    store.onChange = (urgent) => this.schedule(urgent ? SOON_MS : ROUTINE_MS);
    const leave = () => this.leave();
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
    addEventListener('pagehide', leave);
    addEventListener('online', () => { this.failures = 0; this.schedule(SOON_MS); });
    await this.run();
  }

  schedule(delay) {
    if (this.stopped) return;
    const due = Date.now() + delay;
    if (this.timer && this.due <= due) return;
    clearTimeout(this.timer);
    this.due = due;
    this.timer = setTimeout(() => { this.timer = null; this.run(); }, delay);
  }

  // Nothing here throws: the device copy is already written, so a failure only
  // means that it stays marked as unsent and is tried again.
  async run() {
    if (this.sending) { await this.sending; if (!this.timer && this.store.pending().length) this.schedule(ROUTINE_MS); return; }
    this.sending = this.#exchange();
    try { await this.sending; } finally { this.sending = null; }
  }

  async #exchange() {
    try {
      if (!this.loaded) {
        const data = await this.#request('GET', undefined, 8000);
        // Someone else signed in from another tab: their record must not land here.
        if (data.studentId !== this.accountId) throw Object.assign(new Error('Account changed'), { status: 403 });
        this.store.applyRemote(data.entries, Date.now() - data.serverTime);
        this.loaded = true;
        this.onUpdate();
      }
      const batch = this.store.pending();
      if (batch.length) {
        await this.#request('PUT', { entries: batch.map((item) => item.entry) }, 20000);
        this.store.markSynced(batch);
      }
      this.failures = 0;
    } catch (error) {
      if ([401, 403].includes(error.status)) { this.stopped = true; return; }
      // Refused as invalid: sending the same thing again cannot help.
      if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) {
        console.error('Science progress was not accepted.', error);
        return;
      }
      this.failures += 1;
      this.schedule(Math.min(120000, ROUTINE_MS * 2 ** (this.failures - 1)) + Math.random() * 3000);
    }
  }

  async #request(method, body, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
    try {
      // The shared layer re-addresses a stuck connection; saving stays silent.
      const send = window.BuiLoading?.fetch || fetch;
      const response = await send(ENDPOINT, {
        method, credentials: 'include', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-BuiO-Account': this.accountId },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }, { showStatus: false });
      if (!response.ok) throw Object.assign(new Error('Progress request failed'), { status: response.status });
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  // A normal request dies with the page, so whatever is unsent goes out in a
  // beacon, which the browser finishes by itself. It brings no answer, so the
  // entries stay marked as unsent; a repeat, or the next visit, is harmless.
  leave() {
    if (this.stopped) return;
    const encoder = new TextEncoder();
    let size = 20;
    const batch = this.store.pending().filter((item) => {
      const bytes = encoder.encode(JSON.stringify(item.entry)).length + 1;
      if (size + bytes > LEAVING_BYTES) return false;
      size += bytes;
      return true;
    });
    const signature = batch.map((item) => `${item.entry.experimentId}:${item.revision}`).join();
    if (!batch.length || signature === this.leftWith) return;
    const body = JSON.stringify({ accountId: this.accountId, entries: batch.map((item) => item.entry) });
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' }))) this.leftWith = signature;
  }
}
