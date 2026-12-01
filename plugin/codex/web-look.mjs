// Only the Codex worker has this entry point on PATH. The worker measures the
// page and writes evidence with its own filesystem permissions.
import { createRequire } from 'node:module';
import { webLookCommand } from '../../packages/eyes/src/web-look-command.ts';
import { EyesError } from '../../packages/eyes/src/ios.ts';
import { SandboxError, lookAtWeb } from '../../packages/eyes/src/web.ts';

const { chromium } = createRequire(new URL('../../packages/eyes/package.json', import.meta.url))('playwright-core');
try {
  const result = await webLookCommand(process.argv.slice(2), async (address, options) => {
    const url = new URL(address);
    if (!['http:', 'https:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
      return lookAtWeb(address, options);
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    // URL.hostname includes IPv6 brackets; Chrome's proxy request contains ::1.
    const host = url.hostname === '[::1]' ? '::1' : url.hostname;
    const browser = await chromium.connect(process.env.SZ_WEB_LOOK_ENDPOINT, {
      exposeNetwork: host + ':' + port,
      timeout: 240_000,
    });
    try {
      return await lookAtWeb(address, { ...options, browser, before: async (page) => {
        if (/^(about:blank|chrome-error:)/.test(page.url())) throw new Error('Could not load the local product at ' + address);
      } });
    } finally {
      await browser.close();
    }
  });
  process.stdout.write(result + '\n', () => process.exit(0));
} catch (error) {
  const code = error instanceof SandboxError ? 3 : error instanceof EyesError ? 1 : 2;
  const reason = error.message.replaceAll(process.env.SZ_WEB_LOOK_ENDPOINT, 'the local capture VM');
  // A remote launch can fail after the WebSocket handshake. End the CLI so
  // the broker sees the disconnect and releases the disposable guest.
  process.stderr.write('sz-eyes: ' + reason + '\n', () => process.exit(code));
}
