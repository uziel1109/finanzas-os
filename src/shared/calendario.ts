// Calendario del mes: qué pagas y cuándo te pagan, día por día. Junta gastos fijos, deudas, MSI y tus días de cobro.
import { sumar, type Centavos } from './dinero';
import type { CargoProgramado } from './disponible';
import { fechasEnDias, sumarDias, ultimoDia, type Dia, type Mes } from './fechas';

export interface Cobro {
  concepto: string;
  monto: Centavos;
  dias: readonly number[];
  id?: string;
  /** Fechas de este ingreso que ya están en tus cuentas. */
  cobradas?: readonly Dia[];
}

export interface Evento {
  fecha: Dia;
  tipo: 'pago' | 'cobro';
  concepto: string;
  monto: Centavos;
  /** De dónde sale el pago (para poder marcarlo). En un cobro, `id` es el ingreso. */
  origen?: 'fijo' | 'deuda' | 'msi';
  id?: string;
  /** Pago hecho, o cobro que ya está en tus cuentas. */
  pagado: boolean;
}

/** Pagos y cobros de un mes, en orden. El día 30 o 31 cae en el último día de los meses cortos. */
export function eventosDelMes(mes: Mes, cargos: readonly CargoProgramado[], cobros: readonly Cobro[]): Evento[] {
  const desde = sumarDias(`${mes}-01`, -1);
  const hasta = `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`;
  const pagos = cargos.flatMap((c) =>
    fechasEnDias(desde, hasta, c.dias).map((fecha): Evento => ({ fecha, tipo: 'pago', concepto: c.concepto, monto: c.monto, origen: c.origen, id: c.id, pagado: !!c.pagadas?.includes(fecha) })),
  );
  const entradas = cobros.flatMap((c) => fechasEnDias(desde, hasta, c.dias).map((fecha): Evento => ({ fecha, tipo: 'cobro', concepto: c.concepto, monto: c.monto, id: c.id, pagado: !!c.cobradas?.includes(fecha) })));
  return [...entradas, ...pagos].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.tipo === b.tipo ? b.monto - a.monto : a.tipo === 'cobro' ? -1 : 1));
}

export interface DiaMes {
  dia: number;
  fecha: Dia;
  eventos: Evento[];
  /** Lo que falta por pagar ese día. */
  porPagar: Centavos;
  cobras: Centavos;
  /** Le falta un cobro por sumar a tus cuentas. */
  porCobrar: boolean;
  /** Tenía pagos y ya están todos marcados. */
  todoPagado: boolean;
}

/** Los días del mes con sus eventos, y cuántas casillas vacías van antes del día 1 (la semana empieza en lunes). */
export function cuadriculaMes(mes: Mes, eventos: readonly Evento[]): { vacias: number; dias: DiaMes[] } {
  const [a, m] = mes.split('-').map(Number);
  const dias = Array.from({ length: ultimoDia(mes) }, (_, i): DiaMes => {
    const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
    const suyos = eventos.filter((e) => e.fecha === fecha);
    const pagos = suyos.filter((e) => e.tipo === 'pago');
    return {
      dia: i + 1,
      fecha,
      eventos: suyos,
      porPagar: sumar(pagos.filter((e) => !e.pagado).map((e) => e.monto)),
      cobras: sumar(suyos.filter((e) => e.tipo === 'cobro').map((e) => e.monto)),
      porCobrar: suyos.some((e) => e.tipo === 'cobro' && !e.pagado),
      todoPagado: pagos.length > 0 && pagos.every((e) => e.pagado),
    };
  });
  return { vacias: (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7, dias };
}

/** El día que conviene mostrar al abrir: un cobro reciente sin sumar a tus cuentas; si no, lo siguiente que pagas; si no hay, tu siguiente cobro; si no, hoy (o el día 1). */
export function diaInicial(dias: readonly DiaMes[], hoy: Dia): Dia {
  const reciente = dias.find((d) => d.porCobrar && d.fecha <= hoy && d.fecha >= sumarDias(hoy, -3));
  if (reciente) return reciente.fecha;
  const futuros = dias.filter((d) => d.fecha >= hoy);
  return (futuros.find((d) => d.porPagar > 0) ?? futuros.find((d) => d.cobras > 0) ?? dias.find((d) => d.fecha === hoy) ?? dias[0]).fecha;
}
