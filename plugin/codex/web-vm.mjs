// The worker connects to one disposable guest. Host code never fetches the
// product URL or opens worker-supplied paths. Page traffic and PNG writes are
// performed by Playwright's client inside the calling role's sandbox.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(new URL('../../packages/eyes/package.json', import.meta.url));
const playwright = dirname(require.resolve('playwright-core/package.json'));

export async function workerBrowser(cwd) {
  const path = '/' + randomBytes(32).toString('hex');
  const jobs = new Map();
  const server = createServer((_req, res) => res.writeHead(404).end());
  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    const key = request.headers['sec-websocket-key'];
    const target = request.headers['x-playwright-proxy'];
    if (request.method !== 'GET' || request.url !== path || request.headers.origin ||
        request.headers.upgrade?.toLowerCase() !== 'websocket' ||
        !/^[A-Za-z0-9+/]{22}==$/.test(key ?? '') ||
        !/^(127\.0\.0\.1|localhost|\[::1\]):[1-9]\d{0,4}$/.test(target ?? '') ||
        Number(target.slice(target.lastIndexOf(':') + 1)) > 65535) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const configured = join(homedir(), '.config/sz/electron-vm');
    if (!existsSync(join(configured, 'vms/sz-web-base/config.json'))) {
      socket.end('HTTP/1.1 503 Run plugin/codex/prepare-web-vm.py first\r\nConnection: close\r\n\r\n');
      return;
    }
    try {
      const home = realpathSync(configured);
      if ([home, configured, homedir()].some(dir => cwd === dir || dir.startsWith(cwd + sep)) || cwd.startsWith(home + sep))
        throw new Error('Choose a project outside the VM store and user home configuration');
      const child = spawn('/usr/bin/python3', ['-B', join(here, 'web-guest.py'), home, playwright], {
        cwd: here, env: { HOME: homedir(), PATH: '/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let diagnostic = '';
      let upgraded = false;
      child.stderr.on('data', data => { diagnostic = (diagnostic + data).slice(-2048); });
      const stop = () => { if (!child.killed && child.exitCode === null) child.kill('SIGTERM'); };
      const done = new Promise(resolve => child.once('close', () => {
        if (!socket.destroyed && !upgraded) {
          const message = diagnostic.replace(/[^\x20-\x7e]+/g, ' ').slice(-450);
          socket.end('HTTP/1.1 502 Local VM failed\r\nConnection: close\r\n\r\n' + message);
        } else socket.end();
        jobs.delete(child);
        resolve();
      }));
      jobs.set(child, { stop, done });
      child.on('error', error => { diagnostic = error.message; });
      child.stdin.on('error', () => {});
      socket.once('close', stop);
      // Rebuild the handshake so no worker-supplied launch options, paths or
      // other modes reach the guest server. It accepts just this one client.
      child.stdin.write('GET / HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ' + key + '\r\n' +
        'X-Playwright-Browser: chromium\r\nX-Playwright-Proxy: ' + target + '\r\nX-Playwright-Launch-Options: {"channel":"chrome","headless":true}\r\n\r\n');
      if (head.length) child.stdin.write(head);
      socket.pipe(child.stdin);
      child.stdout.once('data', () => { upgraded = true; });
      child.stdout.pipe(socket, { end: false });
    } catch (error) {
      socket.end('HTTP/1.1 503 Local VM unavailable\r\nConnection: close\r\n\r\n' + error.message);
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    endpoint: 'ws://127.0.0.1:' + server.address().port + path,
    async close() {
      server.close();
      server.closeAllConnections();
      for (const job of jobs.values()) job.stop();
      await Promise.all([...jobs.values()].map(job => job.done));
    },
  };
}
