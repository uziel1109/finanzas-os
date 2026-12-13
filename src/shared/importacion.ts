// Importación de estados de cuenta en CSV: lector RFC 4180 (coma, punto y coma o tabulador), mapeo de columnas
// que se guarda por banco, fechas y montos en formatos mexicanos, huella para no duplicar y reglas de categoría
// que aprenden de tus correcciones. Excel (.xlsx) no se lee directo: se guarda como CSV desde Excel o Numbers.
import type { Centavos } from './dinero';
import { normalizarTexto, patronDe } from './comercios';
import type { Dia } from './fechas';

/** Lee un CSV completo. Detecta el separador y respeta comillas ("a, b" y comillas dobles ""). */
export function parsearCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '');
  const sep = detectarSeparador(t);
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          campo += '"';
          i++;
        } else comillas = false;
      } else campo += c;
      continue;
    }
    if (c === '"' && campo.trim() === '') {
      comillas = true;
      campo = '';
    } else if (c === sep) {
      fila.push(campo.trim());
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo.trim());
      if (fila.some((x) => x !== '')) filas.push(fila);
      fila = [];
      campo = '';
    } else campo += c;
  }
  fila.push(campo.trim());
  if (fila.some((x) => x !== '')) filas.push(fila);
  return filas;
}

export function detectarSeparador(t: string): string {
  const muestra = t.split(/\r?\n/).slice(0, 10).join('\n');
  let mejor = ',';
  let max = -1;
  for (const s of [',', ';', '\t', '|']) {
    let n = 0;
    let q = false;
    for (const c of muestra) {
      if (c === '"') q = !q;
      else if (!q && c === s) n++;
    }
    if (n > max) {
      max = n;
      mejor = s;
    }
  }
  return mejor;
}

export type FormatoFecha = 'DMY' | 'MDY' | 'YMD';

export interface Mapeo {
  fecha: string;
  descripcion: string;
  /** Una sola columna con signo… */
  monto?: string | null;
  /** …o dos columnas: cargos (salidas) y abonos (entradas). */
  cargo?: string | null;
  abono?: string | null;
  formatoFecha: FormatoFecha;
  /** El banco escribe los gastos en positivo (tarjetas de crédito): se invierte el signo. */
  invertirSigno?: boolean;
}

const PATRONES: Record<'fecha' | 'descripcion' | 'monto' | 'cargo' | 'abono', RegExp> = {
  fecha: /fecha|date|dia/,
  descripcion: /descrip|concepto|detalle|movimiento|comercio|establecimiento|referencia|narrativa/,
  cargo: /cargo|retiro|debe|egreso|salida|debito/,
  abono: /abono|deposito|haber|ingreso|entrada|credito/,
  monto: /monto|importe|cantidad|amount|valor/,
};

/** Propone qué columna es cada cosa a partir de los encabezados. */
export function sugerirMapeo(encabezados: readonly string[], muestra: readonly string[][] = []): Mapeo {
  const n = encabezados.map((h) => normalizarTexto(h));
  const buscar = (re: RegExp, evitar: Set<number>) => {
    const i = n.findIndex((h, k) => !evitar.has(k) && re.test(h));
    return i;
  };
  const usados = new Set<number>();
  const f = buscar(PATRONES.fecha, usados);
  if (f >= 0) usados.add(f);
  const d = buscar(PATRONES.descripcion, usados);
  if (d >= 0) usados.add(d);
  const c = buscar(PATRONES.cargo, usados);
  if (c >= 0) usados.add(c);
  const a = buscar(PATRONES.abono, usados);
  if (a >= 0) usados.add(a);
  const m = c >= 0 && a >= 0 ? -1 : buscar(PATRONES.monto, usados);
  const fechaCol = f >= 0 ? encabezados[f] : encabezados[0];
  const idx = encabezados.indexOf(fechaCol);
  return {
    fecha: fechaCol,
    descripcion: d >= 0 ? encabezados[d] : encabezados[Math.min(1, encabezados.length - 1)],
    monto: m >= 0 ? encabezados[m] : c >= 0 && a >= 0 ? null : encabezados[Math.min(2, encabezados.length - 1)],
    cargo: c >= 0 && a >= 0 ? encabezados[c] : null,
    abono: c >= 0 && a >= 0 ? encabezados[a] : null,
    formatoFecha: detectarFormatoFecha(muestra.map((r) => r[idx] ?? '')),
  };
}

