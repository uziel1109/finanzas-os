// Base de datos local: SQLite en WebAssembly (sql.js), igual en escritorio y en la versión web.
// Solo cambia dónde se guardan los bytes: un archivo (escritorio) o IndexedDB (iPad/navegador).
// Toda escritura se valida contra el esquema (montos en centavos enteros, opciones, fechas y referencias).
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import { validarDia, validarMes } from '../fechas';
import type { Columna, DefTabla } from './columnas';
import { CATEGORIAS_INICIALES, INSTRUMENTOS_INICIALES, NOMBRES_TABLAS, SOBRES_INICIALES, TABLAS, VALIDACIONES, esTabla, type Fila, type NuevaFila, type Tabla } from './esquema';

/** Versión del esquema. Las columnas y tablas nuevas se agregan solas; los cambios de datos van en MIGRACIONES. */
export const VERSION_ESQUEMA = 1;

/** Transformaciones de datos entre versiones (renombrar, mover). Vacío por ahora. */
const MIGRACIONES: { version: number; aplicar: (db: Database) => void }[] = [];

export type Persistir = (bytes: Uint8Array) => void | Promise<void>;

export interface Consulta {
  donde?: Record<string, string | number | boolean | null>;
  rango?: { columna: string; desde?: string | number; hasta?: string | number };
  orden?: string;
  desc?: boolean;
  limite?: number;
}

export interface Volcado {
  formato: 'finanzasos-datos';
  versionEsquema: number;
  creado: string;
  tablas: Partial<Record<Tabla, Record<string, unknown>[]>>;
}

export class ErrorValidacion extends Error {
  constructor(
    public tabla: string,
    public campo: string | null,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorValidacion';
  }
}

type Fila_ = Record<string, unknown>;
const ID_VALIDO = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_TEXTO = 2000;
const MAX_JSON = 200_000;

function sqlTipo(c: Columna): string {
  if (c.tipo === 'centavos' || c.tipo === 'entero' || c.tipo === 'bool') return 'INTEGER';
  if (c.tipo === 'real') return 'REAL';
  return 'TEXT';
}

function ahoraLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const def = (t: Tabla): DefTabla => TABLAS[t] as DefTabla;

const MAX_HISTORIAL = 1500;
const SIN_HISTORIAL = new Set<Tabla>(['historial', 'fotosMensuales']);
const CAMPOS_NOMBRE = ['nombre', 'descripcion', 'acreedor', 'concepto', 'comercio', 'patron', 'banco', 'periodo', 'fecha'];

/** Texto corto que identifica una fila. */
function describirFila(f: Record<string, unknown>): string {
  for (const c of CAMPOS_NOMBRE) if (typeof f[c] === 'string' && f[c]) return String(f[c]);
  return String(f.id ?? '');
}

