// Análisis de gastos fijos: semáforo de vivienda y telecomunicaciones, duplicados (TV + streaming, varias
// plataformas), planes de celular sobredimensionados, membresías sin uso, renovación de renta y ahorro potencial.
import { compararFraccion, sumar, type Centavos } from './dinero';
import { diasEntre, type Dia } from './fechas';
import { mensualizar, type Frecuencia } from './frecuencias';
import type { Estado, CategoriaFijo } from './indicadores';
import type { Valores } from './parametros';

export interface DetallePlan {
  gb?: number | null;
  megas?: number | null;
  canales?: number | null;
}
export interface UsoReal {
  gbUsados?: number | null;
  /** ¿Lo usas? (membresías, seguros, streaming). */
  usa?: boolean | null;
}

export interface GastoFijoA {
  id: string;
  nombre: string;
  categoria: CategoriaFijo;
  monto: Centavos;
  frecuencia: Frecuencia;
  activo: boolean;
  detallePlan?: DetallePlan | null;
  usoReal?: UsoReal | null;
  ultimoUso?: Dia | null;
  renovacion?: Dia | null;
  finContrato?: Dia | null;
}

export interface Sugerencia {
  id: string;
  gastoId: string | null;
  titulo: string;
  detalle: string;
  /** Lo que liberaría al mes (null si no se puede estimar). */
  ahorroMensual: Centavos | null;
  etiqueta: 'CALCULO' | 'ESTIMACION';
}

export interface ItemFijo {
  id: string;
  nombre: string;
  categoria: CategoriaFijo;
  mensual: Centavos;
  anual: Centavos;
  pctIngreso: number | null;
}

export interface Grupo {
  mensual: Centavos;
  pct: number | null;
  estado: Estado;
  sano: number;
}

export interface AnalisisFijos {
  items: ItemFijo[];
  total: Centavos;
  vivienda: Grupo;
  telecom: Grupo;
  sugerencias: Sugerencia[];
  ahorroMensual: Centavos;
  ahorroAnual: Centavos;
  /** Renovaciones y fines de plazo próximos. */
  avisos: { gastoId: string; texto: string; fecha: Dia }[];
}

const STREAMING = /netflix|spotify|disney|max|hbo|prime|apple|youtube|paramount|vix|star|crunchyroll|streaming/i;
const TV = /\btv\b|televisi|cable|sky|dish/i;
const mxn = (c: Centavos) => `$${Math.round(c / 100).toLocaleString('es-MX')}`;
const pct = (f: number) => `${(f * 100).toLocaleString('es-MX', { maximumFractionDigits: 1 })} %`;

function grupo(mensual: Centavos, ingreso: Centavos, sano: number, alerta: number): Grupo {
  if (ingreso <= 0) return { mensual, pct: null, estado: 'sinDatos', sano };
  const estado: Estado = compararFraccion(mensual, ingreso, sano) <= 0 ? 'sano' : compararFraccion(mensual, ingreso, alerta) <= 0 ? 'alerta' : 'critico';
  return { mensual, pct: mensual / ingreso, estado, sano };
}

