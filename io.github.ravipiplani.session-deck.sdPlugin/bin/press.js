// Tells a normal press from a long one. The long action runs while the key is still held.
export const LONG_PRESS = 600;

export class Presses {
  constructor({ onShort, onLong, after = setTimeout, cancel = clearTimeout }) {
    Object.assign(this, { onShort, onLong, after, cancel });
    this.held = new Map();
  }
  down(context, data) { // data is captured now, so a key that changes while held can't act on another session
    this.drop(context);
    const h = { data };
    h.timer = this.after(() => { h.long = true; this.onLong(context, data); }, LONG_PRESS);
    this.held.set(context, h);
  }
  up(context) {
    const h = this.held.get(context);
    this.drop(context);
    if (h && !h.long) this.onShort(context, h.data);
  }
  drop(context) {
    const h = this.held.get(context);
    if (h) this.cancel(h.timer);
    this.held.delete(context);
  }
}
