// Inversiones: perfil de inversionista, rendimiento real neto de cada instrumento, rendimiento de tu portafolio
// (XIRR) contra Cetes e inflación, rebalanceo y estimación de la deducción del PPR. Todo es ESTIMACIÓN.
import { sumar, type Centavos } from './dinero';
import type { Dia } from './fechas';
import { rendimientoReal, rendimientoRealNeto, xirr, type Flujo } from './inversion';
import type { Valores } from './parametros';

export type Perfil = 'conservador' | 'moderado' | 'agresivo';
export type ClaseActivo = 'liquidez' | 'rentaFija' | 'rentaVariable' | 'retiro';
export const NOMBRE_CLASE: Record<ClaseActivo, string> = { liquidez: 'Liquidez', rentaFija: 'Renta fija', rentaVariable: 'Renta variable', retiro: 'Retiro' };
export const NOMBRE_PERFIL: Record<Perfil, string> = { conservador: 'Conservador', moderado: 'Moderado', agresivo: 'Agresivo' };

export const PREGUNTAS_PERFIL: { pregunta: string; opciones: string[] }[] = [
  { pregunta: '¿Cuándo vas a necesitar este dinero?', opciones: ['En menos de 1 año', 'En 1 a 3 años', 'En 3 a 5 años', 'En más de 5 años'] },
  { pregunta: 'Si tu inversión baja 15 % en un mes, ¿qué haces?', opciones: ['Vendo todo', 'Vendo una parte', 'Espero a que se recupere', 'Aprovecho y compro más'] },
  { pregunta: '¿Qué has usado antes?', opciones: ['Nada, solo cuenta de ahorro', 'Cetes, pagarés o SOFIPOs', 'Fondos de inversión', 'Acciones o ETF'] },
  { pregunta: '¿Qué buscas principalmente?', opciones: ['Que no pierda valor', 'Ganarle un poco a la inflación', 'Equilibrio entre seguridad y crecimiento', 'Crecer lo más posible aunque haya altibajos'] },
  { pregunta: '¿Qué tan estable es tu ingreso?', opciones: ['Muy variable', 'Algo variable', 'Estable', 'Muy estable y con otro ingreso en casa'] },
];

/** Cada respuesta vale 0 a 3 puntos: hasta 5 conservador, hasta 10 moderado, más agresivo. */
export function evaluarPerfil(respuestas: readonly number[]): { perfil: Perfil; puntaje: number; maximo: number } {
  if (respuestas.length !== PREGUNTAS_PERFIL.length || respuestas.some((r) => !Number.isInteger(r) || r < 0 || r > 3)) throw new Error('Responde todas las preguntas.');
  const puntaje = respuestas.reduce((a, r) => a + r, 0);
  // Horizonte corto manda: con menos de 1 año nunca más que conservador.
  const perfil: Perfil = respuestas[0] === 0 || puntaje <= 5 ? 'conservador' : puntaje <= 10 ? 'moderado' : 'agresivo';
  return { perfil, puntaje, maximo: PREGUNTAS_PERFIL.length * 3 };
}

/** Mezcla sugerida (sin contar retiro). RECOMENDACIÓN editable en tu cabeza: no es asesoría personalizada. */
export const ASIGNACION_OBJETIVO: Record<Perfil, Record<Exclude<ClaseActivo, 'retiro'>, number>> = {
  conservador: { liquidez: 0.25, rentaFija: 0.65, rentaVariable: 0.1 },
  moderado: { liquidez: 0.1, rentaFija: 0.55, rentaVariable: 0.35 },
  agresivo: { liquidez: 0.05, rentaFija: 0.3, rentaVariable: 0.65 },
};

export interface InstrumentoR {
  tasaAnual: number;
  comisionAnual: number;
  isr: 'retencion' | 'exento' | 'ganancia10' | 'diferido';
}