export function analizarFijos(fijos: readonly GastoFijoA[], ingreso: Centavos, hoy: Dia, v: Valores): AnalisisFijos {
  const activos = fijos.filter((f) => f.activo && f.monto > 0);
  const items: ItemFijo[] = activos.map((f) => {
    const mensual = mensualizar(f.monto, f.frecuencia);
    return { id: f.id, nombre: f.nombre, categoria: f.categoria, mensual, anual: mensual * 12, pctIngreso: ingreso > 0 ? mensual / ingreso : null };
  });
  const mensualDe = (id: string) => items.find((i) => i.id === id)!.mensual;
  const vivienda = grupo(sumar(items.filter((i) => i.categoria === 'vivienda' || i.categoria === 'hipoteca').map((i) => i.mensual)), ingreso, v.ind_vivienda_sano, v.ind_vivienda_alerta);
  const telecomItems = activos.filter((f) => f.categoria === 'telecom');
  const telecom = grupo(sumar(telecomItems.map((f) => mensualDe(f.id))), ingreso, v.ind_telecom_sano, v.ind_telecom_alerta);
  const sug: Sugerencia[] = [];

  // Telecomunicaciones: duplicados y planes sobredimensionados.
  const streaming = telecomItems.filter((f) => STREAMING.test(f.nombre));
  const tv = telecomItems.filter((f) => TV.test(f.nombre) && !STREAMING.test(f.nombre));
  if (tv.length && streaming.length) {
    const m = sumar(tv.map((f) => mensualDe(f.id)));
    sug.push({ id: 'tv-streaming', gastoId: tv[0].id, titulo: 'Pagas TV de paga y streaming', detalle: `Quedarte solo con streaming libera ${mxn(m)} al mes. Pregunta por el paquete solo de internet.`, ahorroMensual: m, etiqueta: 'CALCULO' });
  }
  if (streaming.length >= 2) {
    const montos = streaming.map((f) => mensualDe(f.id)).sort((a, b) => b - a);
    const m = sumar(montos.slice(1));
    sug.push({ id: 'rotar-streaming', gastoId: null, titulo: `Tienes ${streaming.length} plataformas de streaming`, detalle: `Rótalas: una a la vez y cancela la que ya viste. Quedarte con una libera ${mxn(m)} al mes.`, ahorroMensual: m, etiqueta: 'CALCULO' });
  }
  for (const f of telecomItems) {
    const gb = f.detallePlan?.gb;
    const usados = f.usoReal?.gbUsados;
    if (gb && usados !== null && usados !== undefined && usados < gb * 0.5) {
      const m = Math.round(mensualDe(f.id) * 0.3);
      sug.push({ id: `gb-${f.id}`, gastoId: f.id, titulo: `${f.nombre}: usas ${usados} GB de ${gb}`, detalle: `Un plan más chico, prepago u operador móvil virtual podría costar cerca de ${mxn(m)} menos al mes. Revisa también si casi siempre estás en wifi.`, ahorroMensual: m, etiqueta: 'ESTIMACION' });
    }
  }
  const especificas = sumar(sug.map((s) => s.ahorroMensual ?? 0));
  if (telecom.estado === 'alerta' || telecom.estado === 'critico') {
    const exceso = telecom.mensual - Math.round(ingreso * v.ind_telecom_sano);
    if (exceso > especificas) {
      sug.push({ id: 'telecom-umbral', gastoId: null, titulo: `Telecomunicaciones: ${pct(telecom.pct!)} de tu ingreso`, detalle: `Lo sano es hasta ${Math.round(v.ind_telecom_sano * 100)} %. Negocia con retención o cambia de plan: bajar al umbral libera ${mxn(exceso)} al mes.`, ahorroMensual: exceso - especificas, etiqueta: 'CALCULO' });
    }
  }

  // Membresías, seguros y suscripciones que no usas.
  for (const f of activos.filter((x) => ['suscripciones', 'seguros', 'telecom', 'salud', 'otro'].includes(x.categoria))) {
    const sinUso = f.usoReal?.usa === false || (f.ultimoUso ? diasEntre(f.ultimoUso, hoy) > 60 : false);
    if (sinUso && !sug.some((s) => s.gastoId === f.id)) {
      const m = mensualDe(f.id);
      const extra = f.categoria === 'seguros' ? ' Antes revisa que no te quedes sin una cobertura que necesitas y si tu tarjeta ya incluye ese seguro.' : '';
      sug.push({ id: `sin-uso-${f.id}`, gastoId: f.id, titulo: `${f.nombre}: ${f.usoReal?.usa === false ? 'dices que no lo usas' : 'más de 60 días sin usarlo'}`, detalle: `Cancelarlo libera ${mxn(m)} al mes (${mxn(m * 12)} al año).${extra}`, ahorroMensual: m, etiqueta: 'CALCULO' });
    }
  }

  // Renta: cuánto debería costar para llegar al umbral sano, y renovaciones próximas.
  if (vivienda.estado === 'alerta' || vivienda.estado === 'critico') {
    const meta = Math.round(ingreso * v.ind_vivienda_sano);
    sug.push({ id: 'renta', gastoId: activos.find((f) => f.categoria === 'vivienda')?.id ?? null, titulo: `Vivienda: ${pct(vivienda.pct!)} de tu ingreso`, detalle: `Para llegar al ${Math.round(v.ind_vivienda_sano * 100)} % tu vivienda debería costar ${mxn(meta)}. Opciones al renovar: negociar, compartir o mudarte al terminar el contrato. Nunca rompas un contrato sin revisar la penalización.`, ahorroMensual: null, etiqueta: 'CALCULO' });
  }
  const avisos: AnalisisFijos['avisos'] = [];
  for (const f of activos) {
    for (const [fecha, que] of [[f.renovacion, 'renovación'], [f.finContrato, 'fin del plazo forzoso']] as const) {
      if (!fecha) continue;
      const d = diasEntre(hoy, fecha);
      if (d >= 0 && d <= v.aviso_renovacion_renta_dias) avisos.push({ gastoId: f.id, fecha, texto: `${f.nombre}: ${que} en ${d} días. Es el momento de negociar o cambiar.` });
    }
  }

  const ahorroMensual = sumar(sug.map((s) => s.ahorroMensual ?? 0));
  return { items: items.sort((a, b) => b.mensual - a.mensual), total: sumar(items.map((i) => i.mensual)), vivienda, telecom, sugerencias: sug, ahorroMensual, ahorroAnual: ahorroMensual * 12, avisos };
}

/** Guion para el área de retención (telefonía, internet, TV). */
export function guionRetencion(nombre: string, monto: Centavos): string {
  return [
    `Hola, tengo contratado ${nombre} y pago ${mxn(monto)} al mes. Estoy pensando en cancelar o cambiarme de compañía porque el precio ya no me conviene.`,
    'Antes de decidir, quiero saber qué opciones tienen:',
    '1. Un plan más barato con lo que realmente uso.',
    '2. Un descuento por permanencia o por pago puntual.',
    '3. Quitar servicios o cargos que no pedí.',
    'Tengo una oferta de otra compañía por menos. ¿Pueden igualarla? Envíenme por escrito el precio final, el plazo forzoso y la penalización por cancelar.',
  ].join('\n');
}
