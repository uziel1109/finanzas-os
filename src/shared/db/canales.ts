// Canales de datos comunes: el proceso principal de Electron y el puente web exponen exactamente los mismos,
// así la interfaz no sabe (ni le importa) en qué plataforma corre.
import type { Consulta, LocalDB, Volcado } from './localdb';
import type { NuevaFila, Tabla } from './esquema';

export type Manejador = (...args: never[]) => unknown;

export function crearManejadores(db: LocalDB): Record<string, Manejador> {
  // Las escrituras esperan a que los datos queden guardados: si falla el disco, la interfaz se entera.
  const escritura =
    <A extends unknown[], R>(fn: (...a: A) => R) =>
    async (...a: A): Promise<R> => {
      const r = fn(...a);
      await db.esperarGuardado();
      return r;
    };
  return {
    'db:listar': (t: Tabla, q?: Consulta) => db.listar(t, q),
    'db:obtener': (t: Tabla, id: string) => db.obtener(t, id),
    'db:contar': (t: Tabla) => db.contar(t),
    'db:guardar': escritura((t: Tabla, fila: NuevaFila<Tabla>) => db.guardar(t, fila)),
    'db:guardarVarios': escritura((t: Tabla, filas: NuevaFila<Tabla>[]) => db.guardarVarios(t, filas)),
    'db:borrar': escritura((t: Tabla, id: string) => db.borrar(t, id)),
    'db:volcar': () => db.volcar(),
    'db:restaurar': escritura((v: Volcado) => db.restaurar(v)),
    'db:borrarTodo': escritura(() => db.borrarTodo()),
  };
}
