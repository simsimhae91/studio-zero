import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

test('the Codex VM reaches an IPv6 loopback URL', {
  skip: !process.env.SZ_TEST_CODEX_WEB_VM && 'requires the local Tart web VM',
}, async (t) => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), 'sz-web-ipv6-')));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const server = createServer((_req, res) => res.end('<h1>IPv6 loopback</h1>'));
  server.listen(0, '::1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://[::1]:' + (server.address() as AddressInfo).port;
  const bridge = fileURLToPath(new URL('../../../plugin/codex/tools.mjs', import.meta.url));
  const call = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: {
    name: 'shell', arguments: { command: "sz-eyes web look '" + url + "' --json" },
  } };
  const output = await new Promise<string>((ok, fail) => {
    const child = execFile(process.execPath, [bridge, project, 'build', 'first-screen', 'build:first-screen'],
      { timeout: 300_000 }, (err, stdout) => err ? fail(err) : ok(stdout));
    child.stdin!.end(JSON.stringify(call) + '\n');
  });
  const { result } = JSON.parse(output);
  assert.equal(result.isError, false, result.content[0].text);
  assert.ok(JSON.parse(result.content[0].text).texts.includes('IPv6 loopback'));
});
