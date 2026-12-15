import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Store } from '../src/store.js';
import { DisplayController } from '../src/controller.js';
import { createApp } from '../src/app.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
let dir, store, controller, server, base;

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'clatterbox-test-'));
  store = new Store(path.join(dir, 'clatterbox.json'));
  await store.load();
  controller = new DisplayController(store);
  server = createApp({ store, controller, publicDir, info: { name: 'Test', version: '0.0.0', api: 1 } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  controller.start();
});

after(async () => {
  controller.stop();
  server.closeClients();
  await new Promise((r) => server.close(r));
  await fs.rm(dir, { recursive: true, force: true });
});

const api = async (method, p, body) => {
  const res = await fetch(base + p, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

/** Read SSE `data:` lines until `isDone(events)`; runs `action` once hello + first frame arrive. */
async function readEvents(url, isDone, action) {
  const ctrl = new AbortController();
  const res = await fetch(url, { signal: ctrl.signal });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const events = [];
  let buf = '';
  let acted = false;
  while (!isDone(events)) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.startsWith('data:')) events.push(JSON.parse(line.slice(5)));
    }
    if (!acted && events.length >= 2 && action) { acted = true; await action(); }
  }
  ctrl.abort();
  return events;
}

test('seeds default messages and persists to disk', async () => {
  const { body } = await api('GET', '/api/state');
  assert.equal(body.messages.length, 6);
  assert.equal(body.config.cols, 22);
  const onDisk = JSON.parse(await fs.readFile(path.join(dir, 'clatterbox.json'), 'utf8'));
  assert.equal(onDisk.messages.length, 6);
});

test('message CRUD and reorder', async () => {
  const created = await api('POST', '/api/messages', { text: 'hello world' });
  assert.equal(created.status, 201);
  const id = created.body.id;

  const updated = await api('PUT', `/api/messages/${id}`, { text: 'hi there', enabled: false });
  assert.equal(updated.body.text, 'hi there');
  assert.equal(updated.body.enabled, false);

  const ids = store.messages.map((m) => m.id).reverse();
  const reordered = await api('PUT', '/api/messages/order', { ids });
  assert.deepEqual(reordered.body.map((m) => m.id), ids);

  const bad = await api('PUT', '/api/messages/order', { ids: ids.slice(1) });
  assert.equal(bad.status, 400);

  assert.equal((await api('DELETE', `/api/messages/${id}`)).status, 200);
  assert.equal((await api('DELETE', `/api/messages/${id}`)).status, 404);
});

test('config validation', async () => {
  assert.equal((await api('PUT', '/api/config', { cols: 2 })).status, 400);
  const ok = await api('PUT', '/api/config', { intervalSec: 20 });
  assert.equal(ok.body.intervalSec, 20);
});

test('next/prev move through the enabled playlist', async () => {
  const list = controller.playlist();
  const start = controller.frame.messageId;
  const startIdx = list.findIndex((m) => m.id === start);
  const n = await api('POST', '/api/next');
  assert.equal(n.body.messageId, list[(startIdx + 1) % list.length].id);
  const p = await api('POST', '/api/prev');
  assert.equal(p.body.messageId, start);
});

test('show overrides the board, then clear returns to the playlist', async () => {
  const shown = await api('POST', '/api/show', { text: 'dinner is ready', durationSec: 0 });
  assert.equal(shown.body.source, 'override');
  assert.ok(shown.body.grid.some((row) => row.includes('DINNER IS READY')));
  const cleared = await api('POST', '/api/clear');
  assert.equal(cleared.body.source, 'playlist');
  assert.equal((await api('POST', '/api/show', { text: '  ' })).status, 400);
});

test('preview lays out text with current config', async () => {
  const { body } = await api('POST', '/api/preview', { text: 'abc' });
  assert.equal(body.grid.length, body.rows);
  assert.equal(body.grid[0].length, body.cols);
});

test('event stream sends hello, the current frame, then live frames', async () => {
  const liveFrame = (evs) => evs.slice(2).some((e) => e.type === 'frame');
  const events = await readEvents(`${base}/api/events?client=Living%20Room`, liveFrame, async () => {
    const state = await api('GET', '/api/state');
    assert.equal(state.body.displays.length, 1);
    assert.equal(state.body.displays[0].name, 'Living Room');
    await api('POST', '/api/show', { text: 'live' });
  });
  assert.equal(events[0].type, 'hello');
  assert.equal(events[1].type, 'frame');
  const live = events.slice(2).find((e) => e.type === 'frame');
  assert.ok(live.grid.some((r) => r.includes('LIVE')));
  await api('POST', '/api/clear');
});

test('static files are served and traversal is blocked', async () => {
  const admin = await fetch(`${base}/`);
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get('content-type'), /text\/html/);
  const display = await fetch(`${base}/display/`);
  assert.equal(display.status, 200);
  const evil = await fetch(`${base}/..%2f..%2fpackage.json`);
  assert.notEqual(evil.status, 200);
});
