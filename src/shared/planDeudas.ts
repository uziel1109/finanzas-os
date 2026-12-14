// Plan de salida de deudas: simulación mes a mes con avalancha o bola de nieve.
//
// Convención (la de las pruebas de aceptación):
//   1. Interés del mes = saldo al inicio del mes × tasa anual / 12 (× (1 + IVA) si cobra IVA sobre intereses).
//   2. Se pagan los mínimos de todas las deudas.
//   3. El excedente del presupuesto va a la deuda prioritaria; lo que sobra al liquidarla pasa a la siguiente ese mismo mes.
// Los saldos se llevan en alta precisión (millonésimas de centavo) y se redondean a centavos solo al reportar.
// Un banco redondea cada mes, así que su estado de cuenta puede diferir por algunos centavos.
import { aExacto, interesMensual, multiplicarTasa, redondearACentavos, tasaEscalada, type Centavos, type Exacto } from './dinero';

export type Estrategia = 'avalancha' | 'bolaDeNieve';

export interface DeudaPlan {
  id: string;
  nombre: string;
  saldo: Centavos;
  tasaAnual: number;
  cobraIva: boolean;
  /** Pago mínimo al mes (si pagas cada quincena, usa el equivalente mensual: `mensualizar`). */
  pagoMinimo: Centavos;
  /**
   * Los intereses ya están calculados en el contrato (muchos préstamos personales y de apps):
   * `saldo` es lo que falta por pagar con intereses incluidos y pagar antes no ahorra intereses.
   * Se simula sin interés y queda al final de la avalancha: el dinero extra rinde más en otra deuda.
   */
  interesesFijos?: boolean;
  /** Pago programado de cada mes del plan (líneas con varios créditos que van terminando); reemplaza a pagoMinimo. */
  calendario?: readonly Centavos[];
  /** La elegiste como prioridad: recibe el pago extra antes que las demás. */
  primero?: boolean;
}

/** Pago mínimo de una deuda en el mes m del plan (1 = el primero). */
export function minimoEnMes(d: DeudaPlan, m: number): Centavos {
  return d.calendario ? (d.calendario[m - 1] ?? 0) : d.pagoMinimo;
}

export interface OpcionesPlan {
  ivaIntereses: number;
  /** Límite de la simulación (por defecto 600 meses = 50 años). */
  maxMeses?: number;
  /** Guardar el detalle mes a mes (para gráficas y calendario). */
  detalle?: boolean;
  /**
   * Mes del plan (1, 2, …) desde el que se paga el presupuesto completo; antes solo los mínimos.
   * Sirve para juntar primero el colchón. Por defecto 1.
   */
  extraDesdeMes?: number;
}

export interface PagoMes {
  id: string;
  interes: Centavos;
  iva: Centavos;
  pago: Centavos;
  saldoFinal: Centavos;
}

export interface MesPlan {
  mes: number; // 1 = primer mes del plan
  pagos: PagoMes[];
  saldoTotal: Centavos;
}

export interface ResultadoDeuda {
  id: string;
  nombre: string;
  /** Mes del plan en que se liquida (1, 2, …) o null si no se liquida dentro del límite. */
  mesLiquidacion: number | null;
  intereses: Centavos;
  iva: Centavos;
  totalPagado: Centavos;
}

export type AdvertenciaPlan = 'presupuestoMenorQueMinimos' | 'noSeLiquida';

export interface ResultadoPlan {
  estrategia: Estrategia;
  /** Meses para liquidar todo, o null si no se logra dentro del límite. */
  meses: number | null;
  intereses: Centavos;
  iva: Centavos;
  /** Intereses + IVA. */
  costoFinanciero: Centavos;
  totalPagado: Centavos;
  porDeuda: ResultadoDeuda[];
  /** Ids en el orden en que se liquidan. */
  ordenLiquidacion: string[];
  advertencias: AdvertenciaPlan[];
  detalle?: MesPlan[];
}

