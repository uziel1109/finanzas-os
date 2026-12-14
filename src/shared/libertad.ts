// Libertad financiera: cuánto capital necesitas para que tus inversiones te paguen un ingreso cada mes, cuánto
// tardas en juntarlo aportando cada mes (con aportaciones que suben cada año) y la tabla de interés compuesto.
// Escalera de micro-hitos (lo que gana tu dinero al mes: un café, una comida…), cuándo tus pagos de deuda bajan
// al umbral sano y tu constancia (meses seguidos aportando).
// Todo en pesos de hoy: las tasas de la proyección ya son reales (después de inflación).
import { aExacto, interesMensual, pesos, redondearACentavos, tasaEscalada, type Centavos } from './dinero';
import { sumarMeses, type Dia, type Mes } from './fechas';

/** Retiro sostenible al año (sobre el capital, en pesos de hoy). No es un rendimiento garantizado. */
export const RETIROS = { conservador: 0.03, moderado: 0.04, agresivo: 0.05 } as const;
export type EscenarioRetiro = keyof typeof RETIROS;

/** Metas de ingreso pasivo al mes, en pesos. */
export const METAS_INGRESO = [5_000, 10_000, 15_000, 25_000, 50_000, 100_000] as const;

export interface Escalon {
  id: string;
  nombre: string;
  /** Lo que gana tu dinero al mes al llegar a este escalón. */
  mensual: Centavos;
}

/** Micro-hitos: lo que gana tu dinero al mes, de lo pequeño a lo grande (antes de tu sueldo y de $100 mil). */
export const ESCALONES: readonly Escalon[] = [
  { id: 'cafe', nombre: 'Un café', mensual: pesos(60) },
  { id: 'comida', nombre: 'Una comida', mensual: pesos(200) },
  { id: 'recibo', nombre: 'Un recibo de luz o internet', mensual: pesos(500) },
  { id: 'mil', nombre: 'Tus primeros $1,000', mensual: pesos(1000) },
  { id: 'super', nombre: 'El súper de una quincena', mensual: pesos(2500) },
  { id: 'renta', nombre: 'Una renta', mensual: pesos(7000) },
];
export const HITO_ESCALA: Centavos = pesos(100_000);
export const APORTACIONES = [1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000] as const;
export const TASAS_NOMINALES = [0.04, 0.06, 0.08, 0.1, 0.12] as const;
export const HORIZONTES_ANOS = [5, 10, 15, 20, 25] as const;

/** Capital para retirar `mensual` cada mes de forma sostenible: mensual × 12 ÷ tasa de retiro. */
export function capitalParaIngreso(mensual: Centavos, tasaRetiro: number): Centavos {
  if (tasaRetiro <= 0) throw new Error('La tasa de retiro debe ser positiva.');
  return Math.round((mensual * 12) / tasaRetiro);
}

/** Lo que gana un capital al mes a una tasa anual, sin tocar el capital. */
export function gananciaMensual(capital: Centavos, tasaAnual: number): Centavos {
  return Math.round((capital * Math.max(0, tasaAnual)) / 12);
}

/** Capital para que tu dinero gane `mensual` al mes a `tasaAnual` (no es lo mismo que poder gastarlo para siempre). */
export function capitalParaGanar(mensual: Centavos, tasaAnual: number): Centavos {
  if (tasaAnual <= 0) throw new Error('La tasa debe ser positiva.');
  return Math.round((mensual * 12) / tasaAnual);
}

export interface EntradaAcumulacion {
  /** Lo que ya tienes invertido. */
  inicial: Centavos;
  /** Aportación del primer año, cada mes. */
  aportacion: Centavos;
  /** Rendimiento anual (real si quieres pesos de hoy). */
  tasaAnual: number;
  /** Cuánto sube la aportación cada año (0.05 = 5 %). */
  aumentoAnual: number;
  /** Meses antes de empezar a aportar (p. ej. hasta terminar tus deudas); lo invertido sigue creciendo. */
  espera?: number;
  /** Aportación que se suma desde el mes indicado (p. ej. lo que pagabas de deudas al terminarlas). */
  extras?: readonly { mes: number; monto: Centavos }[];
}

