// Interés compuesto, rendimiento real (Fisher) y TIR con fechas (XIRR).
import { aExacto, interesMensual, redondearACentavos, tasaEscalada, type Centavos } from './dinero';
import { diasEntre, type Dia } from './fechas';

/**
 * Valor futuro de aportaciones mensuales al final de cada mes, con capitalización mensual.
 * Ej.: $2,000 al mes al 10 % anual durante 120 meses = $409,689.96.
 */
export function valorFuturo(aportacionMensual: Centavos, tasaAnual: number, meses: number, saldoInicial: Centavos = 0): Centavos {
  if (!Number.isInteger(meses) || meses < 0) throw new Error('Los meses deben ser un entero no negativo.');
  const t = tasaEscalada(tasaAnual);
  const ap = aExacto(aportacionMensual);
  let s = aExacto(saldoInicial);
  for (let m = 0; m < meses; m++) s = s + interesMensual(s, t) + ap;
  return redondearACentavos(s);
}

/** Rendimiento real con la fórmula de Fisher: (1 + nominal) / (1 + inflación) − 1. No es la resta simple. */
export function rendimientoReal(nominal: number, inflacion: number): number {
  if (inflacion <= -1) throw new Error('Inflación inválida.');
  return (1 + nominal) / (1 + inflacion) - 1;
}

export interface EntradaRendimientoNeto {
  nominal: number;
  /** Comisión anual sobre el saldo (fracción). */
  comisionAnual?: number;
  /** Retención de ISR anual sobre el capital (fracción); 0 si el instrumento está exento (p. ej. PPR). */
  isrRetencion?: number;
  inflacion: number;
}

/** Nominal − comisiones − ISR, y después ajuste por inflación con Fisher. Siempre se muestra el real. */
export function rendimientoRealNeto(e: EntradaRendimientoNeto): { netoNominal: number; real: number } {
  const netoNominal = e.nominal - (e.comisionAnual ?? 0) - (e.isrRetencion ?? 0);
  return { netoNominal, real: rendimientoReal(netoNominal, e.inflacion) };
}

export interface Flujo {
  fecha: Dia;
  /** Negativo = aportación (sale de tu bolsillo); positivo = retiro o valor actual. */
  monto: Centavos;
}

/** TIR anual con fechas (como XIRR de Excel: base de 365 días). null si no hay solución. */
export function xirr(flujos: readonly Flujo[], estimacion = 0.1): number | null {
  if (flujos.length < 2) return null;
  if (!flujos.some((f) => f.monto > 0) || !flujos.some((f) => f.monto < 0)) return null;
  const d0 = flujos.reduce((a, f) => (f.fecha < a ? f.fecha : a), flujos[0].fecha);
  const t = flujos.map((f) => diasEntre(d0, f.fecha) / 365);
  const m = flujos.map((f) => f.monto / 100);
  const vpn = (r: number) => m.reduce((a, x, i) => a + x / Math.pow(1 + r, t[i]), 0);
  const dvpn = (r: number) => m.reduce((a, x, i) => a - (t[i] * x) / Math.pow(1 + r, t[i] + 1), 0);

  // Newton-Raphson.
  let r = estimacion;
  for (let k = 0; k < 100; k++) {
    const f = vpn(r);
    const df = dvpn(r);
    if (!Number.isFinite(f) || !Number.isFinite(df) || df === 0) break;
    const nr = r - f / df;
    if (nr <= -1) break;
    if (Math.abs(nr - r) < 1e-10) return nr;
    r = nr;
  }
  // Respaldo: bisección.
  let lo = -0.999999;
  let hi = 10;
  let flo = vpn(lo);
  const fhi = vpn(hi);
  if (flo * fhi > 0) return null;
  for (let k = 0; k < 300; k++) {
    const mid = (lo + hi) / 2;
    const fm = vpn(mid);
    if (Math.abs(fm) < 1e-9 || hi - lo < 1e-12) return mid;
    if (flo * fm < 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}
