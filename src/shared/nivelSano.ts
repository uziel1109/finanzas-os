// Nivel sano de deuda: condición para pasar de pagar deudas a fondo de emergencia y luego a invertir.
// Se cumple cuando las 5 condiciones se mantienen durante N meses seguidos (2 por defecto).
import { compararFraccion, type Centavos } from './dinero';
import { ES_REVOLVENTE, type TipoDeuda } from './deudas';
import { mesesEntre, type Mes } from './fechas';
import type { Valores } from './parametros';

export interface DeudaEnMes {
  id: string;
  nombre: string;
  tipo: TipoDeuda;
  saldo: Centavos;
  /** Costo real anual (fracción) calculado con `costoRealAnual`. */
  costoRealAnual: number;
  /** Tarjeta pagada completa ese mes. */
  totalero?: boolean;
  /** Compra a meses sin intereses vigente. */
  esMsi?: boolean;
}

/** Foto de un mes cerrado. */
export interface FotoMes {
  mes: Mes;
  ingresoNeto: Centavos;
  pagosDeudaConsumo: Centavos;
  saldoTarjetas: Centavos;
  limiteTarjetas: Centavos;
  fondoLiquido: Centavos;
  gastosEsenciales: Centavos;
  /** Pagos que se hicieron después de la fecha límite en ese mes. */
  atrasos: number;
  deudas: readonly DeudaEnMes[];
}

export type CondicionId = 'sinDeudaCara' | 'pagosConsumo' | 'usoTarjetas' | 'sinAtrasos' | 'colchon';

export interface Condicion {
  id: CondicionId;
  texto: string;
  cumple: boolean;
}

const bp = (f: number) => Math.round(f * 10_000);

/** Deudas que impiden el nivel sano: costo real mayor al máximo, salvo tarjetas totaleras y MSI vigentes. */
export function deudasCaras(deudas: readonly DeudaEnMes[], v: Pick<Valores, 'ns_costo_max'>): DeudaEnMes[] {
  return deudas.filter((d) => d.saldo > 0 && !d.esMsi && !(d.totalero && d.tipo === 'tarjeta') && bp(d.costoRealAnual) > bp(v.ns_costo_max));
}

/** Deudas revolventes (tarjetas) que hoy cuestan más que el máximo y no se pagan completas. */
export function revolventesCaras(deudas: readonly DeudaEnMes[], v: Pick<Valores, 'ns_costo_max'>): DeudaEnMes[] {
  return deudasCaras(deudas, v).filter((d) => ES_REVOLVENTE[d.tipo]);
}

export function condicionesDelMes(fotos: readonly FotoMes[], i: number, v: Valores): Condicion[] {
  const f = fotos[i];
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const nAtraso = Math.max(1, Math.round(v.ns_meses_sin_atraso));
  const ventana = fotos.slice(Math.max(0, i - nAtraso + 1), i + 1);
  return [
    { id: 'sinDeudaCara', texto: `Sin deudas con costo real mayor a ${pct(v.ns_costo_max)} (salvo tarjetas que pagas completas y MSI)`, cumple: deudasCaras(f.deudas, v).length === 0 },
    { id: 'pagosConsumo', texto: `Pagos de deuda de consumo de ${pct(v.ns_deuda_consumo_max)} o menos de tu ingreso`, cumple: f.ingresoNeto > 0 && compararFraccion(f.pagosDeudaConsumo, f.ingresoNeto, v.ns_deuda_consumo_max) <= 0 },
    { id: 'usoTarjetas', texto: `Uso de tarjetas de ${pct(v.ns_uso_tarjetas_max)} o menos de su límite`, cumple: f.limiteTarjetas <= 0 ? f.saldoTarjetas <= 0 : compararFraccion(f.saldoTarjetas, f.limiteTarjetas, v.ns_uso_tarjetas_max) <= 0 },
    { id: 'sinAtrasos', texto: `Sin pagos atrasados en los últimos ${nAtraso} meses`, cumple: ventana.every((x) => x.atrasos === 0) },
    { id: 'colchon', texto: `Colchón de al menos ${v.colchon_minimo_meses} mes de gastos esenciales`, cumple: f.gastosEsenciales > 0 && compararFraccion(f.fondoLiquido, f.gastosEsenciales, v.colchon_minimo_meses) >= 0 },
  ];
}

export interface EvaluacionNivelSano {
  /** Condiciones del mes más reciente. */
  condiciones: Condicion[];
  cumpleEsteMes: boolean;
  /** Meses seguidos (hasta el más reciente) en que se cumplieron todas. */
  mesesSeguidos: number;
  requeridos: number;
  alcanzado: boolean;
}

/** `fotos` ordenadas del mes más antiguo al más reciente. */
export function evaluarNivelSano(fotos: readonly FotoMes[], v: Valores): EvaluacionNivelSano {
  const requeridos = Math.max(1, Math.round(v.ns_meses_seguidos));
  if (fotos.length === 0) return { condiciones: [], cumpleEsteMes: false, mesesSeguidos: 0, requeridos, alcanzado: false };
  for (let k = 1; k < fotos.length; k++) if (mesesEntre(fotos[k - 1].mes, fotos[k].mes) <= 0) throw new Error('Las fotos mensuales deben estar ordenadas y sin meses repetidos.');
  const cumple = (i: number) => condicionesDelMes(fotos, i, v).every((c) => c.cumple);
  let seguidos = 0;
  for (let i = fotos.length - 1; i >= 0; i--) {
    // Un mes faltante corta la racha.
    if (i < fotos.length - 1 && mesesEntre(fotos[i].mes, fotos[i + 1].mes) !== 1) break;
    if (!cumple(i)) break;
    seguidos++;
  }
  const condiciones = condicionesDelMes(fotos, fotos.length - 1, v);
  return { condiciones, cumpleEsteMes: condiciones.every((c) => c.cumple), mesesSeguidos: seguidos, requeridos, alcanzado: seguidos >= requeridos };
}
