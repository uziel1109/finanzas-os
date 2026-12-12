// Semáforo de indicadores del diagnóstico. Las comparaciones contra umbrales se hacen con enteros (sin float).
import { compararFraccion, fraccion, sumar, type Centavos } from './dinero';
import type { Valores } from './parametros';

export type Estado = 'sano' | 'alerta' | 'critico' | 'sinDatos';

export type CategoriaFijo =
  | 'vivienda' // renta, mantenimiento
  | 'hipoteca' // cuenta como vivienda y como deuda (no de consumo)
  | 'servicios' // luz, agua, gas
  | 'telecom' // celular, internet, TV de paga, streaming
  | 'transporte'
  | 'seguros'
  | 'educacion'
  | 'salud'
  | 'suscripciones' // gimnasio, apps y membresías que no son streaming
  | 'msi' // mensualidades de meses sin intereses (deuda de consumo con fecha de fin)
  | 'deudaConsumo' // pagos de tarjetas, préstamos personales, apps, nómina, auto
  | 'otro';

export interface GastoFijo {
  nombre: string;
  categoria: CategoriaFijo;
  mensual: Centavos;
}

export interface ResumenFijos {
  vivienda: Centavos;
  telecom: Centavos;
  pagosDeudaConsumo: Centavos;
  pagosDeudaTotal: Centavos;
  total: Centavos;
  porCategoria: Record<CategoriaFijo, Centavos>;
}

export const CATEGORIAS_FIJO: readonly CategoriaFijo[] = ['vivienda', 'hipoteca', 'servicios', 'telecom', 'transporte', 'seguros', 'educacion', 'salud', 'suscripciones', 'msi', 'deudaConsumo', 'otro'];

export function resumirGastosFijos(fijos: readonly GastoFijo[]): ResumenFijos {
  const por = Object.fromEntries(CATEGORIAS_FIJO.map((c) => [c, 0])) as Record<CategoriaFijo, Centavos>;
  for (const g of fijos) por[g.categoria] = sumar([por[g.categoria], g.mensual]);
  const pagosDeudaConsumo = sumar([por.deudaConsumo, por.msi]);
  return {
    vivienda: sumar([por.vivienda, por.hipoteca]),
    telecom: por.telecom,
    pagosDeudaConsumo,
    pagosDeudaTotal: sumar([pagosDeudaConsumo, por.hipoteca]),
    total: sumar(Object.values(por)),
    porCategoria: por,
  };
}

export interface EntradaIndicadores {
  ingresoNeto: Centavos;
  vivienda: Centavos;
  /** Incluye pagos de deuda. */
  gastosFijosTotales: Centavos;
  pagosDeudaConsumo: Centavos;
  /** Incluye hipoteca. */
  pagosDeudaTotal: Centavos;
  telecom: Centavos;
  saldoTarjetas?: Centavos;
  limiteTarjetas?: Centavos;
  /** Ingreso − gasto total del mes (puede ser negativo). */
  ahorroMensual?: Centavos;
  fondoLiquido?: Centavos;
  gastosEsenciales?: Centavos;
}

export type IndicadorId = 'vivienda' | 'gastosFijos' | 'deudaConsumo' | 'deudaTotal' | 'telecom' | 'usoTarjetas' | 'tasaAhorro' | 'colchon';

export interface Indicador {
  id: IndicadorId;
  nombre: string;
  /** Fracción (0.35) o meses (colchón). null si faltan datos. */
  valor: number | null;
  unidad: 'fraccion' | 'meses';
  estado: Estado;
  numerador: Centavos | null;
  denominador: Centavos | null;
  /** Umbrales usados: sano hasta/desde y alerta hasta/desde. */
  umbralSano: number;
  umbralAlerta: number;
  mayorEsMejor: boolean;
  formula: string;
  etiqueta: 'CALCULO';
}

function estadoMenorEsMejor(num: number, den: number, sano: number, alerta: number): Estado {
  if (compararFraccion(num, den, sano) <= 0) return 'sano';
  if (compararFraccion(num, den, alerta) <= 0) return 'alerta';
  return 'critico';
}

function estadoMayorEsMejor(num: number, den: number, sano: number, alerta: number): Estado {
  if (compararFraccion(num, den, sano) >= 0) return 'sano';
  if (compararFraccion(num, den, alerta) >= 0) return 'alerta';
  return 'critico';
}