const MESES: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 };

function partesFecha(t: string): string[] {
  return t.trim().toLowerCase().split(/[\s/.\-]+/).filter(Boolean);
}

/** Si algún día pasa de 12 se sabe el orden; si no, se asume día/mes/año (México). */
export function detectarFormatoFecha(valores: readonly string[]): FormatoFecha {
  for (const v of valores) {
    const p = partesFecha(v);
    if (p.length < 3) continue;
    if (/^\d{4}$/.test(p[0])) return 'YMD';
  }
  for (const v of valores) {
    const p = partesFecha(v);
    if (p.length < 3 || !/^\d+$/.test(p[0]) || !/^\d+$/.test(p[1])) continue;
    if (Number(p[0]) > 12) return 'DMY';
    if (Number(p[1]) > 12) return 'MDY';
  }
  return 'DMY';
}

/** "05/01/2026", "2026-01-05", "5-ene-26", "05 ENE 2026" → "2026-01-05". null si no es una fecha válida. */
export function leerFecha(t: string, formato: FormatoFecha): Dia | null {
  const p = partesFecha(t.trim().replace(/[T\s]\d{1,2}:\d{2}(:\d{2})?.*$/i, ''));
  if (p.length < 3) return null;
  let d: number;
  let m: number;
  let a: number;
  const mesTexto = (x: string) => MESES[x.slice(0, 3)];
  if (formato === 'YMD' || /^\d{4}$/.test(p[0])) {
    a = Number(p[0]);
    m = /^\d+$/.test(p[1]) ? Number(p[1]) : mesTexto(p[1]);
    d = Number(p[2]);
  } else if (!/^\d+$/.test(p[1]) && mesTexto(p[1])) {
    d = Number(p[0]);
    m = mesTexto(p[1]);
    a = Number(p[2]);
  } else if (formato === 'MDY') {
    m = Number(p[0]);
    d = Number(p[1]);
    a = Number(p[2]);
  } else {
    d = Number(p[0]);
    m = Number(p[1]);
    a = Number(p[2]);
  }
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(a)) return null;
  if (a < 100) a += 2000;
  if (m < 1 || m > 12 || d < 1 || a < 1990 || a > 2100) return null;
  const ultimo = new Date(a, m, 0).getDate();
  if (d > ultimo) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * "$1,234.56", "-1234.56", "(1,234.56)", "1.234,56", "1234.56-", "MXN 50" → centavos con signo.
 * Sin decimales flotantes: se arma con el texto. null si no es un monto.
 */
export function leerImporte(t: string): Centavos | null {
  let s = t.trim().replace(/mxn|mn|\$|\s/gi, '');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.endsWith('-')) {
    neg = true;
    s = s.slice(0, -1);
  }
  if (s.startsWith('-')) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  // Separador decimal: el último punto o coma seguido de 1 o 2 dígitos al final.
  const dec = s.match(/[.,](\d{1,2})$/);
  let entero = dec ? s.slice(0, -dec[0].length) : s;
  const fr = dec ? dec[1].padEnd(2, '0') : '00';
  entero = entero.replace(/[.,]/g, '');
  if (!/^\d+$/.test(entero || '0') || !/^\d{2}$/.test(fr)) return null;
  const c = Number(entero || '0') * 100 + Number(fr);
  if (!Number.isSafeInteger(c)) return null;
  return neg ? -c : c;
}

export interface FilaImportada {
  fila: number;
  fecha: Dia;
  monto: Centavos;
  comercio: string;
  huella: string;
}

export interface ResultadoConversion {
  movimientos: FilaImportada[];
  errores: { fila: number; motivo: string }[];
}

