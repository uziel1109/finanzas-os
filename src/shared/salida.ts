// Plan de salida de deudas con tus deudas reales: estrategia elegida, pago extra y (opcional) esperar a
// tener el colchón de 1 mes antes de empezar el pago extra. Devuelve fechas por deuda y la comparación.
import { sumar, type Centavos } from './dinero';
import type { ClaseDeuda } from './deudas';
import type { DeudaDx } from './diagnostico';
import { sumarMeses, type Mes } from './fechas';
import { mensualizar } from './frecuencias';
import { compararEstrategias, minimoEnMes, type DeudaPlan, type Estrategia, type ResultadoPlan } from './planDeudas';

export interface EntradaSalida {
  deudas: readonly DeudaDx[];
  clases: ReadonlyMap<string, ClaseDeuda>;
  /** Pago extra al mes sobre los mínimos. */
  extra: Centavos;
  estrategia: Estrategia;
  /** Meses de solo mínimos antes del pago extra (para juntar el colchón). */
  mesesSoloMinimos: number;
  /** Mes del diagnóstico; el plan empieza el mes siguiente. */
  mes: Mes;
  ivaIntereses: number;
  /** Pagos programados de las líneas con varios créditos (por id de deuda; índice 0 = primer mes del plan). */
  calendarios?: ReadonlyMap<string, readonly Centavos[]>;
  /** Deuda que elegiste como prioridad para el pago extra. */
  prioritaria?: string | null;
}

export interface DeudaEnPlan {
  id: string;
  nombre: string;
  clase: ClaseDeuda;
  saldo: Centavos;
  mesLiquidacion: number | null;
  fecha: Mes | null;
  intereses: Centavos;
}

export interface PlanSalida {
  /** Deudas incluidas: todas menos hipoteca y tarjetas que se pagan completas. */
  deudas: DeudaPlan[];
  minimos: Centavos;
  pagoMensual: Centavos;
  inicio: Mes;
  elegido: ResultadoPlan;
  avalancha: ResultadoPlan;
  bolaDeNieve: ResultadoPlan;
  /** Cuánto más cuesta bola de nieve que avalancha (negativo si es al revés). */
  ahorroAvalancha: Centavos;
  porDeuda: DeudaEnPlan[];
  /** Mes en que ya no quedan deudas tóxicas ni caras (nivel sano de costo). */
  fechaSinCaras: Mes | null;
  /** Mes en que terminas todas las incluidas. */
  fechaLibre: Mes | null;
}

export function planDeSalida(e: EntradaSalida): PlanSalida {
  const incluidas = e.deudas.filter((d) => d.saldo > 0 && d.ambito === 'personal' && d.tipo !== 'hipotecario' && !(d.tipo === 'tarjeta' && d.totalero));
  const deudas: DeudaPlan[] = incluidas.map((d) => ({ id: d.id, nombre: d.acreedor, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: mensualizar(d.pagoMinimo, d.periodicidad), interesesFijos: d.interesesFijos, calendario: e.calendarios?.get(d.id), primero: !!e.prioritaria && e.prioritaria === d.id }));
  const minimos = sumar(deudas.map((d) => d.pagoMinimo));
  const pagoMensual = minimos + Math.max(0, e.extra);
  const inicio = sumarMeses(e.mes, 1);
  const { avalancha, bolaDeNieve, ahorroAvalancha } = compararEstrategias(deudas, pagoMensual, { ivaIntereses: e.ivaIntereses, detalle: true, extraDesdeMes: e.mesesSoloMinimos + 1 });
  const elegido = e.estrategia === 'avalancha' ? avalancha : bolaDeNieve;
  const fecha = (m: number | null) => (m === null ? null : sumarMeses(inicio, m - 1));
  const porDeuda: DeudaEnPlan[] = elegido.porDeuda.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    clase: e.clases.get(p.id) ?? 'manejable',
    saldo: deudas.find((d) => d.id === p.id)!.saldo,
    mesLiquidacion: p.mesLiquidacion,
    fecha: fecha(p.mesLiquidacion),
    intereses: p.intereses + p.iva,
  }));
  const caras = porDeuda.filter((d) => d.clase !== 'manejable');
  const fechaSinCaras = caras.length === 0 ? null : caras.some((d) => d.mesLiquidacion === null) ? null : fecha(Math.max(...caras.map((d) => d.mesLiquidacion!)));
  return { deudas, minimos, pagoMensual, inicio, elegido, avalancha, bolaDeNieve, ahorroAvalancha, porDeuda, fechaSinCaras, fechaLibre: fecha(elegido.meses) };
}

