// Prueba E2E de la versión web (PWA) emulando un iPad.
// Uso: npm run test:web       (BROWSER=webkit para usar el motor de Safari)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { irA, recorrido } from './recorrido.mjs';
import { borrarTodo, parametrosYRespaldo, persistio } from './datos.mjs';
import { diagnosticoGuiado, diagnosticoPersistio } from './diagnostico.mjs';
import { planSalida } from './deudas.mjs';
import { diaADia, visitarSecciones } from './diaadia.mjs';

const require = createRequire(import.meta.url);
const pw = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist-web');
const shots = path.join(root, 'e2e', 'screens');
fs.mkdirSync(shots, { recursive: true });
const browserName = process.env.BROWSER ?? 'chromium';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json' };
// Se sirve bajo /finanzas-os/ como en GitHub Pages.
// Para probar las actualizaciones: con `publicacion` distinta, el service worker cambia como en una publicación nueva.
let publicacion = '';
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/finanzas-os/, ''));
  let f = path.join(dist, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dist) || !fs.existsSync(f)) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  if (publicacion && f.endsWith('sw.js')) return res.end(fs.readFileSync(f, 'utf8').replace(/const VERSION = "([^"]*)";/, `const VERSION = "$1${publicacion}";`));
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}/finanzas-os/`;

const browser = await pw[browserName].launch();
let failures = 0;
const check = (c, m) => {
  console.log(`  ${c ? '✔' : '✘'} ${m}`);
  if (!c) failures++;
};
try {
  for (const nombre of ['iPad Pro 11 landscape', 'iPad Mini', 'iPhone 13', 'iPhone SE']) {
    const device = pw.devices[nombre];
    const context = await browser.newContext({ ...device, serviceWorkers: 'allow' });
    const page = await context.newPage();
    console.log(`\n▶▶ Versión web en ${browserName}, ${nombre} (${device.viewport.width}×${device.viewport.height})`);
    await page.goto(base);
    const chico = nombre === 'iPhone SE';
    if (!chico) failures += await recorrido(page, { shots, prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}` });
    else await page.waitForSelector('[data-testid=escalera]', { timeout: 20000 });
    // El diagnóstico se recorre en todos los tamaños (en iPad Mini y iPhone, con la barra inferior y "Más").
    failures += await diagnosticoGuiado(page, { shots, prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}` });
    if (!chico) failures += await planSalida(page, {
      shots,
      prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}`,
      leerDescarga: async (accion) => {
        const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
        return fs.readFileSync(await d.path(), 'utf8');
      },
    });
    const prefijo = `web-${nombre.replace(/\s+/g, '-').toLowerCase()}`;
    if (nombre === 'iPad Pro 11 landscape') {
      failures += await diaADia(page, {
        shots,
        prefijo,
        abrirCsv: async (contenido, accion) => {
          const [fc] = await Promise.all([page.waitForEvent('filechooser'), accion()]);
          await fc.setFiles({ name: 'estado.csv', mimeType: 'text/csv', buffer: Buffer.from(contenido) });
        },
        leerDescarga: async (accion) => {
          const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
          return fs.readFileSync(await d.path(), 'utf8');
        },
      });
    } else {
      failures += await visitarSecciones(page, { shots, prefijo });
    }
    if (nombre === 'iPad Pro 11 landscape') {
      const ruta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'finanzasos-web-')), 'respaldo.finanzasos');
      const io = {
        guardar: async (accion) => {
          const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
          await d.saveAs(ruta);
        },
        abrir: async (accion) => {
          const [fc] = await Promise.all([page.waitForEvent('filechooser'), accion()]);
          await fc.setFiles(ruta);
        },
      };
      failures += await parametrosYRespaldo(page, io);
      console.log('▶ Recargar la página');
      await page.reload();
      failures += await persistio(page);
      failures += await diagnosticoPersistio(page, '$4,150.00'); // el celular bajó de $450 a $300 en el recorrido de gastos fijos
      console.log('▶ Una segunda pestaña no puede abrir los mismos datos');
      const otra = await context.newPage();
      await otra.goto(base);
      const msg = await otra.waitForSelector('text=ya está abierta en otra pestaña', { timeout: 15000 }).then(() => true, () => false);
      check(msg, 'La segunda pestaña avisa que la app ya está abierta');
      await otra.close();
      failures += await borrarTodo(page);
    }
    await context.close();
  }

  console.log('\n▶ La app instalada se actualiza cuando hay una publicación nueva');
  {
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'allow' });
    const p = await ctx.newPage();
    await p.goto(base);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForSelector('[data-testid=escalera]');
    check(await p.evaluate(() => !!navigator.serviceWorker.controller), 'El service worker controla la app instalada');
    publicacion = ' · nueva';
    await irA(p, 'datos');
    await p.click('[data-testid=buscar-actualizacion]');
    const aviso = await p.waitForSelector('[data-testid=aviso-version]', { timeout: 30000 }).then(() => true, () => false);
    check(aviso, 'Detecta la versión nueva y ofrece "Actualizar"');
    if (aviso) {
      await p.click('[data-testid=actualizar-app]');
      await p.waitForSelector('[data-testid=escalera]', { timeout: 20000 });
      await irA(p, 'datos');
      const v = await p.evaluate(() => new Promise((r) => {
        navigator.serviceWorker.addEventListener('message', (e) => e.data?.tipo === 'version' && r(e.data.version));
        navigator.serviceWorker.controller?.postMessage('version');
        setTimeout(() => r(null), 3000);
      }));
      check(typeof v === 'string' && v.endsWith(' · nueva'), `Después de actualizar corre la versión nueva (${v})`);
    }
    publicacion = '';
    await ctx.close();
  }

  console.log('\n▶ Funciona sin conexión (service worker)');
  const context = await browser.newContext({ ...pw.devices['iPad Pro 11 landscape'], serviceWorkers: 'allow' });
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(base); // ya controlada por el service worker: guarda la página y sus archivos
  await page.waitForSelector('[data-testid=escalera]');
  await page.close(); // libera el candado de pestaña única
  // Corte real: se apaga el servidor. La simulación de red de Playwright en WebKit también
  // bloquea lo que responde el service worker, así que no sirve para esta prueba.
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  const off = await context.newPage();
  let err = '';
  const ok = await off
    .goto(base)
    .then(() => off.waitForSelector('[data-testid=escalera]', { timeout: 15000 }))
    .then(() => true)
    .catch((e) => ((err = e.message.split('\n')[0]), false));
  check(ok, `La app abre sin conexión${err ? `: ${err}` : ''}`);
  await context.close();
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await browser.close();
  if (server.listening) server.close();
}
console.log(failures ? `\n✘ ${failures} verificación(es) fallaron` : '\n✔ Prueba web completa');
process.exit(failures ? 1 : 0);
