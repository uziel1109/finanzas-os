// Plan de cada día de pago: cuánto mandar a cada lugar según tu etapa, y cuánto te queda para gastar
// hasta el siguiente cobro. Ej.: "Paga $A a la tarjeta, aparta $B al colchón; te quedan $E hasta el día 30".
import { sumar, type Centavos } from './dinero';
import type { CargoProgramado } from './disponible';
import type { Etapa } from './etapas';
import { fechasEnDias, sumarDias, type Dia } from './fechas';

export interface PartidaPlan {
  clave: string;
  tipo: 'obligacion' | 'prioridad' | 'gasto';
  destino: string;
  monto: Centavos;
  fecha?: Dia;
  detalle?: string;
}

export interface EntradaQuincena {
  fechaPago: Dia;
  siguienteCobro: Dia;
  /** Lo que cobras ese día (efectivo). */
  ingreso: Centavos;
  ingresoMensual: Centavos;
  /** Cargos con día fijo (gastos fijos y pagos de deudas). */
  cargos: readonly CargoProgramado[];
  etapa: Etapa;
  /** Monto mensual de la prioridad (pago extra, colchón, fondo o inversión). */
  prioridadMensual: Centavos;
  /** Deuda que recibe el pago extra (etapa 2). */
  deudaPrioritaria?: string | null;
}

export interface PlanQuincena {
  partidas: PartidaPlan[];
  /** Para súper, transporte y gustos hasta el siguiente cobro. */
  paraGastar: Centavos;
  faltante: Centavos;
  hasta: Dia;
}

export function destinoPrioridad(etapa: Etapa, deuda?: string | null): string {
  if (etapa <= 1) return 'Aparta para tu colchón';
  if (etapa === 2) return deuda ? `Pago extra a ${deuda}` : 'Pago extra a tu deuda prioritaria';
  if (etapa === 3) return 'Aparta para tu fondo de emergencia';
  return 'Aporta a tu inversión (PPR, Cetes o broker)';
}

export function planQuincena(e: EntradaQuincena): PlanQuincena {
  // Obligaciones que vencen desde el día de pago hasta antes del siguiente cobro.
  const obligaciones: PartidaPlan[] = e.cargos
    .flatMap((c) => fechasEnDias(sumarDias(e.fechaPago, -1), sumarDias(e.siguienteCobro, -1), c.dias).map((fecha) => ({ c, fecha })))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
    .map(({ c, fecha }, i) => ({ clave: `o${i}-${c.concepto}`, tipo: 'obligacion', destino: `Paga ${c.concepto}`, monto: c.monto, fecha }));
  const parte = e.ingresoMensual > 0 ? e.ingreso / e.ingresoMensual : 0;
  const prioridad = Math.round(e.prioridadMensual * parte);
  const comprometido = sumar(obligaciones.map((o) => o.monto));
  const restante = e.ingreso - comprometido;
  const aPrioridad = Math.max(0, Math.min(prioridad, restante));
  const partidas = [...obligaciones];
  if (aPrioridad > 0) partidas.push({ clave: 'prioridad', tipo: 'prioridad', destino: destinoPrioridad(e.etapa, e.deudaPrioritaria), monto: aPrioridad, detalle: 'Primero esto: así no se gasta.' });
  const paraGastar = Math.max(0, restante - aPrioridad);
  partidas.push({ clave: 'gasto', tipo: 'gasto', destino: 'Para súper, transporte y gustos', monto: paraGastar, fecha: sumarDias(e.siguienteCobro, -1) });
  return { partidas, paraGastar, faltante: Math.max(0, -restante), hasta: sumarDias(e.siguienteCobro, -1) };
}
