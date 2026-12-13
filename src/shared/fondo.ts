// Fondo de emergencia: cuánto necesitas, cuánto llevas, cuándo llegas y cuántos meses recomendamos.
import type { Centavos } from './dinero';
import { sumarMeses, type Mes } from './fechas';
import type { Valores } from './parametros';

export interface EntradaFondo {
  esenciales: Centavos;
  actual: Centavos;
  mesesObjetivo: number;
  aportacionMensual: Centavos;
  estabilidad: 'estable' | 'variable';
  mes: Mes;
  v: Valores;
}

export interface PlanFondo {
  objetivo: Centavos;
  colchon: Centavos;
  meses: number;
  recomendados: number;
  avance: number;
  mesesCubiertos: number;
  falta: Centavos;
  /** Meses para llegar con tu aportación (null si no aportas nada). */
  mesesParaMeta: number | null;
  fechaMeta: Mes | null;
  fase: 'sinDatos' | 'colchon' | 'fondo' | 'completo';
}

export function planFondo(e: EntradaFondo): PlanFondo {
  const meses = Math.min(Math.max(e.mesesObjetivo, e.v.fondo_meses_min), e.v.fondo_meses_max);
  const recomendados = e.estabilidad === 'variable' ? e.v.fondo_meses_max : e.v.fondo_meses_min;
  const objetivo = e.esenciales * meses;
  const colchon = Math.round(e.esenciales * e.v.colchon_minimo_meses);
  const falta = Math.max(0, objetivo - e.actual);
  const mesesParaMeta = falta === 0 ? 0 : e.aportacionMensual > 0 ? Math.ceil(falta / e.aportacionMensual) : null;
  const fase: PlanFondo['fase'] = e.esenciales <= 0 ? 'sinDatos' : e.actual < colchon ? 'colchon' : falta > 0 ? 'fondo' : 'completo';
  return {
    objetivo,
    colchon,
    meses,
    recomendados,
    avance: objetivo > 0 ? Math.min(1, e.actual / objetivo) : 0,
    mesesCubiertos: e.esenciales > 0 ? Math.floor((e.actual / e.esenciales) * 10) / 10 : 0,
    falta,
    mesesParaMeta,
    fechaMeta: mesesParaMeta === null ? null : sumarMeses(e.mes, mesesParaMeta),
    fase,
  };
}
