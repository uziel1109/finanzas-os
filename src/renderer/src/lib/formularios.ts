// Utilidades de formularios: guardar listas editadas, leer porcentajes, días y montos.
import { leerMonto, type Centavos } from '@shared/dinero';
import type { Fila, NuevaFila, Tabla } from '@shared/db/esquema';
import { api } from '../api';

/** Deja la tabla igual a la lista editada: borra lo que quitaste y guarda lo demás en una sola transacción. */
export async function sincronizar<T extends Tabla>(t: T, existentes: readonly Fila<T>[], nuevas: NuevaFila<T>[]): Promise<Fila<T>[]> {
  const quedan = new Set(nuevas.map((n) => n.id).filter(Boolean));
  for (const e of existentes) if (!quedan.has(e.id)) await api.borrar(t, e.id);
  return nuevas.length ? api.guardarVarios(t, nuevas) : [];
}

/** "72", "72.5 %", "72,5" → 0.725. null si no es un porcentaje válido. */
export function leerPorcentaje(t: string, { max = 1000, permitirCero = false } = {}): number | null {
  const s = t.trim().replace('%', '').replace(',', '.').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (n < 0 || n > max || (!permitirCero && n === 0)) return null;
  return Math.round(n * 1e6) / 1e8;
}

/** "15, 30" → [15, 30]. null si algún día no está entre 1 y 31. */
export function leerDias(t: string): number[] | null {
  if (!t.trim()) return [];
  const xs = t.split(/[,\sy]+/).filter(Boolean).map(Number);
  if (xs.some((x) => !Number.isInteger(x) || x < 1 || x > 31)) return null;
  return [...new Set(xs)].sort((a, b) => a - b);
}

/** Monto escrito → centavos; vacío = 0. */
export function montoOCero(t: string): Centavos | null {
  return t.trim() === '' ? 0 : leerMonto(t);
}

/** Centavos → texto para editar ("1,250.50" o "1,250"). */
export function aTextoMonto(c: Centavos | null | undefined): string {
  if (c === null || c === undefined) return '';
  const p = c / 100;
  return p.toLocaleString('es-MX', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
}

/** Fracción → texto de porcentaje ("72" o "72.5"). */
export function aTextoPorcentaje(f: number | null | undefined): string {
  if (f === null || f === undefined) return '';
  return String(Math.round(f * 1e8) / 1e6);
}
