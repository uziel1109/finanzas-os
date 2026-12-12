// Prueba de extremo a extremo: lanza la aplicación Electron real y recorre las pantallas.
// Uso: npm run test:e2e   (en Linux sin pantalla: xvfb-run -a npm run test:e2e)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recorrido } from './recorrido.mjs';

const require = createRequire(import.meta.url);
const { _electron: electron } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'finanzasos-e2e-'));
const shots = path.join(root, 'e2e', 'screens');
fs.mkdirSync(shots, { recursive: true });

const app = await electron.launch({
  executablePath: require('electron'),
  args: [path.join(root, 'out/main/index.js'), '--no-sandbox'],
  env: { ...process.env, FINANZASOS_USER_DATA: userData },
});
let failures = 0;
try {
  const win = await app.firstWindow();
  await win.setViewportSize({ width: 1360, height: 880 });
  failures = await recorrido(win, { shots, prefijo: 'desktop' });
  const blocked = await win.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return false;
    } catch {
      return true;
    }
  });
  console.log(`  ${blocked ? '✔' : '✘'} La app de escritorio no puede conectarse a internet`);
  if (!blocked) failures++;
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await app.close();
  fs.rmSync(userData, { recursive: true, force: true });
}
console.log(failures ? `\n✘ ${failures} verificación(es) fallaron` : '\n✔ Prueba de escritorio completa');
process.exit(failures ? 1 : 0);