interface Estado {
  d: DeudaPlan;
  saldo: Exacto;
  tasa: bigint; // tasa anual escalada, sin IVA (el IVA se calcula aparte para reportarlo)
  interes: Exacto;
  iva: Exacto;
  pagado: Exacto;
  mesLiquidacion: number | null;
}

/** Costo efectivo para ordenar en avalancha: tasa × (1 + IVA si aplica). Con intereses fijos, adelantar no ahorra: 0. */
function costoEfectivo(d: DeudaPlan, iva: number): number {
  if (d.interesesFijos) return 0;
  return d.tasaAnual * (d.cobraIva ? 1 + iva : 1);
}

function prioridad(estrategia: Estrategia, iva: number) {
  return (a: Estado, b: Estado): number => {
    if (!!a.d.primero !== !!b.d.primero) return a.d.primero ? -1 : 1;
    if (estrategia === 'avalancha') {
      const dc = costoEfectivo(b.d, iva) - costoEfectivo(a.d, iva);
      if (dc !== 0) return dc;
      return a.saldo < b.saldo ? -1 : a.saldo > b.saldo ? 1 : 0;
    }
    if (a.saldo !== b.saldo) return a.saldo < b.saldo ? -1 : 1;
    return costoEfectivo(b.d, iva) - costoEfectivo(a.d, iva);
  };
}

export function simularPlan(deudas: readonly DeudaPlan[], presupuestoMensual: Centavos, estrategia: Estrategia, op: OpcionesPlan): ResultadoPlan {
  const maxMeses = op.maxMeses ?? 600;
  const ivaE = tasaEscalada(op.ivaIntereses);
  const st: Estado[] = deudas.map((d) => ({
    d,
    saldo: aExacto(d.saldo),
    tasa: d.interesesFijos ? 0n : tasaEscalada(d.tasaAnual),
    interes: 0n,
    iva: 0n,
    pagado: 0n,
    mesLiquidacion: d.saldo <= 0 ? 0 : null,
  }));
  const advertencias = new Set<AdvertenciaPlan>();
  const detalle: MesPlan[] = [];
  const orden: string[] = [];
  let mes = 0;
  const pendientes = () => st.filter((s) => s.saldo > 0n);
  // Si la deuda crece sin control (los pagos no cubren ni los intereses), se corta: nunca se va a liquidar
  // y seguir 50 años produce cifras sin sentido.
  const limiteCrecimiento = st.reduce((a, s) => a + s.saldo, 0n) * 10n;

  while (pendientes().length > 0 && mes < maxMeses) {
    mes++;
    const delMes = new Map<string, { interes: Exacto; iva: Exacto; pago: Exacto }>();
    // 1. Intereses sobre el saldo al inicio del mes.
    for (const s of pendientes()) {
      const i = interesMensual(s.saldo, s.tasa);
      const v = s.d.cobraIva && !s.d.interesesFijos ? multiplicarTasa(i, ivaE) : 0n;
      s.saldo += i + v;
      s.interes += i;
      s.iva += v;
      delMes.set(s.d.id, { interes: i, iva: v, pago: 0n });
    }
    // 2. Mínimos (en orden de prioridad, por si el presupuesto no alcanza).
    const soloMinimos = mes < (op.extraDesdeMes ?? 1);
    let disponible = soloMinimos
      ? pendientes().reduce((a, s) => a + (aExacto(minimoEnMes(s.d, mes)) < s.saldo ? aExacto(minimoEnMes(s.d, mes)) : s.saldo), 0n)
      : aExacto(presupuestoMensual);
    const ordenadas = pendientes().sort(prioridad(estrategia, op.ivaIntereses));
    for (const s of ordenadas) {
      const min = aExacto(minimoEnMes(s.d, mes));
      const p = [min, s.saldo, disponible].reduce((a, b) => (a < b ? a : b));
      if (p < min && p < s.saldo) advertencias.add('presupuestoMenorQueMinimos');
      s.saldo -= p;
      s.pagado += p;
      disponible -= p;
      delMes.get(s.d.id)!.pago += p;
    }
    // 3. Excedente a la deuda prioritaria, en cascada.
    for (const s of pendientes().sort(prioridad(estrategia, op.ivaIntereses))) {
      if (disponible <= 0n) break;
      const p = s.saldo < disponible ? s.saldo : disponible;
      s.saldo -= p;
      s.pagado += p;
      disponible -= p;
      delMes.get(s.d.id)!.pago += p;
    }
    for (const s of st) {
      if (s.mesLiquidacion === null && s.saldo <= 0n) {
        s.mesLiquidacion = mes;
        orden.push(s.d.id);
      }
    }
    const saldoTotal = st.reduce((a, s) => a + s.saldo, 0n);
    if (op.detalle) {
      const pagos: PagoMes[] = [...delMes.entries()].map(([id, x]) => ({
        id,
        interes: redondearACentavos(x.interes),
        iva: redondearACentavos(x.iva),
        pago: redondearACentavos(x.pago),
        saldoFinal: redondearACentavos(st.find((s) => s.d.id === id)!.saldo),
      }));
      detalle.push({ mes, pagos, saldoTotal: redondearACentavos(saldoTotal) });
    }
    if (saldoTotal > limiteCrecimiento) break;
  }
  if (pendientes().length > 0) advertencias.add('noSeLiquida');

  const tot = (f: (s: Estado) => Exacto) => st.reduce((a, s) => a + f(s), 0n);
  const intereses = tot((s) => s.interes);
  const iva = tot((s) => s.iva);
  return {
    estrategia,
    meses: pendientes().length > 0 ? null : mes,
    intereses: redondearACentavos(intereses),
    iva: redondearACentavos(iva),
    costoFinanciero: redondearACentavos(intereses + iva),
    totalPagado: redondearACentavos(tot((s) => s.pagado)),
    porDeuda: st.map((s) => ({
      id: s.d.id,
      nombre: s.d.nombre,
      mesLiquidacion: s.mesLiquidacion,
      intereses: redondearACentavos(s.interes),
      iva: redondearACentavos(s.iva),
      totalPagado: redondearACentavos(s.pagado),
    })),
    ordenLiquidacion: orden,
    advertencias: [...advertencias],
    detalle: op.detalle ? detalle : undefined,
  };
}

