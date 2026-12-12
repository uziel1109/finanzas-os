// Políticas de seguridad de contenido (CSP) de cada plataforma, insertadas en index.html al compilar.
// Sin conexiones externas: la app funciona sin internet y no envía datos a ningún lado.
// (Cuando se agregue la IA opcional, connect-src incluirá solo https://api.anthropic.com.)
import type { Plugin } from 'vite';

export const DESKTOP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'";
// Web: SQLite en WebAssembly necesitará compilar wasm ('wasm-unsafe-eval'); el service worker permite abrirla sin conexión.
export const WEB_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self'; manifest-src 'self'; connect-src 'self'";

export function cspPlugin(csp: string): Plugin {
  return { name: 'finanzasos-csp', transformIndexHtml: (html) => html.replace('%FINANZASOS_CSP%', csp) };
}
