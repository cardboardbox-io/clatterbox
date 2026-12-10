import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const LIMITS = {
  cols: [4, 40],
  rows: [1, 12],
  intervalSec: [5, 3600],
};

const DEFAULT_MESSAGES = [
  'GOD IS IN\nTHE DETAILS .\n- LUDWIG MIES',
  'STAY HUNGRY\nSTAY FOOLISH\n- STEVE JOBS',
  'GOOD DESIGN IS\nGOOD BUSINESS\n- THOMAS WATSON',
  'LESS IS MORE\n\n- MIES VAN DER ROHE',
  'MAKE IT SIMPLE\nBUT SIGNIFICANT\n- DON DRAPER',
  'HAVE NO FEAR OF\nPERFECTION\n- SALVADOR DALI',
];

export function defaultData() {
  return {
    version: 1,
    config: { cols: 22, rows: 5, intervalSec: 12 },
    messages: DEFAULT_MESSAGES.map((text) => ({ id: randomUUID(), text, enabled: true })),
  };
}

export class ValidationError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

export class NotFoundError extends Error {
  constructor(message = 'Not found') { super(message); this.status = 404; }
}

function intInRange(value, [min, max], name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(`${name} must be an integer between ${min} and ${max}`);
  }
  return n;
}

function cleanText(text) {
  if (typeof text !== 'string') throw new ValidationError('text must be a string');
  if (text.length > 2000) throw new ValidationError('text is too long');
  return text;
}

/** JSON-file backed storage for settings and the message playlist. */
export class Store {
  constructor(file) {
    this.file = file;
    this.data = null;
    this._writeChain = Promise.resolve();
  }

  async load() {
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      const defaults = defaultData();
      this.data = {
        ...defaults,
        ...parsed,
        config: { ...defaults.config, ...parsed.config },
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      };
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      this.data = defaultData();
      await this.save();
    }
    return this.data;
  }

  /** Atomic write (tmp file + rename), serialized so concurrent saves never interleave. */
  save() {
    const snapshot = JSON.stringify(this.data, null, 2);
    this._writeChain = this._writeChain.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, snapshot);
      await fs.rename(tmp, this.file);
    });
    return this._writeChain;
  }

  get config() { return this.data.config; }
  get messages() { return this.data.messages; }

  async updateConfig(patch = {}) {
    const next = { ...this.data.config };
    for (const key of Object.keys(LIMITS)) {
      if (patch[key] !== undefined) next[key] = intInRange(patch[key], LIMITS[key], key);
    }
    this.data.config = next;
    await this.save();
    return next;
  }

  getMessage(id) {
    const msg = this.data.messages.find((m) => m.id === id);
    if (!msg) throw new NotFoundError('Message not found');
    return msg;
  }

  async addMessage({ text, enabled = true } = {}) {
    const msg = { id: randomUUID(), text: cleanText(text), enabled: Boolean(enabled) };
    this.data.messages.push(msg);
    await this.save();
    return msg;
  }

  async updateMessage(id, patch = {}) {
    const msg = this.getMessage(id);
    if (patch.text !== undefined) msg.text = cleanText(patch.text);
    if (patch.enabled !== undefined) msg.enabled = Boolean(patch.enabled);
    await this.save();
    return msg;
  }

  async deleteMessage(id) {
    const idx = this.data.messages.findIndex((m) => m.id === id);
    if (idx === -1) throw new NotFoundError('Message not found');
    this.data.messages.splice(idx, 1);
    await this.save();
  }

  async reorder(ids) {
    if (!Array.isArray(ids)) throw new ValidationError('ids must be an array');
    const byId = new Map(this.data.messages.map((m) => [m.id, m]));
    if (ids.length !== byId.size || !ids.every((id) => byId.has(id)) || new Set(ids).size !== ids.length) {
      throw new ValidationError('ids must list every message exactly once');
    }
    this.data.messages = ids.map((id) => byId.get(id));
    await this.save();
    return this.data.messages;
  }
}
