// Deudas: costo real anual, clasificación (tóxica, cara, manejable) y señales de espiral de deuda.
import { compararFraccion, type Centavos } from './dinero';
import type { Valores } from './parametros';

export type TipoDeuda = 'tarjeta' | 'prestamoPersonal' | 'appPrestamos' | 'nomina' | 'automotriz' | 'hipotecario' | 'familiar' | 'empeno' | 'otro';

/** Revolvente: el saldo se puede volver a usar (tarjetas). */
export const ES_REVOLVENTE: Record<TipoDeuda, boolean> = {
  tarjeta: true,
  prestamoPersonal: false,
  appPrestamos: false,
  nomina: false,
  automotriz: false,
  hipotecario: false,
  familiar: false,
  empeno: false,
  otro: false,
};

export const TIPOS_DEUDA = Object.keys(ES_REVOLVENTE) as TipoDeuda[];

export interface Deuda {
  id: string;
  acreedor: string;
  tipo: TipoDeuda;
  saldo: Centavos;
  /** Tasa anual ordinaria como fracción (0.72 = 72 %). */
  tasaAnual: number;
  cobraIva: boolean;
  pagoMinimo: Centavos;
  /** Pago para no generar intereses (tarjetas). */
  pagoNoIntereses?: Centavos;
  limiteCredito?: Centavos;
  /** Comisiones, anualidad y seguros que cobra al año. */
  cargosAnuales?: Centavos;
  diaCorte?: number;
  diaLimitePago?: number;
  /** La pago completa cada mes (totalero): no genera intereses. */
  totalero?: boolean;
}

export type ClaseDeuda = 'toxica' | 'cara' | 'manejable';

/**
 * Costo real anual como fracción: tasa × (1 + IVA si aplica) + cargos anuales / saldo.
 * Es una ESTIMACIÓN: supone que el saldo se mantiene durante el año.
 */
export function costoRealAnual(d: Pick<Deuda, 'tasaAnual' | 'cobraIva' | 'cargosAnuales' | 'saldo'>, ivaIntereses: number): number {
  const tasa = d.tasaAnual * (d.cobraIva ? 1 + ivaIntereses : 1);
  const cargos = d.cargosAnuales && d.saldo > 0 ? d.cargosAnuales / d.saldo : 0;
  return tasa + cargos;
}

/** Tóxica: más de 30 %. Cara: más de 15 % y hasta 30 %. Manejable: 15 % o menos (umbrales editables). */
export function clasificarCosto(costo: number, v: Pick<Valores, 'deuda_toxica_mas_de' | 'deuda_cara_mas_de'>): ClaseDeuda {
  // Se compara en puntos base para que 30.00 % exacto no dependa del redondeo de float.
  const bp = Math.round(costo * 10_000);
  if (bp > Math.round(v.deuda_toxica_mas_de * 10_000)) return 'toxica';
  if (bp > Math.round(v.deuda_cara_mas_de * 10_000)) return 'cara';
  return 'manejable';
}

export function clasificarDeuda(d: Deuda, v: Valores): { costo: number; clase: ClaseDeuda } {
  const costo = d.totalero ? 0 : costoRealAnual(d, v.iva_intereses);
  return { costo, clase: clasificarCosto(costo, v) };
}

export const NOMBRE_CLASE: Record<ClaseDeuda, string> = { toxica: 'Tóxica', cara: 'Cara', manejable: 'Manejable' };

// ---------- Espiral de deuda ----------

export interface CorteMensual {
  mes: string;
  saldo: Centavos;
  pagado: Centavos;
  pagoMinimo: Centavos;
}

export type SenalEspiral = 'soloMinimo' | 'saldoNoBaja' | 'tarjetaPagaTarjeta' | 'usoTarjetasAlto';

