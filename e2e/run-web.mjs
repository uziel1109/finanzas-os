// Prueba E2E de la versión web (PWA) emulando un iPad.
// Uso: npm run test:web       (BROWSER=webkit para usar el motor de Safari)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recorrido } from './recorrido.mjs';

const require = createRequire(import.meta.url);
const pw = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist-web');
const shots = path.join(root, 'e2e', 'screens');
fs.mkdirSync(shots, { recursive: true });
const browserName = process.env.BROWSER ?? 'chromium';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json' };
// Se sirve bajo /finanzas-os/ como en GitHub Pages.
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/finanzas-os/, ''));
  let f = path.join(dist, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dist) || !fs.existsSync(f)) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}/finanzas-os/`;

const browser = await pw[browserName].launch();
let failures = 0;
try {
  for (const nombre of ['iPad Pro 11 landscape', 'iPad Mini']) {
    const device = pw.devices[nombre];
    const context = await browser.newContext({ ...device, serviceWorkers: 'allow' });
    const page = await context.newPage();
    console.log(`\n▶▶ Versión web en ${browserName}, ${nombre} (${device.viewport.width}×${device.viewport.height})`);
    await page.goto(base);
    failures += await recorrido(page, { shots, prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}` });

    console.log('▶ Funciona sin conexión (service worker)');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    const ok = await page.waitForSelector('[data-testid=escalera]', { timeout: 10000 }).then(() => true, () => false);
    console.log(`  ${ok ? '✔' : '✘'} La app abre sin conexión`);
    if (!ok) failures++;
    await context.close();
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `\n✘ ${failures} verificación(es) fallaron` : '\n✔ Prueba web completa');
process.exit(failures ? 1 : 0);
