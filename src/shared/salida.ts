// Plan de salida de deudas con tus deudas reales: estrategia elegida, pago extra y (opcional) esperar a
// tener el colchón de 1 mes antes de empezar el pago extra. Devuelve fechas por deuda y la comparación.
import { sumar, type Centavos } from './dinero';
import type { ClaseDeuda } from './deudas';
import type { DeudaDx } from './diagnostico';
import { sumarMeses, type Mes } from './fechas';
import { mensualizar } from './frecuencias';
import { compararEstrategias, type DeudaPlan, type Estrategia, type ResultadoPlan } from './planDeudas';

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
  const deudas: DeudaPlan[] = incluidas.map((d) => ({ id: d.id, nombre: d.acreedor, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: mensualizar(d.pagoMinimo, d.periodicidad), interesesFijos: d.interesesFijos }));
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