interface Def {
  id: IndicadorId;
  nombre: string;
  formula: string;
  unidad: 'fraccion' | 'meses';
  mayorEsMejor: boolean;
  sano: number;
  alerta: number;
  num: Centavos | undefined;
  den: Centavos | undefined;
}

export function calcularIndicadores(e: EntradaIndicadores, v: Valores): Indicador[] {
  const ing = e.ingresoNeto;
  const defs: Def[] = [
    { id: 'vivienda', nombre: 'Vivienda', formula: '(renta o hipoteca + mantenimiento) / ingreso neto', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_vivienda_sano, alerta: v.ind_vivienda_alerta, num: e.vivienda, den: ing },
    { id: 'gastosFijos', nombre: 'Gastos fijos totales', formula: 'gastos fijos (incluye pagos de deuda) / ingreso neto', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_fijos_sano, alerta: v.ind_fijos_alerta, num: e.gastosFijosTotales, den: ing },
    { id: 'deudaConsumo', nombre: 'Pagos de deuda de consumo', formula: 'pagos de deuda sin hipoteca / ingreso neto', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_deuda_consumo_sano, alerta: v.ind_deuda_consumo_alerta, num: e.pagosDeudaConsumo, den: ing },
    { id: 'deudaTotal', nombre: 'Pagos de toda la deuda', formula: 'pagos de deuda con hipoteca / ingreso neto', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_deuda_total_sano, alerta: v.ind_deuda_total_alerta, num: e.pagosDeudaTotal, den: ing },
    { id: 'telecom', nombre: 'Telecomunicaciones', formula: '(celular + internet + TV + streaming) / ingreso neto', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_telecom_sano, alerta: v.ind_telecom_alerta, num: e.telecom, den: ing },
    { id: 'usoTarjetas', nombre: 'Uso de tarjetas de crédito', formula: 'saldo de tarjetas / límite de crédito', unidad: 'fraccion', mayorEsMejor: false, sano: v.ind_uso_tarjetas_sano, alerta: v.ind_uso_tarjetas_alerta, num: e.saldoTarjetas, den: e.limiteTarjetas },
    { id: 'tasaAhorro', nombre: 'Tasa de ahorro', formula: '(ingreso − gasto total) / ingreso neto', unidad: 'fraccion', mayorEsMejor: true, sano: v.ind_ahorro_sano, alerta: v.ind_ahorro_alerta, num: e.ahorroMensual, den: ing },
    { id: 'colchon', nombre: 'Colchón de emergencia', formula: 'dinero líquido disponible / gastos esenciales del mes', unidad: 'meses', mayorEsMejor: true, sano: v.ind_colchon_sano, alerta: v.ind_colchon_alerta, num: e.fondoLiquido, den: e.gastosEsenciales },
  ];
  return defs.map((d) => {
    const hay = d.num !== undefined && d.den !== undefined && d.den > 0;
    const estado: Estado = !hay ? 'sinDatos' : d.mayorEsMejor ? estadoMayorEsMejor(d.num!, d.den!, d.sano, d.alerta) : estadoMenorEsMejor(d.num!, d.den!, d.sano, d.alerta);
    return {
      id: d.id,
      nombre: d.nombre,
      valor: hay ? fraccion(d.num!, d.den!) : null,
      unidad: d.unidad,
      estado,
      numerador: d.num ?? null,
      denominador: d.den ?? null,
      umbralSano: d.sano,
      umbralAlerta: d.alerta,
      mayorEsMejor: d.mayorEsMejor,
      formula: d.formula,
      etiqueta: 'CALCULO',
    };
  });
}

export interface ResumenSalud {
  sanos: number;
  alertas: number;
  criticos: number;
  sinDatos: number;
  /** El peor estado con datos (no es una calificación crediticia ni una puntuación inventada). */
  peor: Estado;
}

/** Salud financiera explicable: cuántos indicadores están sanos, en alerta o críticos. */
export function resumenSalud(ind: readonly Indicador[]): ResumenSalud {
  const n = (e: Estado) => ind.filter((i) => i.estado === e).length;
  const r = { sanos: n('sano'), alertas: n('alerta'), criticos: n('critico'), sinDatos: n('sinDatos') };
  return { ...r, peor: r.criticos ? 'critico' : r.alertas ? 'alerta' : r.sanos ? 'sano' : 'sinDatos' };
}
