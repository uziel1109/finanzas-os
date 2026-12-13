// Parámetros editables: nada fijo en el código. Cada uno tiene fuente y fecha de actualización.
// - Datos de mercado y fiscales: caducan (la app avisa si llevan más de N días sin actualizarse).
// - Reglas del sistema (umbrales de indicadores, nivel sano de deuda…): no caducan; son tus políticas.
import { diasEntre, type Dia } from './fechas';

/** fraccion: 0.16 = 16 %; centavos: montos en centavos enteros. */
export type TipoParametro = 'fraccion' | 'meses' | 'dias' | 'centavos' | 'numero';
export type GrupoParametro = 'mercado' | 'fiscal' | 'indicadores' | 'deudas' | 'nivelSano' | 'fondo' | 'metas' | 'avisos';

export interface DefinicionParametro {
  nombre: string;
  grupo: GrupoParametro;
  tipo: TipoParametro;
  valor: number;
  fuente: string;
  /** Fecha del dato (null = sin fecha confirmada). */
  actualizado: Dia | null;
  caduca: boolean;
  /** false = valor propuesto que la persona debe confirmar. */
  confirmado: boolean;
  nota?: string;
}

const REGLA = 'Regla de FINANZAS OS (prompt v2); editable';

function regla(nombre: string, grupo: GrupoParametro, tipo: TipoParametro, valor: number, nota?: string): DefinicionParametro {
  return { nombre, grupo, tipo, valor, fuente: REGLA, actualizado: null, caduca: false, confirmado: true, nota };
}