export interface EntradaEspiral {
  /** Historial por deuda revolvente, del mes más antiguo al más reciente. */
  historial: Record<string, readonly CorteMensual[]>;
  saldoTarjetas: Centavos;
  limiteTarjetas: Centavos;
  /** Se detectó un pago de tarjeta hecho con otra tarjeta o con un préstamo. */
  pagoConCredito: boolean;
}

export function detectarEspiral(e: EntradaEspiral, v: Valores): { senal: SenalEspiral; deudaId?: string }[] {
  const senales: { senal: SenalEspiral; deudaId?: string }[] = [];
  const n = Math.round(v.espiral_meses_saldo);
  for (const [id, h] of Object.entries(e.historial)) {
    const ultimos = h.slice(-n);
    if (ultimos.length >= n && ultimos.every((c) => c.saldo > 0 && c.pagado <= c.pagoMinimo)) senales.push({ senal: 'soloMinimo', deudaId: id });
    // Saldo que no baja: el saldo actual es igual o mayor que el de hace n meses.
    if (h.length > n && h[h.length - 1].saldo >= h[h.length - 1 - n].saldo && h[h.length - 1].saldo > 0) senales.push({ senal: 'saldoNoBaja', deudaId: id });
  }
  if (e.pagoConCredito) senales.push({ senal: 'tarjetaPagaTarjeta' });
  if (e.limiteTarjetas > 0 && compararFraccion(e.saldoTarjetas, e.limiteTarjetas, v.espiral_uso_tarjetas) > 0) senales.push({ senal: 'usoTarjetasAlto' });
  return senales;
}

export interface FlagsEspiral {
  acreedor: string;
  tipo: TipoDeuda;
  saldo: Centavos;
  limiteCredito?: Centavos | null;
  totalero?: boolean;
  soloMinimo?: boolean;
  saldoCreciente?: boolean;
  pagadaConCredito?: boolean;
}

export interface SenalDetectada {
  senal: SenalEspiral;
  titulo: string;
  detalle: string;
}

/** Señales de espiral de deuda con lo que respondiste en el diagnóstico (sin historial de pagos todavía). */
export function senalesEspiral(deudas: readonly FlagsEspiral[], v: Valores): SenalDetectada[] {
  const activas = deudas.filter((d) => d.saldo > 0);
  const nombres = (xs: FlagsEspiral[]) => xs.map((d) => d.acreedor).join(', ');
  const out: SenalDetectada[] = [];
  const minimo = activas.filter((d) => d.soloMinimo && !d.totalero);
  if (minimo.length) out.push({ senal: 'soloMinimo', titulo: 'Pagas solo el mínimo', detalle: `${nombres(minimo)}: con el mínimo casi todo se va en intereses y el saldo apenas baja.` });
  const crece = activas.filter((d) => d.saldoCreciente);
  if (crece.length) out.push({ senal: 'saldoNoBaja', titulo: 'El saldo no baja', detalle: `${nombres(crece)}: sube aunque pagas. Deja de usarla para compras nuevas.` });
  const conCredito = activas.filter((d) => d.pagadaConCredito);
  if (conCredito.length) out.push({ senal: 'tarjetaPagaTarjeta', titulo: 'Pagas una deuda con otra', detalle: `${nombres(conCredito)}: solo cambia la deuda de lugar y suma intereses.` });
  const tarjetas = activas.filter((d) => d.tipo === 'tarjeta' && (d.limiteCredito ?? 0) > 0);
  const saldo = tarjetas.reduce((a, d) => a + d.saldo, 0);
  const limite = tarjetas.reduce((a, d) => a + (d.limiteCredito ?? 0), 0);
  if (limite > 0 && compararFraccion(saldo, limite, v.espiral_uso_tarjetas) > 0) {
    out.push({ senal: 'usoTarjetasAlto', titulo: `Usas el ${Math.round((saldo / limite) * 100)} % de tus tarjetas`, detalle: `Arriba de ${Math.round(v.espiral_uso_tarjetas * 100)} % es señal de espiral y pesa en tu Buró.` });
  }
  return out;
}
