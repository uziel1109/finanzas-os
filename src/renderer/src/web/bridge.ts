// Puente de la versión web (iPad/navegador): los mismos canales que el proceso principal de Electron,
// con la base SQLite guardada en IndexedDB de este dispositivo. Nada sale de él.
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { LocalDB } from '@shared/db/localdb';
import { crearManejadores } from '@shared/db/canales';
import { idbGuardar, idbLeer } from './idb';

export class OtraPestanaAbierta extends Error {}

/** Una sola pestaña a la vez: dos copias de la base en memoria se pisarían los cambios. */
async function bloquearPestana(): Promise<void> {
  if (!navigator.locks) return;
  // Al recargar, la página anterior suelta el candado un instante después: se reintenta brevemente.
  for (let intento = 0; intento < 8; intento++) {
    const obtenido = await new Promise<boolean>((resolve, reject) => {
      navigator.locks
        .request('finanzasos-datos', { ifAvailable: true }, (lock) => {
          if (!lock) {
            resolve(false);
            return undefined;
          }
          resolve(true);
          return new Promise<void>(() => {}); // se conserva mientras la pestaña esté abierta
        })
        .catch(reject);
    });
    if (obtenido) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new OtraPestanaAbierta('FINANZAS OS ya está abierta en otra pestaña o ventana. Ciérrala y recarga esta.');
}

export async function crearPuenteWeb() {
  await bloquearPestana();
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const inicial = (await idbLeer<Uint8Array>('base')) ?? null;
  const db = new LocalDB(SQL, inicial, async (bytes) => {
    await idbGuardar('base', bytes.slice());
  });
  await db.esperarGuardado();
  // Pide al navegador que no borre los datos por falta de espacio (en iPad, instala la app en la pantalla de inicio).
  navigator.storage?.persist?.().catch(() => {});
  const manejadores: Record<string, (...a: never[]) => unknown> = {
    ...crearManejadores(db),
    'ia:estado': () => import('./iaWeb').then((m) => m.estadoIa()),
    'ia:guardarClave': (clave: string) => import('./iaWeb').then((m) => m.guardarClaveIa(clave)),
    'ia:borrarClave': () => import('./iaWeb').then((m) => m.borrarClaveIa()),
    'ia:preguntar': (p: unknown) => import('./iaWeb').then((m) => m.preguntarIa(p)),
  };
  return {
    platform: 'web' as const,
    async invoke(canal: string, ...args: unknown[]) {
      const fn = manejadores[canal] as ((...a: unknown[]) => unknown) | undefined;
      if (!fn) throw new Error(`Canal no disponible en la versión web: ${canal}`);
      // Copia como en el IPC de Electron: la interfaz nunca comparte objetos con la base.
      return structuredClone(await fn(...structuredClone(args)));
    },
  };
}
