// Compilación de la versión web instalable (PWA) para iPhone, iPad y navegadores.
import fs from 'node:fs';
import path, { resolve } from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';
import { cspPlugin, WEB_CSP } from './build/csp';
import { idCompilacion } from './build/version';

const BUILD = idCompilacion();

/**
 * Cada publicación lleva su propio service worker: con el identificador de la compilación y la lista de todos sus
 * archivos. Así el navegador detecta que hay versión nueva, la descarga completa y la app avisa para actualizar.
 */
function serviceWorkerPorVersion(): Plugin {
  return {
    name: 'finanzasos-sw',
    apply: 'build',
    closeBundle() {
      const dist = resolve('dist-web');
      const sw = path.join(dist, 'sw.js');
      const archivos = fs
        .readdirSync(path.join(dist, 'assets'))
        .filter((f) => !f.endsWith('.map'))
        .map((f) => `./assets/${f}`);
      const texto = fs
        .readFileSync(sw, 'utf8')
        .replace("'__BUILD__'", JSON.stringify(BUILD))
        .replace('[/* __ARCHIVOS__ */]', JSON.stringify(archivos));
      if (texto.includes('__BUILD__') || texto.includes('__ARCHIVOS__')) throw new Error('No se pudo preparar sw.js');
      fs.writeFileSync(sw, texto);
    },
  };
}

export default defineConfig({
  root: 'src/renderer',
  base: './',
  publicDir: 'public',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PLATFORM__: JSON.stringify('web'), __BUILD_ID__: JSON.stringify(BUILD) },
  resolve: { alias: { '@shared': resolve('src/shared'), '@renderer': resolve('src/renderer/src') } },
  plugins: [react(), cspPlugin(WEB_CSP), serviceWorkerPorVersion()],
  build: { outDir: resolve('dist-web'), emptyOutDir: true, target: 'safari16' },
});
