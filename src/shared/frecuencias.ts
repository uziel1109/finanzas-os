// Frecuencias de pago y su equivalente mensual (p. ej. la luz de CFE llega cada dos meses).
import { dividirRedondeando, type Centavos } from './dinero';

export const FRECUENCIAS = ['semanal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'semestral', 'anual'] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];

/** Veces por año. */
const POR_ANIO: Record<Frecuencia, number> = { semanal: 52, quincenal: 24, mensual: 12, bimestral: 6, trimestral: 4, semestral: 2, anual: 1 };

export const NOMBRE_FRECUENCIA: Record<Frecuencia, string> = {
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
  bimestral: 'Cada dos meses',
  trimestral: 'Cada tres meses',
  semestral: 'Cada seis meses',
  anual: 'Cada año',
};

/** Equivalente mensual de un monto periódico, redondeado a centavos. */
export function mensualizar(monto: Centavos, f: Frecuencia): Centavos {
  return Number(dividirRedondeando(BigInt(monto) * BigInt(POR_ANIO[f]), 12n));
}
