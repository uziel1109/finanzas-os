// Definición tipada de columnas: de aquí salen el SQL, la validación y los tipos de TypeScript de cada fila.

export type TipoColumna = 'texto' | 'opcion' | 'centavos' | 'entero' | 'real' | 'bool' | 'json' | 'dia' | 'mes';

export interface Columna<TS = unknown, R extends boolean = boolean> {
  tipo: TipoColumna;
  requerida: R;
  /** Valor para filas nuevas si no se da (solo en requeridas). */
  defecto?: TS;
  valores?: readonly string[];
  min?: number;
  max?: number;
  /** Tabla a la que apunta (id). Impide borrar filas referenciadas. */
  ref?: string;
  /** Solo para el tipo de TypeScript; no existe en tiempo de ejecución. */
  readonly __ts?: TS;
}

type Rango = { min?: number; max?: number };

export const col = {
  texto: (o: { defecto?: string } = {}): Columna<string, true> => ({ tipo: 'texto', requerida: true, ...o }),
  textoOpc: (): Columna<string, false> => ({ tipo: 'texto', requerida: false }),
  opcion: <V extends string>(valores: readonly V[], defecto?: V): Columna<V, true> => ({ tipo: 'opcion', requerida: true, valores, defecto }),
  opcionOpc: <V extends string>(valores: readonly V[]): Columna<V, false> => ({ tipo: 'opcion', requerida: false, valores }),
  centavos: (o: Rango & { defecto?: number } = {}): Columna<number, true> => ({ tipo: 'centavos', requerida: true, ...o }),
  centavosOpc: (o: Rango = {}): Columna<number, false> => ({ tipo: 'centavos', requerida: false, ...o }),
  entero: (o: Rango & { defecto?: number } = {}): Columna<number, true> => ({ tipo: 'entero', requerida: true, ...o }),
  enteroOpc: (o: Rango = {}): Columna<number, false> => ({ tipo: 'entero', requerida: false, ...o }),
  real: (o: Rango & { defecto?: number } = {}): Columna<number, true> => ({ tipo: 'real', requerida: true, ...o }),
  realOpc: (o: Rango = {}): Columna<number, false> => ({ tipo: 'real', requerida: false, ...o }),
  bool: (defecto: boolean): Columna<boolean, true> => ({ tipo: 'bool', requerida: true, defecto }),
  json: <T>(): Columna<T, true> => ({ tipo: 'json', requerida: true }),
  jsonOpc: <T>(): Columna<T, false> => ({ tipo: 'json', requerida: false }),
  dia: (): Columna<string, true> => ({ tipo: 'dia', requerida: true }),
  diaOpc: (): Columna<string, false> => ({ tipo: 'dia', requerida: false }),
  mes: (): Columna<string, true> => ({ tipo: 'mes', requerida: true }),
  mesOpc: (): Columna<string, false> => ({ tipo: 'mes', requerida: false }),
  ref: (tabla: string): Columna<string, true> => ({ tipo: 'texto', requerida: true, ref: tabla }),
  refOpc: (tabla: string): Columna<string, false> => ({ tipo: 'texto', requerida: false, ref: tabla }),
};

export interface DefTabla {
  columnas: Record<string, Columna>;
  /** El id lo da quien guarda (p. ej. el mes en fotos mensuales); si no, se genera un UUID. */
  idPropio?: boolean;
  /** Valida el id propio. */
  validarId?: (id: string) => boolean;
  indices?: string[];
}

type TSDe<C> = C extends Columna<infer T, boolean> ? T : never;
type Requeridas<C> = { [K in keyof C as C[K] extends Columna<unknown, true> ? K : never]: TSDe<C[K]> };
type Opcionales<C> = { [K in keyof C as C[K] extends Columna<unknown, true> ? never : K]: TSDe<C[K]> | null };

/** Fila tal como se lee de la base. */
export type FilaDe<D extends DefTabla> = { id: string; creado: string; actualizado: string } & Requeridas<D['columnas']> & Opcionales<D['columnas']>;

/** Lo que se manda a guardar: sin id crea; con id actualiza (combina con lo existente). */
export type NuevaFilaDe<D extends DefTabla> = { id?: string } & Partial<Requeridas<D['columnas']>> & Partial<Opcionales<D['columnas']>>;
