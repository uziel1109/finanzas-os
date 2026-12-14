// Libertad financiera: cuánto capital necesitas para que tus inversiones te paguen un ingreso cada mes, cuánto
// tardas en juntarlo aportando cada mes (con aportaciones que suben cada año) y la tabla de interés compuesto.
// Todo en pesos de hoy: las tasas que entran aquí ya son reales (después de inflación).
import { aExacto, interesMensual, redondearACentavos, tasaEscalada, type Centavos } from './dinero';

/** Retiro sostenible al año (sobre el capital, en pesos de hoy). No es un rendimiento garantizado. */
export const RETIROS = { conservador: 0.03, moderado: 0.04, agresivo: 0.05 } as const;
export type EscenarioRetiro = keyof typeof RETIROS;

/** Metas de ingreso pasivo al mes, en pesos. */
export const METAS_INGRESO = [5_000, 10_000, 17_500, 25_000, 35_000, 50_000, 100_000] as const;
export const APORTACIONES = [1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000] as const;
export const TASAS_NOMINALES = [0.04, 0.06, 0.08, 0.1, 0.12] as const;
export const HORIZONTES_ANOS = [5, 10, 15, 20, 25] as const;

/** Capital para retirar `mensual` cada mes de forma sostenible: mensual × 12 ÷ tasa de retiro. */
export function capitalParaIngreso(mensual: Centavos, tasaRetiro: number): Centavos {
  if (tasaRetiro <= 0) throw new Error('La tasa de retiro debe ser positiva.');
  return Math.round((mensual * 12) / tasaRetiro);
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
