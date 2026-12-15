import { EventEmitter } from 'node:events';
import { layoutText } from './layout.js';

/**
 * Decides what the board shows right now. All displays render the frames it
 * emits, so every TV in the house stays in sync.
 *
 * Emits 'frame' with the current frame whenever the board content changes.
 */
export class DisplayController extends EventEmitter {
  constructor(store, { idleText = 'ADD MESSAGES\nIN CLATTERBOX' } = {}) {
    super();
    this.store = store;
    this.idleText = idleText;
    this.index = -1;          // position in the enabled playlist
    this.currentId = null;    // id of the rotation message on screen
    this.paused = false;
    this.override = null;     // { text, until: epoch ms | null }
    this.seq = 0;
    this.frame = null;
    this._rotationTimer = null;
    this._overrideTimer = null;
  }

  playlist() {
    return this.store.messages.filter((m) => m.enabled && m.text.trim() !== '');
  }

  start() {
    this._advance(1);
  }

  stop() {
    clearTimeout(this._rotationTimer);
    clearTimeout(this._overrideTimer);
  }

  next() { this._clearOverride(); this._advance(1); }
  prev() { this._clearOverride(); this._advance(-1); }

  pause() {
    this.paused = true;
    clearTimeout(this._rotationTimer);
    this._render();
  }

  resume() {
    this.paused = false;
    this._render();
    this._schedule();
  }

  /** Show text immediately. durationSec = 0/null keeps it up until cleared. */
  show(text, durationSec = 0) {
    clearTimeout(this._overrideTimer);
    const ms = Number(durationSec) > 0 ? Number(durationSec) * 1000 : 0;
    this.override = { text, until: ms ? Date.now() + ms : null };
    clearTimeout(this._rotationTimer);
    if (ms) this._overrideTimer = setTimeout(() => this.clearOverride(), ms);
    this._render();
  }

  clearOverride() {
    if (!this.override) return;
    this._clearOverride();
    this._render();
    this._schedule();
  }

  /** Re-render after messages or settings change; skips past a deleted/disabled message. */
  refresh() {
    const list = this.playlist();
    const pos = list.findIndex((m) => m.id === this.currentId);
    if (pos === -1) {
      this.index = Math.min(Math.max(this.index, 0), list.length - 1);
    } else {
      this.index = pos;
    }
    this._render();
    this._schedule();
  }

  _clearOverride() {
    clearTimeout(this._overrideTimer);
    this.override = null;
  }

  _advance(step) {
    const list = this.playlist();
    if (list.length) {
      const base = list.findIndex((m) => m.id === this.currentId);
      const from = base === -1 ? (step > 0 ? -1 : 0) : base;
      this.index = (from + step + list.length) % list.length;
    } else {
      this.index = -1;
    }
    this._render();
    this._schedule();
  }

  _schedule() {
    clearTimeout(this._rotationTimer);
    if (this.paused || this.override || this.playlist().length < 2) return;
    this._rotationTimer = setTimeout(() => this._advance(1), this.store.config.intervalSec * 1000);
  }

  _render() {
    const { cols, rows } = this.store.config;
    const list = this.playlist();
    let text;
    let source;
    if (this.override) {
      text = this.override.text;
      source = 'override';
    } else if (this.index >= 0 && list[this.index]) {
      text = list[this.index].text;
      source = 'playlist';
      this.currentId = list[this.index].id;
    } else {
      text = this.idleText;
      source = 'idle';
      this.currentId = null;
    }
    const { grid } = layoutText(text, cols, rows);
    this.frame = {
      type: 'frame',
      seq: ++this.seq,
      cols,
      rows,
      grid,
      source,
      messageId: source === 'playlist' ? this.currentId : null,
      paused: this.paused,
      overrideUntil: this.override?.until ?? null,
    };
    this.emit('frame', this.frame);
  }
}
