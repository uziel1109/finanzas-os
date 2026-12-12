// Recordatorios de fecha de corte y de pago, y su archivo de calendario (.ics, RFC 5545) para importarlo
// en el calendario del teléfono o la computadora. Todo se genera aquí; nada se envía.
import { formatoMXN, type Centavos } from './dinero';
import { fechasEnDias, sumarDias, type Dia } from './fechas';

export interface DeudaRecordatorio {
  id: string;
  acreedor: string;
  tipo: string;
  saldo: Centavos;
  pagoMinimo: Centavos;
  pagoNoIntereses?: Centavos | null;
  diaCorte?: number | null;
  diasPago?: readonly number[] | null;
  diaLimitePago?: number | null;
  totalero?: boolean;
}

export interface Recordatorio {
  fecha: Dia;
  tipo: 'corte' | 'pago';
  deudaId: string;
  acreedor: string;
  titulo: string;
  detalle: string;
  /** Monto principal que conviene pagar (para no generar intereses si se sabe; si no, el mínimo). */
  monto: Centavos | null;
}

function diasDePago(d: DeudaRecordatorio): number[] {
  if (d.diasPago?.length) return [...d.diasPago];
  return d.diaLimitePago ? [d.diaLimitePago] : [];
}

function textoPago(d: DeudaRecordatorio): { titulo: string; detalle: string; monto: Centavos | null } {
  const sinIntereses = d.pagoNoIntereses ?? (d.totalero ? d.saldo : null);
  if (sinIntereses) {
    return { titulo: `Pago de ${d.acreedor}: ${formatoMXN(sinIntereses)} para no generar intereses`, detalle: `Mínimo: ${formatoMXN(d.pagoMinimo)}. Pagar solo el mínimo genera intereses sobre el resto.`, monto: sinIntereses };
  }
  return { titulo: `Pago de ${d.acreedor}: ${formatoMXN(d.pagoMinimo)}`, detalle: 'Paga a tiempo para evitar intereses moratorios y reportes en el Buró.', monto: d.pagoMinimo };
}

/** Fechas de corte y de pago desde mañana y durante los próximos `dias` días, en orden. */
export function proximosRecordatorios(deudas: readonly DeudaRecordatorio[], hoy: Dia, dias = 45): Recordatorio[] {
  const hasta = sumarDias(hoy, dias);
  const out: Recordatorio[] = [];
  for (const d of deudas.filter((x) => x.saldo > 0)) {
    if (d.diaCorte) {
      for (const fecha of fechasEnDias(hoy, hasta, [d.diaCorte])) {
        out.push({ fecha, tipo: 'corte', deudaId: d.id, acreedor: d.acreedor, titulo: `Corte de ${d.acreedor}`, detalle: 'Lo que compres después del corte se paga hasta el siguiente periodo.', monto: null });
      }
    }
    for (const fecha of fechasEnDias(hoy, hasta, diasDePago(d))) out.push({ fecha, tipo: 'pago', deudaId: d.id, acreedor: d.acreedor, ...textoPago(d) });
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.tipo === 'corte' ? -1 : 1));
}

// ---------- Archivo .ics ----------

function escapar(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Corta líneas de más de 75 octetos (RFC 5545 §3.1) sin partir caracteres UTF-8. */
function doblar(linea: string): string {
  const enc = new TextEncoder();
  if (enc.encode(linea).length <= 75) return linea;
  const partes: string[] = [];
  let actual = '';
  for (const ch of linea) {
    const limite = partes.length === 0 ? 75 : 74; // las continuaciones empiezan con un espacio
    if (enc.encode(actual + ch).length > limite) {
      partes.push(actual);
      actual = ch;
    } else actual += ch;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

/** Regla mensual; los días 29 a 31 caen en el último día en los meses más cortos. */
export function reglaMensual(dia: number): string {
  if (dia <= 28) return `FREQ=MONTHLY;BYMONTHDAY=${dia}`;
  const dias = Array.from({ length: dia - 27 }, (_, i) => 28 + i).join(',');
  return `FREQ=MONTHLY;BYMONTHDAY=${dias};BYSETPOS=-1`;
}

export interface EventoIcs {
  uid: string;
  inicio: Dia;
  dia: number;
  titulo: string;
  descripcion: string;
  avisoDiasAntes: number;
}

/** Eventos mensuales de corte y pago para cada deuda. */
export function eventosDeudas(deudas: readonly DeudaRecordatorio[], hoy: Dia): EventoIcs[] {
  const out: EventoIcs[] = [];
  for (const d of deudas.filter((x) => x.saldo > 0)) {
    for (const dia of diasDePago(d)) {
      const [inicio] = fechasEnDias(hoy, sumarDias(hoy, 62), [dia]);
      const t = textoPago(d);
      out.push({ uid: `pago-${d.id}-${dia}`, inicio, dia, titulo: t.titulo, descripcion: t.detalle, avisoDiasAntes: 2 });
    }
    if (d.diaCorte) {
      const [inicio] = fechasEnDias(hoy, sumarDias(hoy, 62), [d.diaCorte]);
      out.push({ uid: `corte-${d.id}`, inicio, dia: d.diaCorte, titulo: `Corte de ${d.acreedor}`, descripcion: 'Lo que compres después del corte se paga hasta el siguiente periodo.', avisoDiasAntes: 1 });
    }
  }
  return out;
}

export function generarIcs(eventos: readonly EventoIcs[], marcaTiempo: Date = new Date()): string {
  const stamp = marcaTiempo.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FINANZAS OS//Recordatorios de pago//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:FINANZAS OS: pagos'];
  for (const e of eventos) {
    const d = e.inicio.replace(/-/g, '');
    lineas.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@finanzasos.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `RRULE:${reglaMensual(e.dia)}`,
      `SUMMARY:${escapar(e.titulo)}`,
      `DESCRIPTION:${escapar(e.descripcion)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-P${e.avisoDiasAntes}D`,
      `DESCRIPTION:${escapar(e.titulo)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lineas.push('END:VCALENDAR');
  return lineas.map(doblar).join('\r\n') + '\r\n';
}
