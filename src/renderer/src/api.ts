// Acceso a datos desde la interfaz, igual en escritorio y web.
import type { Consulta, Volcado } from '@shared/db/localdb';
import type { Fila, NuevaFila, Tabla } from '@shared/db/esquema';
import type { PeticionIa } from '@shared/ia/resumen';
import type { RespuestaIa } from '@shared/ia/cliente';

const invoke = (canal: string, ...args: unknown[]) => {
  if (!window.finanzasos) throw new Error('La app no terminó de iniciar.');
  return window.finanzasos.invoke(canal, ...args);
};

type Oyente = (t: Tabla | '*') => void;
const oyentes = new Set<Oyente>();
const avisar = (t: Tabla | '*') => oyentes.forEach((o) => o(t));

export const api = {
  plataforma: () => window.finanzasos?.platform ?? 'web',
  listar: <T extends Tabla>(t: T, q?: Consulta) => invoke('db:listar', t, q) as Promise<Fila<T>[]>,
  obtener: <T extends Tabla>(t: T, id: string) => invoke('db:obtener', t, id) as Promise<Fila<T> | null>,
  guardar: async <T extends Tabla>(t: T, fila: NuevaFila<T>) => {
    const r = (await invoke('db:guardar', t, fila)) as Fila<T>;
    avisar(t);
    return r;
  },
  guardarVarios: async <T extends Tabla>(t: T, filas: NuevaFila<T>[]) => {
    const r = (await invoke('db:guardarVarios', t, filas)) as Fila<T>[];
    avisar(t);
    return r;
  },
  borrar: async (t: Tabla, id: string) => {
    await invoke('db:borrar', t, id);
    avisar(t);
  },
  volcar: () => invoke('db:volcar') as Promise<Volcado>,
  restaurar: async (v: Volcado) => {
    await invoke('db:restaurar', v);
    avisar('*');
  },
  borrarTodo: async () => {
    await invoke('db:borrarTodo');
    avisar('*');
  },
  /** Asistente opcional con IA: la clave se guarda cifrada en el dispositivo y nunca vuelve a la interfaz. */
  ia: {
    estado: () => invoke('ia:estado') as Promise<{ configurada: boolean; cifradoDisponible: boolean }>,
    guardarClave: (clave: string) => invoke('ia:guardarClave', clave) as Promise<boolean>,
    borrarClave: () => invoke('ia:borrarClave') as Promise<boolean>,
    preguntar: (p: PeticionIa) => invoke('ia:preguntar', p) as Promise<RespuestaIa>,
  },
  /** Avisa cuando cambian los datos de una tabla ('*' = todas). */
  escuchar(o: Oyente) {
    oyentes.add(o);
    return () => void oyentes.delete(o);
  },
};

/** Mensaje legible de un error del puente (Electron antepone "Error invoking remote method…"). */
export function mensajeError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
