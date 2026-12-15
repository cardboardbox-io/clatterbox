// Admin page for the ClatterBox server. Plain DOM, no framework.
const $ = (sel) => document.querySelector(sel);
let state = null;

async function api(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function toast(text, isError = false) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.classList.add('visible');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('visible'), 2200);
}

async function run(fn) {
  try { return await fn(); } catch (err) { toast(err.message, true); }
}

function renderGrid(el, grid, cols, overflow = false) {
  el.style.setProperty('--cols', cols);
  el.classList.toggle('overflow', overflow);
  el.replaceChildren(...grid.join('').split('').map((ch) => {
    const tile = document.createElement('div');
    tile.textContent = ch.trim();
    return tile;
  }));
}

function renderFrame(frame) {
  if (!frame) return;
  renderGrid($('#now-board'), frame.grid, frame.cols);
  const pill = $('#now-source');
  const labels = { playlist: 'Playlist', override: 'Live message', idle: 'Playlist empty' };
  pill.textContent = frame.paused ? `${labels[frame.source]} · paused` : labels[frame.source];
  pill.className = `pill ${frame.source === 'override' ? 'override' : ''} ${frame.paused ? 'paused' : ''}`;
  $('#clear-btn').hidden = frame.source !== 'override';
  const pauseBtn = $('#pause-btn');
  pauseBtn.dataset.action = frame.paused ? 'resume' : 'pause';
  pauseBtn.textContent = frame.paused ? '▶ Resume' : '❚❚ Pause';
  document.querySelectorAll('.message').forEach((li) => {
    li.classList.toggle('current', li.dataset.id === frame.messageId);
  });
}

function messageItem(msg, index, total) {
  const li = document.createElement('li');
  li.className = `message ${msg.enabled ? '' : 'disabled'}`;
  li.dataset.id = msg.id;

  const text = document.createElement('textarea');
  text.rows = Math.max(2, msg.text.split('\n').length);
  text.value = msg.text;
  text.addEventListener('change', () => run(async () => {
    await api('PUT', `/messages/${msg.id}`, { text: text.value });
    toast('Saved');
  }));

  const tools = document.createElement('div');
  tools.className = 'tools';

  const enabled = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = msg.enabled;
  box.addEventListener('change', () => run(() => api('PUT', `/messages/${msg.id}`, { enabled: box.checked })));
  enabled.append(box, 'Show');

  const move = (delta) => run(() => {
    const ids = state.messages.map((m) => m.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + delta, 0, id);
    return api('PUT', '/messages/order', { ids });
  });

  const btn = (label, title, onClick, cls = 'icon') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };

  const up = btn('↑', 'Move up', () => move(-1));
  up.disabled = index === 0;
  const down = btn('↓', 'Move down', () => move(1));
  down.disabled = index === total - 1;
  const del = btn('Delete', 'Delete message', () => {
    if (confirm('Delete this message?')) run(() => api('DELETE', `/messages/${msg.id}`));
  }, 'icon danger');

  tools.append(enabled, up, down, del);
  li.append(text, tools);
  return li;
}

function render() {
  $('#server-name').textContent = `${state.server.name} · v${state.server.version}`;

  // Don't clobber a message the user is typing in.
  const editing = document.activeElement?.closest?.('.message');
  if (!editing) {
    const list = $('#messages');
    list.replaceChildren(...state.messages.map((m, i) => messageItem(m, i, state.messages.length)));
  }

  const form = $('#config-form');
  for (const key of ['cols', 'rows', 'intervalSec']) {
    const input = form.elements[key];
    if (document.activeElement !== input) input.value = state.config[key];
    [input.min, input.max] = state.limits[key];
  }

  const displays = $('#displays');
  if (!state.displays.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'No displays connected. Open the ClatterBox app on your Apple TV.';
    displays.replaceChildren(li);
  } else {
    displays.replaceChildren(...state.displays.map((d) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = d.name;
      const meta = document.createElement('span');
      meta.className = 'muted';
      meta.textContent = `${d.address} · since ${new Date(d.connectedAt).toLocaleTimeString()}`;
      li.append(name, meta);
      return li;
    }));
  }
  renderFrame(state.frame);
}

async function refresh() {
  state = await api('GET', '/state');
  render();
}

// Live updates: frames re-render the preview; `state` hints mean refetch.
function listen() {
  const events = new EventSource('/api/events?role=admin&client=admin');
  events.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'frame' && state) { state.frame = msg; renderFrame(msg); }
    if (msg.type === 'state') run(refresh);
  };
  events.onopen = () => run(refresh);
}

document.querySelectorAll('[data-action]').forEach((b) => {
  b.addEventListener('click', () => run(() => api('POST', `/${b.dataset.action}`)));
});

$('#show-form').addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    await api('POST', '/show', { text: $('#show-text').value, durationSec: Number($('#show-duration').value) });
    toast('Sent to displays');
  });
});

let previewTimer;
$('#show-text').addEventListener('input', () => {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => run(async () => {
    const text = $('#show-text').value;
    if (!text.trim()) return $('#show-preview').replaceChildren();
    const p = await api('POST', '/preview', { text });
    renderGrid($('#show-preview'), p.grid, p.cols, p.overflow);
  }), 200);
});

$('#add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    await api('POST', '/messages', { text: $('#add-text').value });
    $('#add-text').value = '';
    toast('Added');
  });
});

$('#config-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target.elements;
  run(async () => {
    await api('PUT', '/config', {
      cols: Number(f.cols.value), rows: Number(f.rows.value), intervalSec: Number(f.intervalSec.value),
    });
    toast('Settings saved');
  });
});

listen();