export const DEFINICIONES = {
  // ----- Mercado y fiscales (propuestos: confirmar antes de usar) -----
  inflacion_anual: {
    nombre: 'Inflación anual (INPC)', grupo: 'mercado', tipo: 'fraccion', valor: 0.04,
    fuente: 'INEGI, Índice Nacional de Precios al Consumidor (variación anual más reciente)', actualizado: null, caduca: true, confirmado: false,
    nota: 'Supuesto inicial; captura el último dato publicado por INEGI.',
  },
  tasa_banxico: {
    nombre: 'Tasa objetivo de Banxico', grupo: 'mercado', tipo: 'fraccion', valor: 0.07,
    fuente: 'Banco de México, tasa de interés interbancaria a un día (objetivo vigente)', actualizado: null, caduca: true, confirmado: false,
    nota: 'Supuesto inicial; confirma la tasa vigente en banxico.org.mx.',
  },
  tasa_cetes_28: {
    nombre: 'Cetes a 28 días (tasa anual)', grupo: 'mercado', tipo: 'fraccion', valor: 0.07,
    fuente: 'Banco de México, resultado de la subasta semanal de Cetes', actualizado: null, caduca: true, confirmado: false,
    nota: 'Supuesto inicial; confirma la última subasta.',
  },
  iva_intereses: {
    nombre: 'IVA sobre intereses', grupo: 'fiscal', tipo: 'fraccion', valor: 0.16,
    fuente: 'Ley del Impuesto al Valor Agregado, art. 1 (tasa general)', actualizado: null, caduca: true, confirmado: false,
  },
  isr_retencion_intereses: {
    nombre: 'Retención anual de ISR sobre intereses (sobre el capital)', grupo: 'fiscal', tipo: 'fraccion', valor: 0.009,
    fuente: 'Ley de Ingresos de la Federación 2026, art. 21', actualizado: null, caduca: true, confirmado: false,
    nota: 'Valor que recuerdo para 2026 (0.90 %); verifícalo en el DOF.',
  },
  tasa_marginal_isr: {
    nombre: 'Tu tasa marginal de ISR', grupo: 'fiscal', tipo: 'fraccion', valor: 0.2136,
    fuente: 'Tarifa anual del ISR para personas físicas (art. 152 LISR), según tu ingreso', actualizado: null, caduca: true, confirmado: false,
    nota: 'Supuesto inicial para estimar la devolución del PPR; búscala en la tarifa anual del SAT o pregúntale a tu contador.',
  },
  uma_diaria: {
    nombre: 'UMA diaria', grupo: 'fiscal', tipo: 'centavos', valor: 11_731,
    fuente: 'INEGI, Unidad de Medida y Actualización 2026 (publicada en el DOF en enero)', actualizado: null, caduca: true, confirmado: false,
    nota: 'Valor que recuerdo para 2026; verifícalo en inegi.org.mx/temas/uma.',
  },

  // ----- Semáforo de indicadores (sano / alerta; arriba de alerta = crítico) -----
  ind_vivienda_sano: regla('Vivienda / ingreso: sano hasta', 'indicadores', 'fraccion', 0.3),
  ind_vivienda_alerta: regla('Vivienda / ingreso: alerta hasta', 'indicadores', 'fraccion', 0.4),
  ind_fijos_sano: regla('Gastos fijos totales / ingreso: sano hasta', 'indicadores', 'fraccion', 0.5),
  ind_fijos_alerta: regla('Gastos fijos totales / ingreso: alerta hasta', 'indicadores', 'fraccion', 0.6),
  ind_deuda_consumo_sano: regla('Pagos de deuda de consumo / ingreso: sano hasta', 'indicadores', 'fraccion', 0.15),
  ind_deuda_consumo_alerta: regla('Pagos de deuda de consumo / ingreso: alerta hasta', 'indicadores', 'fraccion', 0.2),
  ind_deuda_total_sano: regla('Pagos de toda la deuda / ingreso: sano hasta', 'indicadores', 'fraccion', 0.3),
  ind_deuda_total_alerta: regla('Pagos de toda la deuda / ingreso: alerta hasta', 'indicadores', 'fraccion', 0.4),
  ind_telecom_sano: regla('Telecomunicaciones / ingreso: sano hasta', 'indicadores', 'fraccion', 0.05),
  ind_telecom_alerta: regla('Telecomunicaciones / ingreso: alerta hasta', 'indicadores', 'fraccion', 0.08),
  ind_uso_tarjetas_sano: regla('Uso de tarjetas (saldo / límite): sano hasta', 'indicadores', 'fraccion', 0.3),
  ind_uso_tarjetas_alerta: regla('Uso de tarjetas (saldo / límite): alerta hasta', 'indicadores', 'fraccion', 0.5),
  ind_ahorro_sano: regla('Tasa de ahorro: sano desde', 'indicadores', 'fraccion', 0.2),
  ind_ahorro_alerta: regla('Tasa de ahorro: alerta desde', 'indicadores', 'fraccion', 0.1),
  ind_colchon_sano: regla('Colchón de emergencia (meses): sano desde', 'indicadores', 'meses', 3),
  ind_colchon_alerta: regla('Colchón de emergencia (meses): alerta desde', 'indicadores', 'meses', 1),

  // ----- Deudas -----
  deuda_toxica_mas_de: regla('Deuda tóxica: costo real anual mayor a', 'deudas', 'fraccion', 0.3),
  deuda_cara_mas_de: regla('Deuda cara: costo real anual mayor a', 'deudas', 'fraccion', 0.15, 'Hasta este valor (incluido) la deuda es manejable.'),
  espiral_meses_saldo: regla('Espiral: meses sin que baje el saldo', 'deudas', 'meses', 3),
  espiral_uso_tarjetas: regla('Espiral: uso de tarjetas mayor a', 'deudas', 'fraccion', 0.5),

  // ----- Nivel sano de deuda -----
  ns_costo_max: regla('Nivel sano: ninguna deuda con costo real mayor a', 'nivelSano', 'fraccion', 0.15),
  ns_deuda_consumo_max: regla('Nivel sano: pagos de deuda de consumo / ingreso hasta', 'nivelSano', 'fraccion', 0.15),
  ns_uso_tarjetas_max: regla('Nivel sano: uso de tarjetas hasta', 'nivelSano', 'fraccion', 0.3),
  ns_meses_sin_atraso: regla('Nivel sano: meses sin pagos atrasados', 'nivelSano', 'meses', 3),
  ns_meses_seguidos: regla('Nivel sano: meses seguidos cumpliendo', 'nivelSano', 'meses', 2),

  // ----- Colchón y fondo de emergencia -----
  colchon_minimo_meses: regla('Colchón mínimo (meses de gastos esenciales)', 'fondo', 'meses', 1),
  fondo_meses_min: regla('Fondo de emergencia: mínimo (meses)', 'fondo', 'meses', 3, 'Ingreso estable.'),
  fondo_meses_max: regla('Fondo de emergencia: máximo (meses)', 'fondo', 'meses', 6, 'Ingreso variable o un solo ingreso en casa.'),

  // ----- Metas de inversión (hitos) -----
  hito_inversion_1: regla('Primer hito: dinero invertido', 'metas', 'centavos', 1_000_000),
  hito_inversion_2: regla('Segundo hito: dinero invertido', 'metas', 'centavos', 5_000_000),
  hito_inversion_3: regla('Tercer hito: dinero invertido', 'metas', 'centavos', 10_000_000),
  rebalanceo_umbral: regla('Rebalancear si una clase se desvía más de', 'metas', 'fraccion', 0.05, '5 puntos porcentuales.'),

  // ----- Avisos -----
  aviso_presupuesto: regla('Aviso de presupuesto al llegar a', 'avisos', 'fraccion', 0.8),
  hallazgo_recorte_deseos: regla('Recorte sugerido en gustos (hallazgos del diagnóstico)', 'avisos', 'fraccion', 0.2),
  fuga_hormiga_max: regla('Gasto hormiga: compras de gusto menores a', 'avisos', 'centavos', 15_000),
  aviso_renovacion_renta_dias: regla('Recordatorio de renovación de renta (días antes)', 'avisos', 'dias', 60),
  parametros_caducan_dias: regla('Avisar si un dato de mercado lleva sin actualizarse más de (días)', 'avisos', 'dias', 60),
} satisfies Record<string, DefinicionParametro>;

