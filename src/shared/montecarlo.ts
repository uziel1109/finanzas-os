// Simulación Monte Carlo de una inversión (ESTIMACIÓN): miles de caminos posibles con rendimientos que suben y
// bajan, en vez de una sola línea recta. Generador con semilla: el mismo escenario da siempre el mismo resultado.
// Los cálculos internos usan decimales (es una estimación estadística); los resultados salen en centavos enteros.
import type { Centavos } from './dinero';
import { mensualizar, type Frecuencia } from './frecuencias';

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function generador(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normal estándar (Box-Muller). */
export function normal(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

export interface EntradaMonteCarlo {
  inicial: Centavos;
  aportacion: Centavos;
  frecuencia: Frecuencia;
  meses: number;
  /** Rendimiento anual esperado (neto). */
  tasaAnual: number;
  /** Volatilidad anual (desviación estándar). */
  volatilidad: number;
  inflacion: number;
  trayectorias?: number;
  semilla?: number;
}

export interface PuntoMC {
  mes: number;
  aportado: Centavos;
  p10: Centavos;
  p50: Centavos;
  p90: Centavos;
  /** Mediana en pesos de hoy. */
  p50Real: Centavos;
}

function percentil(orden: Float64Array, p: number): number {
  const i = Math.min(orden.length - 1, Math.max(0, Math.round(p * (orden.length - 1))));
  return orden[i];
}

/** Rendimiento mensual logarítmico ~ N((μ − σ²/2)/12, σ/√12), con μ = ln(1 + tasa anual). */
export function simularMonteCarlo(e: EntradaMonteCarlo): { puntos: PuntoMC[]; finales: Float64Array } {
  if (!Number.isInteger(e.meses) || e.meses < 1 || e.meses > 600) throw new Error('El plazo debe ser de 1 a 600 meses.');
  const n = e.trayectorias ?? 1000;
  const rng = generador(e.semilla ?? 20_261_213);
  const mu = Math.log(1 + e.tasaAnual);
  const media = (mu - (e.volatilidad * e.volatilidad) / 2) / 12;
  const sd = e.volatilidad / Math.sqrt(12);
  const ap = mensualizar(e.aportacion, e.frecuencia);
  const valores = new Float64Array(n).fill(e.inicial);
  const puntos: PuntoMC[] = [];
  const col = new Float64Array(n);
  for (let m = 1; m <= e.meses; m++) {
    for (let k = 0; k < n; k++) valores[k] = valores[k] * Math.exp(media + sd * normal(rng)) + ap;
    col.set(valores);
    col.sort();
    const p50 = percentil(col, 0.5);
    puntos.push({
      mes: m,
      aportado: e.inicial + ap * m,
      p10: Math.round(percentil(col, 0.1)),
      p50: Math.round(p50),
      p90: Math.round(percentil(col, 0.9)),
      p50Real: Math.round(p50 / Math.pow(1 + e.inflacion, m / 12)),
    });
  }
  const finales = new Float64Array(valores).sort();
  return { puntos, finales };
}

/** Probabilidad de llegar a la meta al final del plazo (proporción de caminos que la alcanzan). */
export function probabilidadMeta(finales: Float64Array, meta: Centavos): number {
  if (!finales.length) return 0;
  let n = 0;
  for (const x of finales) if (x >= meta) n++;
  return n / finales.length;
}

/**
 * Aportación mensual necesaria para juntar `meta` en `meses` con un rendimiento anual dado (capitalización mensual).
 * Se redondea hacia arriba al centavo para no quedarse corto. 0 si lo que ya tienes alcanza.
 */
export function aportacionNecesaria(meta: Centavos, inicial: Centavos, meses: number, tasaAnual: number): Centavos {
  if (meses <= 0) return Math.max(0, meta - inicial);
  const i = Math.pow(1 + tasaAnual, 1 / 12) - 1;
  const crecido = inicial * Math.pow(1 + i, meses);
  const falta = meta - crecido;
  if (falta <= 0) return 0;
  const pago = i === 0 ? falta / meses : (falta * i) / (Math.pow(1 + i, meses) - 1);
  return Math.ceil(pago - 1e-9);
}