// ---------------------------------------------------------------------------------------------------------
// Qué hacer con cada deuda: "paga el mínimo de esta, enfócate en liquidar esta otra y al terminarla liberas $X".
// Sale de la misma simulación del plan (mes a mes), así que siempre coincide con las fechas que muestra la app.

export type AccionDeuda = 'foco' | 'minimo' | 'fijo';

export interface InstruccionDeuda {
  id: string;
  nombre: string;
  clase: ClaseDeuda;
  /** Lo que le pagas al mes desde que empieza el pago extra. */
  pago: Centavos;
  minimo: Centavos;
  extra: Centavos;
  /** foco: recibe el pago extra; minimo: solo el mínimo por ahora; fijo: intereses ya incluidos, adelantar no ahorra. */
  accion: AccionDeuda;
  fecha: Mes | null;
  /** Lugar en el orden de liquidación (1 = la primera). */
  turno: number | null;
}

export interface PasoCascada {
  id: string;
  nombre: string;
  fecha: Mes | null;
  /** Pago mensual que dejas de hacer al liquidarla. */
  libera: Centavos;
  /** Suma de pagos liberados hasta ese momento. */
  acumulado: Centavos;
  /** A cuál deuda pasa ese dinero (null = a tu fondo de emergencia). */
  siguiente: string | null;
}

export interface InstruccionesSalida {
  /** Primer mes en que se paga el extra (o el primero del plan si no hay que esperar). */
  mes: Mes;
  /** Meses previos solo con mínimos (para juntar el colchón). */
  mesesColchon: number;
  extra: Centavos;
  foco: InstruccionDeuda | null;
  deudas: InstruccionDeuda[];
  cascada: PasoCascada[];
  /** Al terminar todas: lo que dejas de pagar al mes. */
  totalLiberado: Centavos;
}

export function instruccionesSalida(plan: PlanSalida, mesesSoloMinimos: number): InstruccionesSalida {
  const k = Math.max(1, mesesSoloMinimos + 1);
  const det = plan.elegido.detalle ?? [];
  const mesK = det[Math.min(k, det.length) - 1];
  const extraTotal = plan.pagoMensual - plan.minimos;
  const turnos = [...plan.porDeuda].sort((a, b) => (a.mesLiquidacion ?? 1e9) - (b.mesLiquidacion ?? 1e9)).map((d) => d.id);
  const deudas: InstruccionDeuda[] = plan.deudas.map((d) => {
    const p = mesK?.pagos.find((x) => x.id === d.id);
    const pd = plan.porDeuda.find((x) => x.id === d.id)!;
    const pago = p ? p.pago : d.pagoMinimo;
    const extra = Math.max(0, pago - d.pagoMinimo);
    const accion: AccionDeuda = d.interesesFijos ? 'fijo' : extra > 0 ? 'foco' : 'minimo';
    return { id: d.id, nombre: d.nombre, clase: pd.clase, pago, minimo: d.pagoMinimo, extra, accion, fecha: pd.fecha, turno: turnos.indexOf(d.id) + 1 || null };
  });
  // El foco es la que recibe más extra ese mes (si una se liquida a medio mes, el resto pasa a la siguiente).
  const conExtra = deudas.filter((d) => d.extra > 0).sort((a, b) => b.extra - a.extra);
  const foco = extraTotal > 0 ? (conExtra[0] ?? null) : null;
  for (const d of deudas) if (d.accion === 'foco' && d !== foco) d.accion = 'minimo';
  const orden = [...deudas].sort((a, b) => (a === foco ? -1 : b === foco ? 1 : (a.turno ?? 1e9) - (b.turno ?? 1e9)));
  const porFecha = [...plan.porDeuda].sort((a, b) => (a.mesLiquidacion ?? 1e9) - (b.mesLiquidacion ?? 1e9));
  let acumulado = 0;
  const cascada: PasoCascada[] = porFecha.map((d, i) => {
    const libera = plan.deudas.find((x) => x.id === d.id)!.pagoMinimo;
    acumulado += libera;
    const sig = porFecha.slice(i + 1).find((x) => x.mesLiquidacion === null || d.mesLiquidacion === null || x.mesLiquidacion > d.mesLiquidacion);
    return { id: d.id, nombre: d.nombre, fecha: d.fecha, libera, acumulado, siguiente: sig?.nombre ?? null };
  });
  return { mes: sumarMeses(plan.inicio, k - 1), mesesColchon: Math.max(0, mesesSoloMinimos), extra: Math.max(0, extraTotal), foco, deudas: orden, cascada, totalLiberado: plan.pagoMensual };
}

