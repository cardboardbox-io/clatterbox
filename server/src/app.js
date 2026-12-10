import http from 'node:http';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { layoutText } from './layout.js';
import { ValidationError, NotFoundError, LIMITS } from './store.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

const HEARTBEAT_MS = 15000;
const MAX_BODY = 64 * 1024;

function sendJSON(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

async function readJSON(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ValidationError('Request body too large');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('Invalid JSON body');
  }
}

/**
 * Builds the HTTP server: REST API, SSE event stream, admin UI and web display.
 * @param {{ store, controller, publicDir: string, info: { name: string, version: string } }} opts
 */
export function createApp({ store, controller, publicDir, info }) {
  const clients = new Map(); // id -> { res, meta }
  const root = path.resolve(publicDir);

  function broadcast(event) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const { res } of clients.values()) res.write(payload);
  }

  // Tell admin pages to refetch state (messages, settings, connected displays).
  const notifyState = () => broadcast({ type: 'state' });

  controller.on('frame', (frame) => broadcast(frame));

  function displays() {
    return [...clients.values()]
      .filter(({ meta }) => meta.role === 'display')
      .map(({ meta }) => meta);
  }

  function state() {
    return {
      server: info,
      config: store.config,
      limits: LIMITS,
      messages: store.messages,
      frame: controller.frame,
      paused: controller.paused,
      override: controller.override,
      displays: displays(),
    };
  }

  function openEventStream(req, res, url) {
    const id = randomUUID();
    const role = url.searchParams.get('role') === 'admin' ? 'admin' : 'display';
    const meta = {
      id,
      role,
      name: (url.searchParams.get('client') || 'Unknown display').slice(0, 80),
      address: req.socket.remoteAddress?.replace(/^::ffff:/, '') ?? '',
      connectedAt: new Date().toISOString(),
    };
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.socket?.setNoDelay(true);
    // Clients rely on one JSON object per `data:` line (tvOS's line reader drops blank lines).
    res.write('retry: 3000\n\n');
    res.write(`data: ${JSON.stringify({ type: 'hello', server: info, clientId: id })}\n\n`);
    if (controller.frame) res.write(`data: ${JSON.stringify(controller.frame)}\n\n`);

    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    clients.set(id, { res, meta });
    if (role === 'display') notifyState();

    req.on('close', () => {
      clearInterval(heartbeat);
      clients.delete(id);
      if (role === 'display') notifyState();
    });
  }

  async function serveStatic(res, pathname) {
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(root, '.' + rel);
    if (file !== root && !file.startsWith(root + path.sep)) {
      return sendJSON(res, 403, { error: 'Forbidden' });
    }
    try {
      const stat = await fs.stat(file);
      if (stat.isDirectory()) {
        res.writeHead(301, { Location: pathname + '/' });
        return res.end();
      }
      const data = await fs.readFile(file);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    } catch {
      sendJSON(res, 404, { error: 'Not found' });
    }
  }

  // [method, pattern, handler(req, res, params, url)]
  const routes = [
    ['GET', /^\/api\/health$/, (req, res) => sendJSON(res, 200, { ok: true, ...info })],
    ['GET', /^\/api\/state$/, (req, res) => sendJSON(res, 200, state())],
    ['GET', /^\/api\/events$/, (req, res, p, url) => openEventStream(req, res, url)],

    ['PUT', /^\/api\/config$/, async (req, res) => {
      const config = await store.updateConfig(await readJSON(req));
      controller.refresh();
      notifyState();
      sendJSON(res, 200, config);
    }],

    ['GET', /^\/api\/messages$/, (req, res) => sendJSON(res, 200, store.messages)],
    ['POST', /^\/api\/messages$/, async (req, res) => {
      const msg = await store.addMessage(await readJSON(req));
      controller.refresh();
      notifyState();
      sendJSON(res, 201, msg);
    }],
    ['PUT', /^\/api\/messages\/order$/, async (req, res) => {
      const { ids } = await readJSON(req);
      const messages = await store.reorder(ids);
      controller.refresh();
      notifyState();
      sendJSON(res, 200, messages);
    }],
    ['PUT', /^\/api\/messages\/([\w-]+)$/, async (req, res, [id]) => {
      const msg = await store.updateMessage(id, await readJSON(req));
      controller.refresh();
      notifyState();
      sendJSON(res, 200, msg);
    }],
    ['DELETE', /^\/api\/messages\/([\w-]+)$/, async (req, res, [id]) => {
      await store.deleteMessage(id);
      controller.refresh();
      notifyState();
      sendJSON(res, 200, { ok: true });
    }],

    ['POST', /^\/api\/preview$/, async (req, res) => {
      const { text = '' } = await readJSON(req);
      if (typeof text !== 'string') throw new ValidationError('text must be a string');
      const { cols, rows } = store.config;
      sendJSON(res, 200, { cols, rows, ...layoutText(text, cols, rows) });
    }],

    ['POST', /^\/api\/show$/, async (req, res) => {
      const { text, durationSec = 0 } = await readJSON(req);
      if (typeof text !== 'string' || !text.trim()) throw new ValidationError('text is required');
      if (!(Number(durationSec) >= 0)) throw new ValidationError('durationSec must be >= 0');
      controller.show(text.slice(0, 2000), Number(durationSec));
      notifyState();
      sendJSON(res, 200, controller.frame);
    }],
    ['POST', /^\/api\/(next|prev|pause|resume|clear)$/, (req, res, [action]) => {
      const fn = { next: 'next', prev: 'prev', pause: 'pause', resume: 'resume', clear: 'clearOverride' }[action];
      controller[fn]();
      notifyState();
      sendJSON(res, 200, controller.frame);
    }],
  ];

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        for (const [method, pattern, handler] of routes) {
          const match = url.pathname.match(pattern);
          if (match && req.method === method) {
            return await handler(req, res, match.slice(1), url);
          }
        }
        return sendJSON(res, 404, { error: 'Not found' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return sendJSON(res, 405, { error: 'Method not allowed' });
      }
      return await serveStatic(res, url.pathname);
    } catch (err) {
      const status = err instanceof ValidationError || err instanceof NotFoundError ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) sendJSON(res, status, { error: status === 500 ? 'Internal error' : err.message });
      else res.end();
    }
  });

  server.closeClients = () => {
    for (const { res } of clients.values()) res.end();
    clients.clear();
  };

  return server;
}
