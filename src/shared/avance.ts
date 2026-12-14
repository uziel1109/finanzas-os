// Cuánto de tus deudas ya pagaste: lo que debías al empezar contra lo que debes hoy.
// - Líneas con varios créditos: lo que debías es la suma de todas las mensualidades de cada crédito.
// - Las demás: el saldo más alto que registraste (el guardado, el "antes" más viejo del historial o el de hoy).
// - Las liquidadas cuentan completas como pagadas. Las tarjetas que pagas completas cada mes no son deuda.
import { sumar, type Centavos } from './dinero';

export interface DeudaAvance {
  id: string;
  tipo: string;
  saldo: Centavos;
  saldoInicial?: Centavos | null;
  liquidada?: string | null;
  totalero?: boolean;
  ambito?: string;
}

export interface CreditoAvance {
  deudaId: string;
  mensualidad: Centavos;
  total: number;
  siguiente: number;
  faltaPagar: Centavos;
  liquidado?: string | null;
}

export interface EntradaHistorialAvance {
  tabla: string;
  filaId: string | null;
  accion: string;
  creado: string;
  resumen: string | null;
}

export interface Avance {
  /** Lo que debías al empezar (suma de todas). */
  original: Centavos;
  /** Lo que debes hoy. */
  actual: Centavos;
  pagado: Centavos;
  /** Fracción pagada (0 a 1); null si no hay deudas. */
  fraccion: number | null;
  /** Saldo original de cada deuda sin créditos adentro (para guardarlo y no depender del historial). */
  bases: Map<string, Centavos>;
}

const dinero = (t: string): Centavos | null => {
  const m = t.trim().match(/^\$?([\d,]+)\.(\d{2})$/);
  return m ? Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]) : null;
};

/** El saldo más viejo registrado para una deuda: el "antes" de su primer cambio de saldo en el historial. */
export function saldoMasViejo(historial: readonly EntradaHistorialAvance[], deudaId: string): Centavos | null {
  const cambios = historial
    .filter((h) => h.tabla === 'deudas' && h.filaId === deudaId && h.accion === 'cambio' && h.resumen)
    .sort((a, b) => (a.creado < b.creado ? -1 : a.creado > b.creado ? 1 : 0));
  for (const h of cambios) {
    const m = h.resumen!.match(/(?:^| · |; )saldo: (.*?) → /);
    if (m) return dinero(m[1]);
  }
  return null;
}

export function avanceDeudas(deudas: readonly DeudaAvance[], creditos: readonly CreditoAvance[], historial: readonly EntradaHistorialAvance[]): Avance {
  let original = 0;
  let actual = 0;
  const bases = new Map<string, Centavos>();
  for (const d of deudas) {
    if ((d.ambito ?? 'personal') !== 'personal' || (d.tipo === 'tarjeta' && d.totalero)) continue;
    const subs = creditos.filter((c) => c.deudaId === d.id);
    if (subs.length) {
      original += sumar(subs.map((c) => c.mensualidad * c.total));
      actual += d.liquidada ? 0 : sumar(subs.filter((c) => !c.liquidado && c.total - c.siguiente + 1 > 0).map((c) => c.faltaPagar));
      continue;
    }
    const hoy = d.liquidada ? 0 : d.saldo;
    const base = Math.max(d.saldoInicial ?? 0, saldoMasViejo(historial, d.id) ?? 0, hoy);
    if (base <= 0) continue;
    bases.set(d.id, base);
    original += base;
    actual += hoy;
  }
  const pagado = Math.max(0, original - actual);
  return { original, actual, pagado, fraccion: original > 0 ? pagado / original : null, bases };
}
