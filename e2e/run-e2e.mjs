// Prueba de extremo a extremo: lanza la aplicación Electron real, recorre las pantallas,
// guarda datos, cierra y vuelve a abrir, y crea y restaura un respaldo cifrado.
// Uso: npm run test:e2e   (en Linux sin pantalla: xvfb-run -a npm run test:e2e)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recorrido } from './recorrido.mjs';
import { borrarTodo, parametrosYRespaldo, persistio } from './datos.mjs';
import { diagnosticoGuiado, diagnosticoPersistio } from './diagnostico.mjs';
import { planSalida } from './deudas.mjs';
import { diaADia } from './diaadia.mjs';

const require = createRequire(import.meta.url);
const { _electron: electron } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'finanzasos-e2e-'));
const userData = path.join(tmp, 'userdata');
const respaldo = path.join(tmp, 'respaldo.finanzasos');
const shots = path.join(root, 'e2e', 'screens');
fs.mkdirSync(shots, { recursive: true });

let lanzamientos = 0;
async function abrir() {
  const app = await electron.launch({
    executablePath: require('electron'),
    // Registro de red de Chromium: al final se comprueba que la app no intentó conectarse a ningún sitio.
    args: [path.join(root, 'out/main/index.js'), '--no-sandbox', `--log-net-log=${path.join(tmp, `red-${++lanzamientos}.json`)}`],
    env: { ...process.env, FINANZASOS_USER_DATA: userData },
  });
  // Los diálogos de archivo del sistema se sustituyen por una ruta fija.
  await app.evaluate(({ dialog }, ruta) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: ruta });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [ruta] });
  }, respaldo);
  const win = await app.firstWindow();
  await win.setViewportSize({ width: 1360, height: 880 });
  // Las pruebas ven todas las secciones abiertas (en uso normal, cada sección recuerda si la cerraste).
  await win.waitForLoadState('domcontentloaded');
  if (!(await win.evaluate(() => localStorage.getItem('finanzasos-detalle')))) {
    await win.evaluate(() => { localStorage.setItem('finanzasos-detalle', 'abierto'); localStorage.setItem('finanzasos-novedades', '9999'); });
    await win.reload();
  }
  return { app, win };
}

let failures = 0;
let app;
try {
  let win;
  ({ app, win } = await abrir());
  failures += await recorrido(win, { shots, prefijo: 'desktop' });
  failures += await diagnosticoGuiado(win, { shots, prefijo: 'desktop' });
  // Los diálogos de guardar escriben en la ruta fija del respaldo: se lee de ahí.
  failures += await planSalida(win, { shots, prefijo: 'desktop', leerDescarga: async (accion) => { await accion(); await win.waitForTimeout(500); return fs.readFileSync(respaldo, 'utf8'); } });
  failures += await diaADia(win, {
    shots,
    prefijo: 'desktop',
    // El diálogo de abrir devuelve siempre la misma ruta: se escribe ahí el CSV antes de elegirlo.
    abrirCsv: async (contenido, accion) => { fs.writeFileSync(respaldo, contenido); await accion(); },
    leerDescarga: async (accion) => { await accion(); await win.waitForTimeout(500); return fs.readFileSync(respaldo, 'utf8'); },
  });
  const io = { guardar: (accion) => accion(), abrir: (accion) => accion() };
  failures += await parametrosYRespaldo(win, io);
  const okArchivo = fs.existsSync(respaldo) && fs.readFileSync(respaldo).subarray(0, 6).toString() === 'FINOSR';
  console.log(`  ${okArchivo ? '✔' : '✘'} El respaldo se guardó cifrado en disco`);
  if (!okArchivo) failures++;
  await win.screenshot({ path: path.join(shots, 'desktop-04-parametros-editados.png') });

  const bloqueada = await win.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return false;
    } catch {
      return true;
    }
  });
  console.log(`  ${bloqueada ? '✔' : '✘'} La app de escritorio no puede conectarse a internet`);
  if (!bloqueada) failures++;

  console.log('▶ Cerrar y volver a abrir la app');
  await app.close();
  ({ app, win } = await abrir());
  failures += await persistio(win);
  failures += await diagnosticoPersistio(win, '$4,150.00'); // el celular bajó de $450 a $300 en el recorrido de gastos fijos
  const archivos = fs.readdirSync(path.join(userData, 'datos'));
  console.log(`  ${archivos.includes('finanzas.anterior.db') ? '✔' : '✘'} Se guardó una copia de la versión anterior de la base`);
  if (!archivos.includes('finanzas.anterior.db')) failures++;
  failures += await borrarTodo(win);
  await app.close();
  app = null;
  // example.com es la prueba deliberada de arriba (la bloquea la propia app antes de salir).
  const externas = new Set();
  for (const f of fs.readdirSync(tmp).filter((n) => n.startsWith('red-'))) {
    for (const m of fs.readFileSync(path.join(tmp, f), 'utf8').matchAll(/"url":"(https?:\/\/[^"\/]+)/g)) {
      if (!/^https?:\/\/(localhost|127\.0\.0\.1|example\.com)(:|$)/.test(m[1])) externas.add(m[1]);
    }
  }
  console.log(`  ${externas.size === 0 ? '✔' : '✘'} Ninguna conexión a internet en el registro de red${externas.size ? `: ${[...externas].join(', ')}` : ''}`);
  if (externas.size) failures++;
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await app?.close().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `\n✘ ${failures} verificación(es) fallaron` : '\n✔ Prueba de escritorio completa');
process.exit(failures ? 1 : 0);
