// Cargos que se repiten (suscripciones, servicios) y cargos duplicados, a partir de tus movimientos.
import type { Centavos } from './dinero';
import { diasEntre, sumarDias, type Dia } from './fechas';
import { mensualizar, type Frecuencia } from './frecuencias';
import { patronDe, STREAMING } from './comercios';
import { esTransferencia, type MovimientoM } from './movimientos';

export interface Recurrente {
  clave: string;
  nombre: string;
  montoTipico: Centavos;
  frecuencia: Frecuencia;
  mensual: Centavos;
  ocurrencias: number;
  ultima: Dia;
  proxima: Dia;
  esSuscripcion: boolean;
  /** false si ya pasó la fecha esperada y no volvió a aparecer (quizá lo cancelaste). */
  vigente: boolean;
  categoriaId: string | null;
}

const RANGOS: { f: Frecuencia; min: number; max: number }[] = [
  { f: 'semanal', min: 6, max: 8 },
  { f: 'quincenal', min: 13, max: 17 },
  { f: 'mensual', min: 26, max: 35 },
  { f: 'bimestral', min: 55, max: 66 },
  { f: 'trimestral', min: 85, max: 97 },
  { f: 'anual', min: 350, max: 380 },
];

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const gastos = (movs: readonly MovimientoM[]) => movs.filter((m) => m.monto < 0 && !esTransferencia(m) && m.comercio && (m.ambito ?? 'personal') === 'personal');

/**
 * Agrupa los gastos por comercio y busca los que se repiten con montos parecidos (±15 %) a intervalos regulares.
 * Con 3 o más cargos basta; con 2 solo si el monto es idéntico y la distancia es de un mes.
 */
export function detectarRecurrentes(movs: readonly MovimientoM[], hoy: Dia): Recurrente[] {
  const grupos = new Map<string, MovimientoM[]>();
  for (const m of gastos(movs)) {
    const k = patronDe(m.comercio!);
    if (!k) continue;
    grupos.set(k, [...(grupos.get(k) ?? []), m]);
  }
  const out: Recurrente[] = [];
  for (const [clave, ms] of grupos) {
    if (ms.length < 2) continue;
    const orden = [...ms].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const montos = orden.map((m) => -m.monto);
    const tipico = mediana(montos);
    if (montos.some((x) => Math.abs(x - tipico) > tipico * 0.15)) continue;
    const intervalos = orden.slice(1).map((m, i) => diasEntre(orden[i].fecha, m.fecha)).filter((d) => d > 0);
    if (!intervalos.length) continue;
    const med = mediana(intervalos);
    const rango = RANGOS.find((r) => med >= r.min && med <= r.max);
    if (!rango) continue;
    if (intervalos.some((d) => d < rango.min * 0.75 || d > rango.max * 1.25)) continue;
    if (orden.length === 2 && !(rango.f === 'mensual' && montos[0] === montos[1])) continue;
    const ultima = orden.at(-1)!.fecha;
    const proxima = sumarDias(ultima, med);
    const nombre = orden.at(-1)!.comercio!;
    const cats = orden.map((m) => m.categoriaId).filter((x): x is string => !!x);
    out.push({
      clave,
      nombre,
      montoTipico: tipico,
      frecuencia: rango.f,
      mensual: mensualizar(tipico, rango.f),
      ocurrencias: orden.length,
      ultima,
      proxima,
      esSuscripcion: STREAMING.test(nombre) || STREAMING.test(clave),
      vigente: diasEntre(proxima, hoy) <= Math.max(5, Math.round(med * 0.25)),
      categoriaId: cats.at(-1) ?? null,
    });
  }
  return out.sort((a, b) => b.mensual - a.mensual);
}

export interface Duplicado {
  a: MovimientoM;
  b: MovimientoM;
  monto: Centavos;
}

/** Mismo comercio, misma cuenta y mismo monto en pocos días: puede ser un cobro doble. */
export function cargosDuplicados(movs: readonly MovimientoM[], dias = 3): Duplicado[] {
  const g = [...gastos(movs)].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const out: Duplicado[] = [];
  const usados = new Set<MovimientoM>();
  for (let i = 0; i < g.length; i++) {
    if (usados.has(g[i])) continue;
    for (let j = i + 1; j < g.length && diasEntre(g[i].fecha, g[j].fecha) <= dias; j++) {
      const a = g[i];
      const b = g[j];
      if (usados.has(b) || a.cuentaId !== b.cuentaId || a.monto !== b.monto) continue;
      if (patronDe(a.comercio!) !== patronDe(b.comercio!)) continue;
      out.push({ a, b, monto: -a.monto });
      usados.add(a).add(b);
      break;
    }
  }
  return out;
}
