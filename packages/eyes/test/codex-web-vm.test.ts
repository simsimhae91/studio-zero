import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';

// Reject an unscoped connection before allocating or accessing a VM.
test('the browser VM accepts only its worker capability and one loopback target', async () => {
  const module = new URL('../../../plugin/codex/web-vm.mjs', import.meta.url).href;
  const { workerBrowser } = await import(module);
  const broker = await workerBrowser(process.cwd());
  try {
    const url = new URL(broker.endpoint);
    url.protocol = 'http:';
    for (const [path, target, origin] of [
      ['/wrong-worker', '127.0.0.1:8080', ''],
      [url.pathname, '*', ''],
      [url.pathname, 'localhost:70000', ''],
      [url.pathname, 'localhost:8080', 'http://localhost:8080'],
    ] as const) {
      const status = await new Promise<number | undefined>((ok, fail) => {
        const req = request(new URL(path, url), {
          headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': 'AAECAwQFBgcICQoLDA0ODw==',
            'X-Playwright-Proxy': target, ...(origin && { Origin: origin }) },
        }, res => { res.resume(); ok(res.statusCode); });
        req.on('error', fail);
        req.end();
      });
      assert.equal(status, 403);
    }
  } finally {
    await broker.close();
  }
});
