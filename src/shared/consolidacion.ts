// ¿Conviene consolidar o transferir el saldo? Solo si el costo total baja (y no vuelves a usar la tarjeta).
// Compara pagar las deudas elegidas con el mismo pago mensual del crédito nuevo contra el crédito nuevo.
import { aExacto, interesMensual, multiplicarTasa, redondearACentavos, sumar, tasaEscalada, type Centavos } from './dinero';
import { simularPlan, type DeudaPlan } from './planDeudas';

export interface EntradaConsolidacion {
  deudas: readonly DeudaPlan[];
  /** Tasa anual del crédito nuevo (fracción). */
  tasaAnual: number;
  cobraIva: boolean;
  plazoMeses: number;
  /** Comisión por apertura o por transferencia, como fracción del monto (0.02 = 2 %). */
  comision: number;
  ivaIntereses: number;
}

export interface ResultadoConsolidacion {
  monto: Centavos;
  pagoMensual: Centavos;
  comision: Centavos;
  /** Intereses + IVA + comisión del crédito nuevo. */
  costoNuevo: Centavos;
  meses: number;
  /** Costo de seguir con tus deudas pagando el mismo monto al mes (null si así no se liquidan). */
  costoActual: Centavos | null;
  mesesActual: number | null;
  /** costoActual − costoNuevo (positivo = conviene). */
  ahorro: Centavos | null;
  conviene: boolean;
}

/** Pago fijo mensual de un crédito (amortización francesa), redondeado hacia arriba al centavo. */
export function pagoFijo(monto: Centavos, tasaAnual: number, meses: number, ivaSobreInteres = 0): Centavos {
  if (meses <= 0) throw new Error('El plazo debe ser de al menos un mes.');
  const r = (tasaAnual / 12) * (1 + ivaSobreInteres);
  if (r === 0) return Math.ceil(monto / meses);
  return Math.ceil((monto * r) / (1 - Math.pow(1 + r, -meses)));
}

export function evaluarConsolidacion(e: EntradaConsolidacion): ResultadoConsolidacion {
  const monto = sumar(e.deudas.map((d) => d.saldo));
  const iva = e.cobraIva ? e.ivaIntereses : 0;
  const pago = pagoFijo(monto, e.tasaAnual, e.plazoMeses, iva);
  const comision = redondearACentavos(multiplicarTasa(aExacto(monto), tasaEscalada(e.comision)));

  // Crédito nuevo, mes a mes con la misma precisión que el plan de deudas.
  const t = tasaEscalada(e.tasaAnual);
  const ivaE = tasaEscalada(iva);
  let saldo = aExacto(monto);
  let costo = 0n;
  let meses = 0;
  while (saldo > 0n && meses < 600) {
    meses++;
    const i = interesMensual(saldo, t);
    const v = multiplicarTasa(i, ivaE);
    saldo += i + v;
    costo += i + v;
    saldo -= saldo < aExacto(pago) ? saldo : aExacto(pago);
  }
  const costoNuevo = redondearACentavos(costo) + comision;

  const actual = simularPlan(e.deudas, pago, 'avalancha', { ivaIntereses: e.ivaIntereses });
  const costoActual = actual.meses === null ? null : actual.costoFinanciero;
  const ahorro = costoActual === null ? null : costoActual - costoNuevo;
  return { monto, pagoMensual: pago, comision, costoNuevo, meses, costoActual, mesesActual: actual.meses, ahorro, conviene: ahorro === null ? true : ahorro > 0 };
}
