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

/** "12/12/2026" (DD/MM/AAAA) a partir de "2026-12-12" o "2026-12-12 19:24:00". */
export function formatoFecha(d: string): string {
  const [a, m, dd] = d.slice(0, 10).split('-');
  return `${dd}/${m}/${a}`;
}

/** "12/12/2026 19:24" a partir de "2026-12-12 19:24:00". */
export function formatoFechaHora(t: string): string {
  const hora = t.slice(11, 16);
  return hora ? `${formatoFecha(t)} ${hora}` : formatoFecha(t);
}

/** Último día del mes de "AAAA-MM". */
export function ultimoDia(m: Mes): number {
  const [a, mm] = m.split('-').map(Number);
  return new Date(Date.UTC(a, mm, 0)).getUTCDate();
}

/** Fecha y hora local "AAAA-MM-DD HH:MM:SS" (como las guarda la base). */
export function ahora(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Suma n días a "AAAA-MM-DD". */
export function sumarDias(d: Dia, n: number): Dia {
  const t = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)) + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Fechas entre `desde` (excluido) y `hasta` (incluido) que caen en ciertos días del mes.
 * Un día mayor que el último del mes (p. ej. 30 en febrero) cae en el último día.
 */
export function fechasEnDias(desde: Dia, hasta: Dia, dias: readonly number[]): Dia[] {
  validarDia(desde);
  validarDia(hasta);
  const out: Dia[] = [];
  for (let m = mesDe(desde); mesesEntre(m, mesDe(hasta)) >= 0; m = sumarMeses(m, 1)) {
    const ult = ultimoDia(m);
    for (const d of [...new Set(dias.map((x) => Math.min(Math.max(1, Math.round(x)), ult)))].sort((a, b) => a - b)) {
      const f = `${m}-${String(d).padStart(2, '0')}`;
      if (f > desde && f <= hasta) out.push(f);
    }
  }
  return out;
}

/**
 * Cobros que tocan desde hoy, contando que a veces depositan antes (fin de semana, aguinaldo): `calendario` es el
 * siguiente día de cobro; si ya te lo depositaron (`adelantado` es ese día), el dinero tiene que durar hasta `hasta`.
 */
export function cobrosDesde(hoyDia: Dia, diasPago: readonly number[], adelantado?: Dia | null): { calendario: Dia; despues: Dia; yaPagado: boolean; hasta: Dia } {
  const calendario = proximoCobro(hoyDia, diasPago);
  const despues = proximoCobro(calendario, diasPago);
  const yaPagado = adelantado === calendario;
  return { calendario, despues, yaPagado, hasta: yaPagado ? despues : calendario };
}

/** El siguiente día de cobro después de hoy (si hoy cobras, cuenta el siguiente). */
export function proximoCobro(hoyDia: Dia, diasPago: readonly number[]): Dia {
  if (diasPago.length === 0) throw new Error('Faltan los días de pago.');
  return fechasEnDias(hoyDia, sumarDias(hoyDia, 62), diasPago)[0];
}
