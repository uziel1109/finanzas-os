// Presupuesto base cero: cada peso tiene un trabajo. La primera línea depende de la etapa:
// etapas 1 y 2 → pago extra a deudas; etapa 3 → fondo de emergencia; etapa 4 → págate primero (inversión).
import { sumar, type Centavos } from './dinero';
import type { Etapa } from './etapas';
import type { CategoriaFijo } from './indicadores';

export interface LineaPresupuesto {
  clave: string;
  concepto: string;
  categoriaId: string | null;
  monto: Centavos;
  prioridad?: boolean;
}

/** Categoría inicial a la que va cada tipo de gasto fijo (por nombre de categoría). */
export const CATEGORIA_DE_FIJO: Record<CategoriaFijo, string> = {
  vivienda: 'Vivienda', hipoteca: 'Vivienda', servicios: 'Luz, agua y gas', telecom: 'Telefonía e internet', transporte: 'Transporte',
  seguros: 'Seguros', educacion: 'Educación', salud: 'Salud', suscripciones: 'Streaming y suscripciones', msi: 'Pago de deudas',
  deudaConsumo: 'Pago de deudas', otro: 'Otros gastos',
};

/** Categoría inicial de cada gasto variable del diagnóstico. */
export const CATEGORIA_DE_ESTIMACION: Record<string, string> = {
  'Supermercado y mercado': 'Supermercado', 'Transporte extra': 'Transporte', 'Farmacia y salud': 'Salud',
  'Comida fuera y a domicilio': 'Comida fuera y a domicilio', 'Café y antojos': 'Café y antojos', 'Salidas y entretenimiento': 'Entretenimiento',
  'Ropa y cuidado personal': 'Ropa y cuidado personal', 'Compras en línea': 'Compras en línea', 'Otros gastos': 'Otros gastos',
};

export function conceptoPrioridad(etapa: Etapa): string {
  if (etapa <= 1) return 'Colchón de emergencia (págate primero)';
  if (etapa === 2) return 'Pago extra a deudas';
  if (etapa === 3) return 'Fondo de emergencia (págate primero)';
  return 'Ahorro e inversión (págate primero)';
}

export interface EntradaPropuesta {
  etapa: Etapa;
  /** Lo que va a la primera línea: pago extra, colchón, fondo o inversión. */
  prioridad: Centavos;
  fijos: readonly { nombre: string; categoria: CategoriaFijo; mensual: Centavos; esStreaming?: boolean }[];
  estimaciones: readonly { nombre: string; montoMensual: Centavos }[];
  pagosDeuda: Centavos;
  categorias: readonly { id: string; nombre: string }[];
}

/** Propuesta a partir del diagnóstico: primero la prioridad, después fijos, deudas y variables por categoría. */
export function propuestaPresupuesto(e: EntradaPropuesta): LineaPresupuesto[] {
  const idDe = new Map(e.categorias.map((c) => [c.nombre, c.id]));
  const porCat = new Map<string, Centavos>();
  const sumarA = (nombre: string, monto: Centavos) => {
    if (monto <= 0) return;
    const n = idDe.has(nombre) ? nombre : 'Otros gastos';
    porCat.set(n, (porCat.get(n) ?? 0) + monto);
  };
  for (const f of e.fijos) sumarA(f.esStreaming ? 'Streaming y suscripciones' : CATEGORIA_DE_FIJO[f.categoria], f.mensual);
  sumarA('Pago de deudas', e.pagosDeuda);
  for (const x of e.estimaciones) sumarA(CATEGORIA_DE_ESTIMACION[x.nombre] ?? 'Otros gastos', x.montoMensual);
  const lineas: LineaPresupuesto[] = [];
  if (e.prioridad > 0) lineas.push({ clave: 'prioridad', concepto: conceptoPrioridad(e.etapa), categoriaId: null, monto: e.prioridad, prioridad: true });
  for (const [nombre, monto] of porCat) lineas.push({ clave: nombre, concepto: nombre, categoriaId: idDe.get(nombre) ?? null, monto });
  return lineas;
}

export function porAsignar(ingreso: Centavos, lineas: readonly Pick<LineaPresupuesto, 'monto'>[]): Centavos {
  return ingreso - sumar(lineas.map((l) => l.monto));
}

export type EstadoLinea = 'ok' | 'aviso' | 'excedido' | 'sinPresupuesto';

/** Semáforo por categoría: aviso al llegar al umbral (80 % por defecto) y excedido al pasarse. */
export function estadoLinea(gastado: Centavos, asignado: Centavos, aviso: number): EstadoLinea {
  if (asignado <= 0) return gastado > 0 ? 'sinPresupuesto' : 'ok';
  if (gastado > asignado) return 'excedido';
  if (gastado * 10_000 >= Math.round(aviso * 10_000) * asignado) return 'aviso';
  return 'ok';
}