export type ParametroId = keyof typeof DEFINICIONES;
export type Parametros = Record<ParametroId, DefinicionParametro>;
export type Valores = Record<ParametroId, number>;

export const IDS_PARAMETROS = Object.keys(DEFINICIONES) as ParametroId[];

export function parametrosIniciales(): Parametros {
  return structuredClone(DEFINICIONES) as Parametros;
}

export function valores(p: Parametros = DEFINICIONES): Valores {
  const v = {} as Valores;
  for (const id of IDS_PARAMETROS) v[id] = p[id].valor;
  return v;
}

export type MotivoAviso = 'porConfirmar' | 'sinFecha' | 'vencido';

export interface AvisoParametro {
  id: ParametroId;
  motivo: MotivoAviso;
  /** Días desde la última actualización (si tiene fecha). */
  dias?: number;
}

/** Parámetros que conviene revisar: propuestos sin confirmar, o datos de mercado sin fecha o vencidos. */
export function revisarParametros(p: Parametros, fechaHoy: Dia): AvisoParametro[] {
  const limite = p.parametros_caducan_dias.valor;
  const avisos: AvisoParametro[] = [];
  for (const id of IDS_PARAMETROS) {
    const d = p[id];
    if (!d.confirmado) {
      avisos.push({ id, motivo: 'porConfirmar' });
      continue;
    }
    if (!d.caduca) continue;
    if (!d.actualizado) {
      avisos.push({ id, motivo: 'sinFecha' });
      continue;
    }
    const dias = diasEntre(d.actualizado, fechaHoy);
    if (dias > limite) avisos.push({ id, motivo: 'vencido', dias });
  }
  return avisos;
}

/** Valor guardado por la persona (fila de la tabla `parametros`). */
export interface ParametroGuardado {
  id: string;
  valor: number;
  fuente: string | null;
  fechaDato: string | null;
  confirmado: boolean;
}

/** Combina los valores por defecto con los que guardó la persona. Ignora ids desconocidos. */
export function aplicarGuardados(guardados: readonly ParametroGuardado[], base: Parametros = parametrosIniciales()): Parametros {
  const p = structuredClone(base) as Parametros;
  for (const g of guardados) {
    if (!(g.id in p)) continue;
    const id = g.id as ParametroId;
    p[id] = { ...p[id], valor: g.valor, fuente: g.fuente ?? p[id].fuente, actualizado: g.fechaDato ?? p[id].actualizado, confirmado: g.confirmado };
  }
  return p;
}

/** Valida un valor antes de guardarlo; devuelve el mensaje de error o null. */
export function validarParametro(id: ParametroId, valor: number): string | null {
  const d = DEFINICIONES[id];
  if (!Number.isFinite(valor)) return 'Escribe un número.';
  switch (d.tipo) {
    case 'fraccion':
      return valor < 0 || valor > 10 ? 'Debe estar entre 0 % y 1,000 %.' : null;
    case 'centavos':
      return Number.isSafeInteger(valor) && valor >= 0 ? null : 'Debe ser un monto válido.';
    case 'meses':
      return valor > 0 && valor <= 120 ? null : 'Debe estar entre 1 y 120 meses.';
    case 'dias':
      return Number.isInteger(valor) && valor > 0 && valor <= 3650 ? null : 'Debe ser un número entero de días.';
    default:
      return null;
  }
}
