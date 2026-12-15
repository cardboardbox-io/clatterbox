import { spawn } from 'node:child_process';

export const SERVICE_TYPE = '_clatterbox._tcp';

/**
 * Advertise the server on the local network so Apple TVs find it automatically
 * (the same zero-config discovery Plex uses). Uses the OS's own tools:
 * `dns-sd` on macOS (built in), `avahi-publish-service` on Linux.
 * @returns {() => void} stop function
 */
export function advertise({ name, port, txt = {} }) {
  const txtArgs = Object.entries(txt).map(([k, v]) => `${k}=${v}`);
  let cmd;
  let args;
  if (process.platform === 'darwin') {
    cmd = 'dns-sd';
    args = ['-R', name, SERVICE_TYPE, 'local', String(port), ...txtArgs];
  } else if (process.platform === 'linux') {
    cmd = 'avahi-publish-service';
    args = [name, SERVICE_TYPE, String(port), ...txtArgs];
  } else {
    console.warn('[bonjour] Discovery not supported on this platform; enter the server address manually.');
    return () => {};
  }

  let child;
  let stopped = false;
  try {
    child = spawn(cmd, args, { stdio: 'ignore' });
  } catch (err) {
    console.warn(`[bonjour] Could not start ${cmd}: ${err.message}`);
    return () => {};
  }
  child.on('error', (err) => {
    console.warn(`[bonjour] ${cmd} unavailable (${err.code || err.message}); enter the server address manually on the Apple TV.`);
  });
  child.on('exit', (code) => {
    if (!stopped) console.warn(`[bonjour] ${cmd} exited (${code}); network discovery is off.`);
  });
  child.on('spawn', () => {
    console.log(`[bonjour] Advertising "${name}" as ${SERVICE_TYPE} on port ${port}`);
  });

  return () => {
    stopped = true;
    if (child && child.exitCode === null) child.kill();
  };
}
