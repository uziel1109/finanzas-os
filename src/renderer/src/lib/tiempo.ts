import { diasEntre, hoy } from '@shared/fechas';

/** Días desde una fecha u hora local ("AAAA-MM-DD…"); null si no hay fecha. */
export function diasDesde(marca: string | null | undefined): number | null {
  if (!marca) return null;
  try {
    return Math.max(0, diasEntre(marca.slice(0, 10), hoy()));
  } catch {
    return null;
  }
}

const CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "mar 2027" a partir de "2027-03". */
export function mesCorto(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return `${CORTOS[m - 1]} ${a}`;
}