/** Una sola deuda con un pago fijo al mes. */
export function simularDeuda(d: Omit<DeudaPlan, 'pagoMinimo'>, pagoMensual: Centavos, op: OpcionesPlan): ResultadoPlan {
  return simularPlan([{ ...d, pagoMinimo: pagoMensual }], pagoMensual, 'avalancha', op);
}

/** Avalancha contra bola de nieve con el mismo presupuesto: cuánto cuesta cada una y la diferencia. */
export function compararEstrategias(deudas: readonly DeudaPlan[], presupuestoMensual: Centavos, op: OpcionesPlan) {
  const avalancha = simularPlan(deudas, presupuestoMensual, 'avalancha', op);
  const bolaDeNieve = simularPlan(deudas, presupuestoMensual, 'bolaDeNieve', op);
  return { avalancha, bolaDeNieve, ahorroAvalancha: bolaDeNieve.costoFinanciero - avalancha.costoFinanciero };
}

/** Simulador "pago mínimo contra pagar $X". */
export function compararPagos(d: Omit<DeudaPlan, 'pagoMinimo'>, pagoA: Centavos, pagoB: Centavos, op: OpcionesPlan) {
  const a = simularDeuda(d, pagoA, op);
  const b = simularDeuda(d, pagoB, op);
  return { a, b, ahorro: a.meses !== null && b.meses !== null ? a.costoFinanciero - b.costoFinanciero : null, mesesMenos: a.meses !== null && b.meses !== null ? a.meses - b.meses : null };
}