function textoValor(spec: Columna, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (spec.tipo === 'centavos' && typeof v === 'number') return `$${(v / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (spec.tipo === 'bool') return v ? 'sí' : 'no';
  if (spec.tipo === 'json') return '(lista)';
  const t = String(v);
  return t.length > 40 ? `${t.slice(0, 37)}…` : t;
}

/** "monto: $1,250.00 → $1,100.00; activo: sí → no". Vacío si nada cambió. */
function describirCambios(d: DefTabla, antes: Record<string, unknown>, despues: Record<string, unknown>): string {
  const partes: string[] = [];
  for (const [c, spec] of Object.entries(d.columnas)) {
    const a = antes[c] ?? null;
    const b = despues[c] ?? null;
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    partes.push(`${c}: ${textoValor(spec, a)} → ${textoValor(spec, b)}`);
  }
  return partes.length ? `${describirFila(despues)} · ${partes.join('; ')}` : '';
}

export class LocalDB {
  private db: Database;
  private cola: Promise<void> = Promise.resolve();
  private errorGuardado: Error | null = null;

  constructor(
    SQL: SqlJsStatic,
    inicial: Uint8Array | null,
    private persistir: Persistir,
    private reloj: () => string = ahoraLocal,
  ) {
    this.db = inicial ? new SQL.Database(inicial) : new SQL.Database();
    const nueva = !inicial;
    this.preparar(nueva);
  }

  // ---------- Esquema ----------

  private preparar(nueva: boolean) {
    this.db.run('CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT)');
    const version = Number(this.leerMeta('version_esquema') ?? 0);
    if (version > VERSION_ESQUEMA) throw new Error('Estos datos los creó una versión más nueva de FINANZAS OS. Actualiza la app para abrirlos.');
    this.sincronizarEsquema();
    for (const m of MIGRACIONES) if (m.version > version) m.aplicar(this.db);
    this.escribirMeta('version_esquema', String(VERSION_ESQUEMA));
    this.sembrar();
    this.guardarEnDisco();
  }

  /** Crea tablas, columnas e índices que falten (cambios aditivos entre versiones). */
  private sincronizarEsquema() {
    for (const t of NOMBRES_TABLAS) {
      const d = def(t);
      const cols = Object.entries(d.columnas).map(([c, spec]) => `"${c}" ${sqlTipo(spec)}`);
      this.db.run(`CREATE TABLE IF NOT EXISTS "${t}" (id TEXT PRIMARY KEY, creado TEXT NOT NULL, actualizado TEXT NOT NULL${cols.length ? ', ' + cols.join(', ') : ''})`);
      const existentes = new Set(this.filas(`PRAGMA table_info("${t}")`).map((r) => r.name as string));
      for (const [c, spec] of Object.entries(d.columnas)) {
        if (!existentes.has(c)) this.db.run(`ALTER TABLE "${t}" ADD COLUMN "${c}" ${sqlTipo(spec)}`);
        // Una columna obligatoria nueva deja vacías las filas viejas: se rellenan con su valor por defecto.
        // (Por eso toda columna obligatoria que se agregue en una versión posterior debe tener `defecto`.)
        if (spec.requerida && spec.defecto !== undefined) {
          const v = spec.tipo === 'bool' ? (spec.defecto ? 1 : 0) : (spec.defecto as SqlValue);
          this.db.run(`UPDATE "${t}" SET "${c}" = ? WHERE "${c}" IS NULL`, [v]);
        }
      }
      for (const i of d.indices ?? []) this.db.run(`CREATE INDEX IF NOT EXISTS "ix_${t}_${i}" ON "${t}"("${i}")`);
    }
  }

  /**
   * Datos iniciales, una sola vez cada uno (también en bases creadas antes de que existieran):
   * categorías, perfil y sobres. Si los borras, no vuelven solos.
   */
  private sembrar() {
    this.transaccion(() => {
      if (this.leerMeta('sembrada') !== '1') {
        if (this.contar('categorias') === 0) CATEGORIAS_INICIALES.forEach((c, i) => this.escribir('categorias', { ...c, orden: i }, true));
        this.escribirMeta('sembrada', '1');
      }
      if (!this.obtener('perfil', 'perfil')) this.escribir('perfil', { id: 'perfil' }, true);
      if (this.leerMeta('sembrada_sobres') !== '1') {
        if (this.contar('sobres') === 0) SOBRES_INICIALES.forEach((sb, i) => this.escribir('sobres', { ...sb, orden: i }, true));
        this.escribirMeta('sembrada_sobres', '1');
      }
      if (this.leerMeta('sembrada_instrumentos') !== '1') {
        if (this.contar('instrumentos') === 0) INSTRUMENTOS_INICIALES.forEach((x, i) => this.escribir('instrumentos', { ...x, orden: i, fuente: 'Supuesto inicial: confírmalo con la institución' }, true));
        this.escribirMeta('sembrada_instrumentos', '1');
      }
    });
  }

  private leerMeta(clave: string): string | null {
    const r = this.filas('SELECT valor FROM meta WHERE clave = ?', [clave]);
    return r.length ? (r[0].valor as string) : null;
  }

  private escribirMeta(clave: string, valor: string) {
    this.db.run('INSERT INTO meta(clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor', [clave, valor]);
  }

  versionEsquema(): number {
    return Number(this.leerMeta('version_esquema'));
  }

  // ---------- Utilidades internas ----------

  private filas(sql: string, params: SqlValue[] = []): Fila_[] {
    const st = this.db.prepare(sql);
    try {
      st.bind(params);
      const out: Fila_[] = [];
      while (st.step()) out.push(st.getAsObject() as Fila_);
      return out;
    } finally {
      st.free();
    }
  }

  private transaccion<R>(fn: () => R): R {
    this.db.run('BEGIN');
    try {
      const r = fn();
      this.db.run('COMMIT');
      return r;
    } catch (e) {
      this.db.run('ROLLBACK');
      throw e;
    }
  }

  private columna(t: Tabla, c: string): void {
    if (c === 'id' || c === 'creado' || c === 'actualizado') return;
    if (!(c in def(t).columnas)) throw new ErrorValidacion(t, c, `Columna desconocida: ${t}.${c}`);
  }

  private decodificar(t: Tabla, r: Fila_): Fila_ {
    const out: Fila_ = { id: r.id, creado: r.creado, actualizado: r.actualizado };
    for (const [c, spec] of Object.entries(def(t).columnas)) {
      const v = r[c];
      if (v === null || v === undefined) out[c] = null;
      else if (spec.tipo === 'bool') out[c] = v === 1;
      else if (spec.tipo === 'json') {
        try {
          out[c] = JSON.parse(v as string);
        } catch {
          out[c] = null;
        }
      } else out[c] = v;
    }
    return out;
  }

  /** Valida un valor y lo devuelve listo para SQL. */
  private validarValor(t: Tabla, c: string, spec: Columna, v: unknown, revisarRefs: boolean): SqlValue {
    const err = (m: string) => new ErrorValidacion(t, c, `${t}.${c}: ${m}`);
    if (v === null || v === undefined || v === '') {
      if (spec.requerida) throw err('es obligatorio.');
      return null;
    }
    switch (spec.tipo) {
      case 'texto': {
        if (typeof v !== 'string') throw err('debe ser texto.');
        if (v.length > MAX_TEXTO) throw err(`máximo ${MAX_TEXTO} caracteres.`);
        if (spec.ref && revisarRefs && this.filas(`SELECT 1 FROM "${spec.ref}" WHERE id = ?`, [v]).length === 0) throw err(`no existe en ${spec.ref}.`);
        return v;
      }
      case 'opcion':
        if (typeof v !== 'string' || !spec.valores!.includes(v)) throw err(`valor no permitido (${String(v)}).`);
        return v;
      case 'centavos':
      case 'entero':
        if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw err(spec.tipo === 'centavos' ? 'debe ser un entero en centavos.' : 'debe ser un número entero.');
        if (spec.min !== undefined && v < spec.min) throw err(`debe ser al menos ${spec.min}.`);
        if (spec.max !== undefined && v > spec.max) throw err(`debe ser como máximo ${spec.max}.`);
        return v;
      case 'real':
        if (typeof v !== 'number' || !Number.isFinite(v)) throw err('debe ser un número.');
        if (spec.min !== undefined && v < spec.min) throw err(`debe ser al menos ${spec.min}.`);
        if (spec.max !== undefined && v > spec.max) throw err(`debe ser como máximo ${spec.max}.`);
        return v;
      case 'bool':
        if (typeof v !== 'boolean') throw err('debe ser sí o no.');
        return v ? 1 : 0;
      case 'json': {
        let s: string;
        try {
          s = JSON.stringify(v);
        } catch {
          throw err('no se puede guardar.');
        }
        if (s.length > MAX_JSON) throw err('es demasiado grande.');
        return s;
      }
      case 'dia':
        if (typeof v !== 'string') throw err('fecha inválida.');
        try {
          validarDia(v);
        } catch {
          throw err('fecha inválida (AAAA-MM-DD).');
        }
        return v;
      case 'mes':
        if (typeof v !== 'string') throw err('mes inválido.');
        try {
          validarMes(v);
        } catch {
          throw err('mes inválido (AAAA-MM).');
        }
        return v;
    }
  }

  /** Inserta o actualiza una fila validada. `crudo` conserva id y fechas (restauración). */
  private escribir(t: Tabla, entrada: Fila_, revisarRefs: boolean, crudo = false, registrar = false): Fila_ {
    if (!esTabla(t)) throw new Error(`Tabla no permitida: ${String(t)}`);
    const d = def(t);
    for (const c of Object.keys(entrada)) this.columna(t, c);
    let id = entrada.id as string | undefined;
    if (d.idPropio) {
      if (typeof id !== 'string' || !(d.validarId?.(id) ?? ID_VALIDO.test(id))) throw new ErrorValidacion(t, 'id', `${t}: id inválido (${String(id)}).`);
    } else if (id !== undefined && (typeof id !== 'string' || !ID_VALIDO.test(id))) {
      throw new ErrorValidacion(t, 'id', `${t}: id inválido.`);
    }
    const previa = id ? this.filas(`SELECT * FROM "${t}" WHERE id = ?`, [id])[0] : undefined;
    const base = previa ? this.decodificar(t, previa) : {};
    const ahora = this.reloj();
    const fila: Fila_ = { ...base };
    for (const [c, spec] of Object.entries(d.columnas)) {
      if (c in entrada) fila[c] = entrada[c];
      else if (!previa && spec.requerida && spec.defecto !== undefined) fila[c] = spec.defecto;
    }
    const valores: Record<string, SqlValue> = {};
    for (const [c, spec] of Object.entries(d.columnas)) valores[c] = this.validarValor(t, c, spec, fila[c], revisarRefs);
    const extra = VALIDACIONES[t]?.(fila);
    if (extra) throw new ErrorValidacion(t, null, `${t}: ${extra}`);

    id = id ?? globalThis.crypto.randomUUID();
    const creado = crudo && typeof entrada.creado === 'string' ? entrada.creado : ((previa?.creado as string) ?? ahora);
    const actualizado = crudo && typeof entrada.actualizado === 'string' ? entrada.actualizado : ahora;
    const cols = Object.keys(d.columnas);
    if (previa) {
      this.db.run(`UPDATE "${t}" SET actualizado = ?${cols.map((c) => `, "${c}" = ?`).join('')} WHERE id = ?`, [actualizado, ...cols.map((c) => valores[c]), id]);
    } else {
      this.db.run(`INSERT INTO "${t}" (id, creado, actualizado${cols.map((c) => `, "${c}"`).join('')}) VALUES (?, ?, ?${cols.map(() => ', ?').join('')})`, [id, creado, actualizado, ...cols.map((c) => valores[c])]);
    }
    const final = this.decodificar(t, this.filas(`SELECT * FROM "${t}" WHERE id = ?`, [id])[0]);
    if (registrar && !SIN_HISTORIAL.has(t)) {
      const resumen = previa ? describirCambios(d, base, final) : describirFila(final);
      if (!previa || resumen) this.anotar(previa ? 'cambio' : 'alta', t, id, resumen || null);
    }
    return final;
  }

  /** Agrega una entrada al historial de cambios (se conservan las más recientes). */
  private anotar(accion: 'alta' | 'cambio' | 'baja', tabla: string, filaId: string | null, resumen: string | null) {
    const ahora = this.reloj();
    this.db.run('INSERT INTO "historial" (id, creado, actualizado, tabla, filaId, accion, resumen) VALUES (?, ?, ?, ?, ?, ?, ?)', [globalThis.crypto.randomUUID(), ahora, ahora, tabla, filaId, accion, resumen ? resumen.slice(0, 300) : null]);
    this.db.run(`DELETE FROM "historial" WHERE rowid IN (SELECT rowid FROM "historial" ORDER BY rowid DESC LIMIT -1 OFFSET ${MAX_HISTORIAL})`);
  }

  /** Guarda la base completa (escritura en orden; los errores se informan en `esperarGuardado`). */
  private guardarEnDisco() {
    const bytes = this.db.export();
    this.cola = this.cola.then(async () => {
      try {
        await this.persistir(bytes);
        this.errorGuardado = null;
      } catch (e) {
        this.errorGuardado = e instanceof Error ? e : new Error(String(e));
      }
    });
  }

  /** Espera a que se terminen de guardar los cambios; lanza el error si el último guardado falló. */
  async esperarGuardado(): Promise<void> {
    await this.cola;
    if (this.errorGuardado) throw new Error(`No se pudieron guardar los datos: ${this.errorGuardado.message}`);
  }

  // ---------- API pública ----------

  listar<T extends Tabla>(t: T, q: Consulta = {}): Fila<T>[] {
    if (!esTabla(t)) throw new Error(`Tabla no permitida: ${String(t)}`);
    const where: string[] = [];
    const params: SqlValue[] = [];
    for (const [c, v] of Object.entries(q.donde ?? {})) {
      this.columna(t, c);
      if (v === null) where.push(`"${c}" IS NULL`);
      else {
        where.push(`"${c}" = ?`);
        params.push(typeof v === 'boolean' ? (v ? 1 : 0) : v);
      }
    }
    if (q.rango) {
      this.columna(t, q.rango.columna);
      if (q.rango.desde !== undefined) {
        where.push(`"${q.rango.columna}" >= ?`);
        params.push(q.rango.desde);
      }
      if (q.rango.hasta !== undefined) {
        where.push(`"${q.rango.columna}" <= ?`);
        params.push(q.rango.hasta);
      }
    }
    let sql = `SELECT * FROM "${t}"`;
    if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
    if (q.orden) {
      this.columna(t, q.orden);
      sql += ` ORDER BY "${q.orden}" ${q.desc ? 'DESC' : 'ASC'}, rowid${q.desc ? ' DESC' : ''}`;
    } else sql += ' ORDER BY creado, rowid'; // rowid = orden en que se capturó (los guardados juntos tienen la misma hora)
    if (q.limite !== undefined) {
      if (!Number.isInteger(q.limite) || q.limite < 1 || q.limite > 100_000) throw new Error('Límite inválido.');
      sql += ` LIMIT ${q.limite}`;
    }
    return this.filas(sql, params).map((r) => this.decodificar(t, r)) as Fila<T>[];
  }

  obtener<T extends Tabla>(t: T, id: string): Fila<T> | null {
    if (!esTabla(t)) throw new Error(`Tabla no permitida: ${String(t)}`);
    const r = this.filas(`SELECT * FROM "${t}" WHERE id = ?`, [id])[0];
    return r ? (this.decodificar(t, r) as Fila<T>) : null;
  }

  contar(t: Tabla, donde: Record<string, string | number | null> = {}): number {
    if (!esTabla(t)) throw new Error(`Tabla no permitida: ${String(t)}`);
    const w: string[] = [];
    const p: SqlValue[] = [];
    for (const [c, v] of Object.entries(donde)) {
      this.columna(t, c);
      if (v === null) w.push(`"${c}" IS NULL`);
      else {
        w.push(`"${c}" = ?`);
        p.push(v);
      }
    }
    return Number(this.filas(`SELECT COUNT(*) AS n FROM "${t}"${w.length ? ` WHERE ${w.join(' AND ')}` : ''}`, p)[0].n);
  }

  guardar<T extends Tabla>(t: T, fila: NuevaFila<T>): Fila<T> {
    const r = this.transaccion(() => this.escribir(t, fila as Fila_, true, false, true));
    this.guardarEnDisco();
    return r as Fila<T>;
  }

  /** Varias filas en una sola transacción: o se guardan todas o ninguna. */
  guardarVarios<T extends Tabla>(t: T, filas: NuevaFila<T>[]): Fila<T>[] {
    const r = this.transaccion(() => filas.map((f) => this.escribir(t, f as Fila_, true, false, true)));
    this.guardarEnDisco();
    return r as Fila<T>[];
  }

  /** Quién usa esta fila (para no dejar referencias rotas). */
  private referencias(t: Tabla, id: string): { tabla: Tabla; n: number }[] {
    const out: { tabla: Tabla; n: number }[] = [];
    for (const otra of NOMBRES_TABLAS) {
      for (const [c, spec] of Object.entries(def(otra).columnas)) {
        if (spec.ref !== t) continue;
        const n = Number(this.filas(`SELECT COUNT(*) AS n FROM "${otra}" WHERE "${c}" = ? AND id <> ?`, [id, id])[0].n);
        if (n > 0) out.push({ tabla: otra, n });
      }
    }
    return out;
  }

  borrar(t: Tabla, id: string): void {
    if (!esTabla(t)) throw new Error(`Tabla no permitida: ${String(t)}`);
    if (t === 'perfil') throw new ErrorValidacion(t, null, 'El perfil no se puede borrar.');
    const refs = this.referencias(t, id);
    if (refs.length) throw new ErrorValidacion(t, null, `No se puede borrar: lo usan ${refs.map((r) => `${r.n} registro(s) de ${r.tabla}`).join(' y ')}.`);
    const previa = this.filas(`SELECT * FROM "${t}" WHERE id = ?`, [id])[0];
    this.transaccion(() => {
      this.db.run(`DELETE FROM "${t}" WHERE id = ?`, [id]);
      if (previa && !SIN_HISTORIAL.has(t)) this.anotar('baja', t, id, describirFila(this.decodificar(t, previa)));
    });
    this.guardarEnDisco();
  }

  /** Copia de todos los datos (para respaldos y exportación). */
  volcar(): Volcado {
    const tablas: Volcado['tablas'] = {};
    for (const t of NOMBRES_TABLAS) tablas[t] = this.listar(t) as unknown as Record<string, unknown>[];
    return { formato: 'finanzasos-datos', versionEsquema: VERSION_ESQUEMA, creado: this.reloj(), tablas };
  }

  /** Reemplaza todos los datos por los de un volcado. Si algo no es válido, no cambia nada. */
  restaurar(v: Volcado): void {
    if (!v || v.formato !== 'finanzasos-datos' || typeof v.tablas !== 'object') throw new Error('El archivo no es un respaldo de FINANZAS OS.');
    if (v.versionEsquema > VERSION_ESQUEMA) throw new Error('Este respaldo es de una versión más nueva de FINANZAS OS. Actualiza la app para restaurarlo.');
    for (const t of Object.keys(v.tablas)) if (!esTabla(t)) throw new Error(`El respaldo trae una tabla desconocida: ${t}`);
    this.transaccion(() => {
      for (const t of NOMBRES_TABLAS) this.db.run(`DELETE FROM "${t}"`);
      // Primero todas las filas; después se revisan las referencias (el orden de las tablas no importa).
      for (const t of NOMBRES_TABLAS) for (const f of v.tablas[t] ?? []) this.escribir(t, f, false, true);
      for (const t of NOMBRES_TABLAS) {
        for (const [c, spec] of Object.entries(def(t).columnas)) {
          if (!spec.ref) continue;
          const rotas = this.filas(`SELECT COUNT(*) AS n FROM "${t}" WHERE "${c}" IS NOT NULL AND "${c}" NOT IN (SELECT id FROM "${spec.ref}")`)[0].n;
          if (Number(rotas) > 0) throw new Error(`El respaldo está incompleto: ${t}.${c} apunta a registros que no existen.`);
        }
      }
      if (!this.obtener('perfil', 'perfil')) this.escribir('perfil', { id: 'perfil' }, false);
      this.escribirMeta('sembrada', '1');
      this.escribirMeta('sembrada_sobres', '1');
      this.escribirMeta('sembrada_instrumentos', '1');
    });
    this.guardarEnDisco();
  }

  /** Borra todos tus datos y deja la app como nueva (con las categorías iniciales). */
  borrarTodo(): void {
    this.transaccion(() => {
      for (const t of NOMBRES_TABLAS) this.db.run(`DELETE FROM "${t}"`);
      this.escribirMeta('sembrada', '0');
      this.escribirMeta('sembrada_sobres', '0');
      this.escribirMeta('sembrada_instrumentos', '0');
    });
    this.sembrar();
    this.guardarEnDisco();
  }

  /** Bytes de la base (SQLite). */
  exportar(): Uint8Array {
    return this.db.export();
  }

  cerrar(): void {
    this.db.close();
  }
}