/** ISR anual equivalente (fracción del capital) según cómo se grava el instrumento. */
export function isrEquivalente(i: InstrumentoR, v: Valores): number {
  if (i.isr === 'retencion') return v.isr_retencion_intereses;
  if (i.isr === 'ganancia10') return Math.max(0, i.tasaAnual - i.comisionAnual) * 0.1;
  return 0;
}

/** Nominal → neto de comisiones e ISR → real (Fisher con la inflación de tus parámetros). */
export function rendimientoInstrumento(i: InstrumentoR, v: Valores) {
  const isr = isrEquivalente(i, v);
  const r = rendimientoRealNeto({ nominal: i.tasaAnual, comisionAnual: i.comisionAnual, isrRetencion: isr, inflacion: v.inflacion_anual });
  return { nominal: i.tasaAnual, isr, netoNominal: r.netoNominal, real: r.real };
}

export interface Movimiento {
  fecha: Dia;
  /** Positivo = aportación; negativo = retiro. */
  monto: Centavos;
}

/** Tu rendimiento anual real con fechas (XIRR): aportaciones como salidas, valor actual como entrada. */
export function rendimientoPosicion(aportaciones: readonly Movimiento[], valorActual: Centavos, fechaValor: Dia): number | null {
  const flujos: Flujo[] = [...aportaciones.map((a) => ({ fecha: a.fecha, monto: -a.monto })), { fecha: fechaValor, monto: valorActual }];
  return xirr(flujos);
}

export function compararConReferencias(tir: number | null, v: Valores) {
  if (tir === null) return null;
  return { tir, vsCetes: tir - v.tasa_cetes_28, real: rendimientoReal(tir, v.inflacion_anual), leGanaALaInflacion: tir > v.inflacion_anual };
}

export interface LineaRebalanceo {
  clase: Exclude<ClaseActivo, 'retiro'>;
  actual: Centavos;
  proporcion: number;
  objetivo: number;
  /** Puntos porcentuales de diferencia (actual − objetivo). */
  desviacion: number;
  /** Lo que habría que mover (positivo = aportar ahí; negativo = sacar de ahí). */
  ajuste: Centavos;
}

/** Compara tu mezcla con la objetivo; avisa si alguna clase se desvía más del umbral (5 puntos por defecto). */
export function rebalanceo(posiciones: readonly { clase: ClaseActivo; valor: Centavos }[], perfil: Perfil, umbral: number) {
  const objetivo = ASIGNACION_OBJETIVO[perfil];
  const clases = Object.keys(objetivo) as Exclude<ClaseActivo, 'retiro'>[];
  const total = sumar(posiciones.filter((p) => p.clase !== 'retiro').map((p) => p.valor));
  const lineas: LineaRebalanceo[] = clases.map((c) => {
    const actual = sumar(posiciones.filter((p) => p.clase === c).map((p) => p.valor));
    const proporcion = total > 0 ? actual / total : 0;
    return { clase: c, actual, proporcion, objetivo: objetivo[c], desviacion: proporcion - objetivo[c], ajuste: Math.round(total * objetivo[c]) - actual };
  });
  return { total, lineas, necesita: total > 0 && lineas.some((l) => Math.abs(l.desviacion) > umbral + 1e-9) };
}

export interface EntradaPpr {
  aportacionAnual: Centavos;
  ingresoAnual: Centavos;
  umaDiaria: Centavos;
  tasaMarginal: number;
}

/**
 * Deducción del PPR y aportaciones voluntarias de largo plazo: hasta 10 % de tus ingresos sin pasar de 5 UMA anuales.
 * Devolución estimada = lo deducible × tu tasa marginal. Por confirmar con tu declaración anual.
 */
export function deduccionPpr(e: EntradaPpr) {
  const topeIngreso = Math.round(e.ingresoAnual * 0.1);
  const topeUma = e.umaDiaria * 365 * 5;
  const tope = Math.min(topeIngreso, topeUma);
  const deducible = Math.min(e.aportacionAnual, tope);
  return { topeIngreso, topeUma, tope, deducible, excedente: Math.max(0, e.aportacionAnual - tope), devolucion: Math.round(deducible * e.tasaMarginal) };
}