// ---------------------------------------------------------------------------------------------------------
// Calendario de pagos de un mes del plan: cuánto le pagas a cada deuda y qué día (las quincenales, en dos pagos).

export interface CalendarioDeuda {
  periodicidad: 'semanal' | 'quincenal' | 'mensual';
  /** Días del mes en que se paga (vacío si no lo capturaste). */
  dias: readonly number[];
}

export interface PagoProgramado {
  id: string;
  nombre: string;
  /** Día del mes (null si no tiene día capturado o es semanal). */
  dia: number | null;
  monto: Centavos;
  minimo: Centavos;
  extra: Centavos;
  fijo: boolean;
  semanal: boolean;
}

export interface PagosDelMes {
  mes: Mes;
  pagos: PagoProgramado[];
  total: Centavos;
  obligatorio: Centavos;
  extra: Centavos;
}

/**
 * Pagos del mes n del plan (1 = el primero), con su día. Coinciden con la simulación del plan.
 * n = 0 es el mes en curso (antes de que empiece el plan): los pagos de siempre, sin extra.
 */
export function pagosDelMes(plan: PlanSalida, n: number, calendario: ReadonlyMap<string, CalendarioDeuda>): PagosDelMes {
  const lista = n === 0 ? plan.deudas.map((d) => ({ id: d.id, pago: d.pagoMinimo })) : (plan.elegido.detalle?.[n - 1]?.pagos ?? []);
  const minimoDe = (d: DeudaPlan) => minimoEnMes(d, Math.max(1, n));
  const pagos: PagoProgramado[] = [];
  for (const p of lista) {
    if (p.pago <= 0) continue;
    const d = plan.deudas.find((x) => x.id === p.id)!;
    const minimo = Math.min(minimoDe(d), p.pago);
    const extra = p.pago - minimo;
    const cal = calendario.get(p.id);
    const base = { id: p.id, nombre: d.nombre, fijo: !!d.interesesFijos, semanal: cal?.periodicidad === 'semanal' };
    const dias = [...(cal?.dias ?? [])].sort((a, b) => a - b);
    if (cal?.periodicidad === 'quincenal' && dias.length >= 2) {
      const mitad = (x: Centavos) => Math.round(x / 2);
      pagos.push({ ...base, dia: dias[0], monto: mitad(p.pago), minimo: mitad(minimo), extra: mitad(p.pago) - mitad(minimo) });
      pagos.push({ ...base, dia: dias[1], monto: p.pago - mitad(p.pago), minimo: minimo - mitad(minimo), extra: p.pago - mitad(p.pago) - (minimo - mitad(minimo)) });
    } else {
      pagos.push({ ...base, dia: cal?.periodicidad === 'semanal' ? null : (dias[0] ?? null), monto: p.pago, minimo, extra });
    }
  }
  pagos.sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99));
  return {
    mes: sumarMeses(plan.inicio, n - 1),
    pagos,
    total: sumar(pagos.map((x) => x.monto)),
    obligatorio: sumar(pagos.map((x) => x.minimo)),
    extra: sumar(pagos.map((x) => x.extra)),
  };
}
