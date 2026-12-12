// Fechas en zona horaria local. Los meses se manejan como texto "AAAA-MM" y los días como "AAAA-MM-DD".

export type Mes = string; // "2026-12"
export type Dia = string; // "2026-12-12"

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function dos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Día local de hoy (no UTC). */
export function hoy(ahora: Date = new Date()): Dia {
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

export function mesDe(dia: Dia): Mes {
  return dia.slice(0, 7);
}

export function validarMes(m: Mes): void {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new Error(`Mes inválido: ${m}`);
}

export function validarDia(d: Dia): void {
  const ok = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);
  if (!ok || diaANumero(d) === null) throw new Error(`Fecha inválida: ${d}`);
}

/** Suma n meses a "AAAA-MM". */
export function sumarMeses(m: Mes, n: number): Mes {
  validarMes(m);
  const [a, mm] = m.split('-').map(Number);
  const total = a * 12 + (mm - 1) + n;
  return `${Math.floor(total / 12)}-${dos((total % 12) + 1)}`;
}

/** Meses de a hasta b (b − a). */
export function mesesEntre(a: Mes, b: Mes): number {
  validarMes(a);
  validarMes(b);
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return yb * 12 + mb - (ya * 12 + ma);
}

/** "diciembre de 2026". */
export function nombreMes(m: Mes): string {
  validarMes(m);
  const [a, mm] = m.split('-').map(Number);
  return `${MESES[mm - 1]} de ${a}`;
}

/** Número de día absoluto (días desde 1970-01-01), sin depender de la zona horaria. */
export function diaANumero(d: Dia): number | null {
  const [a, m, dd] = d.split('-').map(Number);
  const t = Date.UTC(a, m - 1, dd);
  const f = new Date(t);
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== dd) return null;
  return Math.round(t / 86_400_000);
}

/** Días de a hasta b. */
export function diasEntre(a: Dia, b: Dia): number {
  validarDia(a);
  validarDia(b);
  return (diaANumero(b) as number) - (diaANumero(a) as number);
}
