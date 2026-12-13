// Envoltorio mínimo de IndexedDB para la versión web (iPad).
const NOMBRE = 'finanzasos';
const VERSION = 1;
let abierta: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  abierta ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return abierta;
}

function tx<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return abrir().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = db.transaction('kv', modo);
        const r = fn(t.objectStore('kv'));
        t.oncomplete = () => resolve(r ? r.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new Error('No se pudo guardar (¿almacenamiento lleno?).'));
      }),
  );
}

export const idbLeer = <T,>(clave: string) => tx<T>('readonly', (s) => s.get(clave) as IDBRequest<T>);
export const idbGuardar = (clave: string, valor: unknown) => tx('readwrite', (s) => void s.put(valor, clave));
export const idbBorrar = (clave: string) => tx('readwrite', (s) => void s.delete(clave));
