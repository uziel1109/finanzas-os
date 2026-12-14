// Actualizaciones de la versión web: registra el service worker, busca versión nueva al volver a la app
// (iOS muchas veces "despierta" la app en vez de reabrirla) y avisa cuando hay una lista para usar.

export const EVENTO_ACTUALIZACION = 'finanzasos-actualizacion';
let registro: ServiceWorkerRegistration | null = null;
let avisada = false;

function avisar() {
  if (avisada) return;
  avisada = true;
  window.dispatchEvent(new Event(EVENTO_ACTUALIZACION));
}

/** true si ya hay una versión nueva instalada esperando a que recargues. */
export const hayActualizacion = () => avisada;

export async function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const habiaVersion = !!navigator.serviceWorker.controller;
  try {
    registro = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  } catch {
    return;
  }
  // Cuando una versión nueva toma el control, la página que estás viendo es la vieja: se ofrece recargar.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habiaVersion) avisar();
  });
  const buscar = () => registro?.update().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') buscar();
  });
  window.addEventListener('online', buscar);
  setInterval(buscar, 30 * 60_000);
  buscar();
}

/** Busca una versión nueva ahora. "nueva": se instaló y hay que recargar; "al-dia": ya tienes la última. */
export async function buscarActualizacion(): Promise<'nueva' | 'al-dia' | 'sin-conexion' | 'no-disponible'> {
  if (!registro) return 'no-disponible';
  if (avisada) return 'nueva';
  try {
    await registro.update();
  } catch {
    return 'sin-conexion';
  }
  const instalando = registro.installing ?? registro.waiting;
  if (!instalando) return avisada ? 'nueva' : 'al-dia';
  await new Promise<void>((resolve) => {
    if (instalando.state === 'activated') return resolve();
    instalando.addEventListener('statechange', () => instalando.state === 'activated' && resolve());
    setTimeout(resolve, 20_000);
  });
  avisar();
  return 'nueva';
}

/** Versión del service worker que controla esta página (la que se abrirá sin conexión). */
export async function versionInstalada(): Promise<string | null> {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return null;
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), 2000);
    const oir = (e: MessageEvent) => {
      if (e.data?.tipo !== 'version') return;
      clearTimeout(t);
      navigator.serviceWorker.removeEventListener('message', oir);
      resolve(String(e.data.version));
    };
    navigator.serviceWorker.addEventListener('message', oir);
    sw.postMessage('version');
  });
}