export interface PuntoAcumulacion {
  mes: number;
  capital: Centavos;
  aportado: Centavos;
}

/** Mes a mes: interés del mes (tasa anual ÷ 12), luego la aportación. Cada 12 meses de aportar, la aportación sube. */
export function acumular(e: EntradaAcumulacion, meses: number): PuntoAcumulacion[] {
  if (!Number.isInteger(meses) || meses < 0) throw new Error('Los meses deben ser un entero no negativo.');
  const t = tasaEscalada(Math.max(0, e.tasaAnual));
  let s = aExacto(e.inicial);
  let ap = e.aportacion;
  let aportado = e.inicial;
  const out: PuntoAcumulacion[] = [{ mes: 0, capital: e.inicial, aportado }];
  const espera = Math.max(0, Math.trunc(e.espera ?? 0));
  for (let m = 1; m <= meses; m++) {
    for (const x of e.extras ?? []) if (x.mes === m) ap += x.monto;
    const k = m - espera; // mes de aportación (1 = el primero)
    if (k > 1 && (k - 1) % 12 === 0) ap = Math.round(ap * (1 + e.aumentoAnual));
    const hoyAporta = k >= 1 ? ap : 0;
    s = s + interesMensual(s, t) + aExacto(hoyAporta);
    aportado += hoyAporta;
    out.push({ mes: m, capital: redondearACentavos(s), aportado });
  }
  return out;
}

/** Meses para juntar `meta` (null si no llega en `tope` meses). */
export function mesesParaCapital(e: EntradaAcumulacion, meta: Centavos, tope = 720): number | null {
  if (e.inicial >= meta) return 0;
  const puntos = acumular(e, tope);
  const p = puntos.find((x) => x.capital >= meta);
  return p ? p.mes : null;
}

export interface CeldaInteres {
  capital: Centavos;
  aportado: Centavos;
  /** Lo que puso el interés compuesto. */
  interes: Centavos;
  /** Parte del capital que viene del interés (0 a 1). */
  fraccionInteres: number;
}

export function celdaInteres(aportacion: Centavos, tasaAnual: number, anos: number, aumentoAnual = 0, inicial: Centavos = 0): CeldaInteres {
  const p = acumular({ inicial, aportacion, tasaAnual, aumentoAnual }, anos * 12).at(-1)!;
  const interes = Math.max(0, p.capital - p.aportado);
  return { capital: p.capital, aportado: p.aportado, interes, fraccionInteres: p.capital > 0 ? interes / p.capital : 0 };
}

/** Primer mes (1 = este) en que los pagos de deuda son a lo más `umbral` del ingreso; null si no baja. */
export function mesBajoUmbral(pagosPorMes: readonly Centavos[], ingreso: Centavos, umbral: number): number | null {
  if (ingreso <= 0) return null;
  const i = pagosPorMes.findIndex((p) => p <= ingreso * umbral + 1e-9);
  return i < 0 ? null : i + 1;
}

/** Lo aportado en cada uno de los últimos `n` meses (del más viejo al actual). Los retiros (negativos) no cuentan. */
export function aportadoPorMes(aportes: readonly { fecha: Dia; monto: Centavos }[], mesActual: Mes, n = 12): { mes: Mes; monto: Centavos }[] {
  const meses = Array.from({ length: n }, (_, i) => sumarMeses(mesActual, i - n + 1));
  const suma = new Map<string, Centavos>();
  for (const a of aportes) if (a.monto > 0) suma.set(a.fecha.slice(0, 7), (suma.get(a.fecha.slice(0, 7)) ?? 0) + a.monto);
  return meses.map((mes) => ({ mes, monto: suma.get(mes) ?? 0 }));
}

/** Meses seguidos aportando. Si este mes aún no aportas, cuenta hasta el anterior (todavía estás a tiempo). */
export function rachaAportando(aportes: readonly { fecha: Dia; monto: Centavos }[], mesActual: Mes): number {
  const con = new Set(aportes.filter((a) => a.monto > 0).map((a) => a.fecha.slice(0, 7)));
  let m = con.has(mesActual) ? mesActual : sumarMeses(mesActual, -1);
  let n = 0;
  while (con.has(m)) {
    n++;
    m = sumarMeses(m, -1);
  }
  return n;
}