/** FNV-1a de 64 bits en hexadecimal (huella corta y estable; no es criptográfica). */
export function fnv(texto: string): string {
  let h = 0xcbf29ce484222325n;
  for (const ch of new TextEncoder().encode(texto)) {
    h ^= BigInt(ch);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

/** Convierte las filas (sin el encabezado) con el mapeo elegido. */
export function convertirFilas(encabezados: readonly string[], filas: readonly string[][], mapeo: Mapeo, cuentaId: string): ResultadoConversion {
  const col = (nombre: string | null | undefined) => (nombre ? encabezados.indexOf(nombre) : -1);
  const iF = col(mapeo.fecha);
  const iD = col(mapeo.descripcion);
  const iM = col(mapeo.monto);
  const iC = col(mapeo.cargo);
  const iA = col(mapeo.abono);
  const movimientos: FilaImportada[] = [];
  const errores: ResultadoConversion['errores'] = [];
  const vistas = new Map<string, number>();
  filas.forEach((r, k) => {
    const n = k + 2;
    const fecha = leerFecha(r[iF] ?? '', mapeo.formatoFecha);
    if (!fecha) return errores.push({ fila: n, motivo: `Fecha no reconocida: "${r[iF] ?? ''}"` });
    let monto: Centavos | null;
    if (iM >= 0) monto = leerImporte(r[iM] ?? '');
    else {
      const c = (r[iC] ?? '').trim() ? leerImporte(r[iC]) : 0;
      const a = (r[iA] ?? '').trim() ? leerImporte(r[iA]) : 0;
      monto = c === null || a === null ? null : Math.abs(a) - Math.abs(c);
    }
    if (monto === null) return errores.push({ fila: n, motivo: 'Monto no reconocido' });
    if (monto === 0) return errores.push({ fila: n, motivo: 'Monto en cero (se omite)' });
    if (mapeo.invertirSigno) monto = -monto;
    const comercio = (r[iD] ?? '').replace(/\s+/g, ' ').trim() || 'Sin descripción';
    const base = `${cuentaId}|${fecha}|${monto}|${normalizarTexto(comercio)}`;
    const vez = (vistas.get(base) ?? 0) + 1;
    vistas.set(base, vez);
    movimientos.push({ fila: n, fecha, monto, comercio, huella: fnv(`${base}|${vez}`) });
  });
  return { movimientos, errores };
}

export interface Regla {
  id?: string;
  patron: string;
  categoriaId: string;
  prioridad: number;
}

/** Categoría según tus reglas: gana la de mayor prioridad y, si empatan, la más específica. */
export function categorizar(descripcion: string, reglas: readonly Regla[]): string | null {
  const d = ` ${normalizarTexto(descripcion)} `;
  let mejor: Regla | null = null;
  for (const r of reglas) {
    const p = normalizarTexto(r.patron);
    if (!p || !d.includes(` ${p} `)) continue;
    if (!mejor || r.prioridad > mejor.prioridad || (r.prioridad === mejor.prioridad && p.length > normalizarTexto(mejor.patron).length)) mejor = r;
  }
  return mejor?.categoriaId ?? null;
}

/**
 * Al corregir la categoría de un movimiento, la app aprende: crea una regla con el comercio o actualiza la existente.
 * Las reglas aprendidas tienen prioridad 1 (por encima de las automáticas).
 */
export function aprenderRegla(descripcion: string, categoriaId: string, reglas: readonly Regla[]): { accion: 'nueva' | 'actualizar' | 'igual'; regla: Regla } {
  const patron = patronDe(descripcion);
  const existente = reglas.find((r) => normalizarTexto(r.patron) === patron);
  if (existente) {
    if (existente.categoriaId === categoriaId) return { accion: 'igual', regla: existente };
    return { accion: 'actualizar', regla: { ...existente, categoriaId, prioridad: Math.max(existente.prioridad, 1) } };
  }
  return { accion: 'nueva', regla: { patron, categoriaId, prioridad: 1 } };
}
