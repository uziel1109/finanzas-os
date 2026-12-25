// "Dinero intocable": nunca confundir el dinero que tienes con el que puedes permitirte gastar.
// Del dinero líquido personal se separa lo comprometido hasta el siguiente cobro (gastos fijos,
// pagos de deudas, MSI), lo apartado en sobres intocables y una reserva para lo esencial.
import { sumar, type Centavos } from './dinero';
import { diasEntre, fechasEnDias, type Dia } from './fechas';

export interface CuentaDisponible {
  nombre: string;
  saldo: Centavos;
  tipo: 'efectivo' | 'debito' | 'credito' | 'inversion';
  /** Dinero del colchón o del fondo de emergencia: no se gasta. */
  esColchon?: boolean;
  /** Monedero de vales o prestación con uso limitado: no es efectivo. */
  restringida?: boolean;
  ambito?: 'personal' | 'negocio';
}

/** Un cargo que se repite en ciertos días del mes (renta el 1, tarjeta el 20, préstamo cada quincena…). */
export interface CargoProgramado {
  concepto: string;
  monto: Centavos;
  dias: readonly number[];
  /** Fila de donde sale (para poder marcarlo como pagado). */
  id?: string;
  origen?: 'fijo' | 'deuda' | 'msi';
  /** Fechas de este cargo que ya pagaste (marcadas en la app): no se vuelven a apartar. */
  pagadas?: readonly Dia[];
}

/** Un ingreso menor a esta parte del más grande no marca el fin de tu quincena. */
const COBRO_CHICO = 0.25;

/**
 * Los días que de verdad marcan tu quincena. Un ingreso chico (un apoyo de $600 junto a un sueldo de $9,000) no cuenta:
 * si contara, la app creería que el dinero solo tiene que durar hasta ese día y no apartaría los pagos que siguen.
 */
export function diasDeCobro(ingresos: readonly { monto: Centavos; diasPago?: readonly number[] | null }[]): number[] {
  const mayor = Math.max(0, ...ingresos.filter((i) => i.diasPago?.length).map((i) => i.monto));
  return [...new Set(ingresos.filter((i) => i.monto >= mayor * COBRO_CHICO).flatMap((i) => i.diasPago ?? []))];
}

/** Por qué no alcanza: el saldo no cuadra (una cuenta en negativo), faltan los pagos o solo falta para el súper. */
export function motivoFaltante(r: Pick<ResultadoDisponible, 'comprometido' | 'apartado' | 'enCuentas' | 'faltante'>, cuentas: readonly CuentaDisponible[]): 'saldo' | 'pagos' | 'super' | null {
  if (cuentas.some((c) => (c.tipo === 'debito' || c.tipo === 'efectivo') && (c.ambito ?? 'personal') === 'personal' && c.saldo < 0)) return 'saldo';
  if (r.faltante <= 0) return null;
  return r.enCuentas < r.comprometido + r.apartado ? 'pagos' : 'super';
}

/**
 * Fechas de pago de una deuda ya cubiertas por los pagos que marcaste: en cada mes, si hay k pagos de ese mes
 * (aunque los hayas hecho antes de tiempo), quedan cubiertas sus primeras k fechas.
 */
export function fechasPagadas(fechas: readonly Dia[], pagos: readonly { periodo: string | null; fecha: Dia }[]): Dia[] {
  const porMes = new Map<string, number>();
  for (const p of pagos) {
    const m = p.periodo ?? p.fecha.slice(0, 7);
    porMes.set(m, (porMes.get(m) ?? 0) + 1);
  }
  const vistos = new Map<string, number>();
  const out: Dia[] = [];
  for (const f of [...fechas].sort()) {
    const m = f.slice(0, 7);
    const n = vistos.get(m) ?? 0;
    if (n < (porMes.get(m) ?? 0)) out.push(f);
    vistos.set(m, n + 1);
  }
  return out;
}

export interface Sobre {
  nombre: string;
  monto: Centavos;
  intocable: boolean;
}

export interface EntradaDisponible {
  hoy: Dia;
  proximoCobro: Dia;
  cuentas: readonly CuentaDisponible[];
  cargos: readonly CargoProgramado[];
  sobres?: readonly Sobre[];
  /** Lo que necesitas para comer y moverte hasta el cobro (supermercado, transporte…). */
  reservaEsenciales?: Centavos;
  /** Saldo de vales que puede cubrir parte de esa reserva (no se gasta en otra cosa). */
  valesParaEsenciales?: Centavos;
}

export interface Comprometido {
  concepto: string;
  monto: Centavos;
  fecha: Dia;
}

export interface ResultadoDisponible {
  /** Efectivo y débito personales, sin colchón ni monederos restringidos. */
  enCuentas: Centavos;
  comprometido: Centavos;
  detalleComprometido: Comprometido[];
  apartado: Centavos;
  reserva: Centavos;
  /** Lo que de verdad puedes gastar hasta el próximo cobro (0 si no alcanza). */
  libre: Centavos;
  /** Cuánto falta para cubrir todo, si no alcanza. */
  faltante: Centavos;
  dias: number;
  librePorDia: Centavos;
}

export function dineroLibre(e: EntradaDisponible): ResultadoDisponible {
  const liquidas = e.cuentas.filter((c) => (c.tipo === 'efectivo' || c.tipo === 'debito') && !c.esColchon && !c.restringida && (c.ambito ?? 'personal') === 'personal');
  const enCuentas = sumar(liquidas.map((c) => c.saldo));
  // Cargos desde mañana hasta el día del cobro, incluido: el cobro puede llegar tarde en el día.
  const detalle: Comprometido[] = e.cargos
    .flatMap((c) => fechasEnDias(e.hoy, e.proximoCobro, c.dias).filter((fecha) => !c.pagadas?.includes(fecha)).map((fecha) => ({ concepto: c.concepto, monto: c.monto, fecha })))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const comprometido = sumar(detalle.map((d) => d.monto));
  const apartado = sumar((e.sobres ?? []).filter((s) => s.intocable).map((s) => s.monto));
  const reserva = Math.max(0, (e.reservaEsenciales ?? 0) - (e.valesParaEsenciales ?? 0));
  const resto = enCuentas - comprometido - apartado - reserva;
  const dias = Math.max(1, diasEntre(e.hoy, e.proximoCobro));
  const libre = Math.max(0, resto);
  return { enCuentas, comprometido, detalleComprometido: detalle, apartado, reserva, libre, faltante: Math.max(0, -resto), dias, librePorDia: Math.floor(libre / dias) };
}

export interface RespuestaAlcanza {
  alcanza: boolean;
  /** Lo libre que quedaría después del gasto (negativo si no alcanza). */
  quedaria: Centavos;
  /** Fracción de lo libre que se usaría. */
  usa: number | null;
}

/** "¿Me alcanza para gastar $X hoy?" con lo libre hasta el próximo cobro. */
export function meAlcanza(monto: Centavos, r: ResultadoDisponible): RespuestaAlcanza {
  const quedaria = r.libre - monto;
  return { alcanza: quedaria >= 0, quedaria, usa: r.libre > 0 ? monto / r.libre : null };
}
