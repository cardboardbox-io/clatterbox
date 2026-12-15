#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { loadRuntimeConfig, lanAddresses } from '../src/config.js';
import { Store } from '../src/store.js';
import { DisplayController } from '../src/controller.js';
import { createApp } from '../src/app.js';
import { advertise } from '../src/bonjour.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
const cfg = loadRuntimeConfig();

const store = new Store(path.join(cfg.dataDir, 'clatterbox.json'));
await store.load();

const address = lanAddresses()[0] || 'localhost';
const controller = new DisplayController(store, {
  idleText: `ADD MESSAGES AT\n${address}:${cfg.port}`,
});
const info = { name: cfg.name, version: pkg.version, api: 1 };
const server = createApp({ store, controller, publicDir: path.join(here, '..', 'public'), info });

let stopBonjour = () => {};

server.listen(cfg.port, cfg.host, () => {
  console.log(`ClatterBox server ${pkg.version} "${cfg.name}"`);
  console.log(`  Data:    ${store.file}`);
  for (const ip of lanAddresses()) {
    console.log(`  Admin:   http://${ip}:${cfg.port}/`);
    console.log(`  Display: http://${ip}:${cfg.port}/display/`);
  }
  controller.start();
  if (cfg.bonjour) {
    stopBonjour = advertise({ name: cfg.name, port: cfg.port, txt: { path: '/', api: 1, version: pkg.version } });
  }
});

server.on('error', (err) => {
  console.error(`Could not start server: ${err.message}`);
  process.exit(1);
});

function shutdown() {
  stopBonjour();
  controller.stop();
  server.closeClients();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
