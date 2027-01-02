import { ApiError } from './api';
import { idempotencyKey } from './types';

/** The server refused this for certain, so nothing was changed by it. Anything else may have gone through. */
export const refused = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500 && ![408, 425, 429].includes(error.status);

/** What is said when no answer came. "seen": the coins and items on the page were read again since. */
export const noReply = (zh: boolean, seen = false) => zh
  ? `未收到回覆，這次可能已經成功。${seen ? '金幣和物品已更新，請先看看。' : ''}再按一次不會重複扣款。`
  : `No reply came, so this may have gone through. ${seen ? 'Your coins and items are up to date; have a look first. ' : ''}Pressing again will not charge you twice.`;

/**
 * Payments that may be tried again. What was sent and never answered keeps its key, so pressing
 * the button once more asks for the same payment and is never a second one.
 */
export class Attempts {
  private waiting = new Map<string, string>();
  /** Whether an earlier try of this payment is still without an answer. */
  unsure(name: string) { return this.waiting.has(name); }
  async pay<T>(name: string, send: (key: string) => Promise<T>): Promise<T> {
    const before = this.waiting.get(name), key = before ?? idempotencyKey();
    this.waiting.set(name, key);
    try { const answer = await send(key); this.waiting.delete(name); return answer; }
    catch (error) { if (!before && refused(error)) this.waiting.delete(name); throw error; }
  }
}
