import os from 'node:os';
import path from 'node:path';

function defaultDataDir() {
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'ClatterBox');
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'clatterbox');
}

/** Runtime settings, all overridable with environment variables. */
export function loadRuntimeConfig(env = process.env) {
  const hostName = os.hostname().replace(/\.local$/, '');
  return {
    port: Number(env.CLATTERBOX_PORT) || 7676,
    host: env.CLATTERBOX_HOST || '0.0.0.0',
    name: env.CLATTERBOX_NAME || `ClatterBox on ${hostName}`,
    dataDir: env.CLATTERBOX_DATA_DIR || defaultDataDir(),
    bonjour: env.CLATTERBOX_BONJOUR !== '0',
  };
}

/** LAN IPv4 addresses, for printing "open http://x.x.x.x:port" at startup. */
export function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}
