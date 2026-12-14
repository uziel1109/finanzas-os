// Diagnóstico financiero: la radiografía del mes a partir de lo que capturaste.
// Flujo, distribución del gasto, semáforo de indicadores, los 5 hallazgos con más impacto en pesos,
// plan de acción con fechas estimadas, foto mensual (para el nivel sano de deuda) y etapa actual.
import { aExacto, compararFraccion, multiplicarTasa, redondearACentavos, sumar, tasaEscalada, type Centavos } from './dinero';
import { clasificarCosto, costoRealAnual, NOMBRE_CLASE, type ClaseDeuda, type TipoDeuda } from './deudas';
import { determinarEtapa, type ResultadoEtapa } from './etapas';
import { mesesEntre, sumarMeses, type Mes } from './fechas';
import { mensualizar, type Frecuencia } from './frecuencias';
import { calcularIndicadores, resumenSalud, type CategoriaFijo, type Indicador, type ResumenSalud } from './indicadores';
import { evaluarNivelSano, type DeudaEnMes, type FotoMes } from './nivelSano';
import type { Valores } from './parametros';
import { simularPlan, type DeudaPlan } from './planDeudas';

export type Ambito = 'personal' | 'negocio';

export interface IngresoDx {
  nombre: string;
  monto: Centavos;
  frecuencia: Frecuencia;
  ambito: Ambito;
  /** Prestación de uso limitado (vales, monedero de tienda). */
  restringido: boolean;
  /** Si es restringido: 'esenciales' cubre gastos necesarios; 'otro' no cuenta. */
  usoPermitido?: 'esenciales' | 'otro' | null;
  activo: boolean;
}

export interface GastoFijoDx {
  nombre: string;
  categoria: CategoriaFijo;
  monto: Centavos;
  frecuencia: Frecuencia;
  esencial: boolean;
  ambito: Ambito;
  activo: boolean;
}

export interface EstimacionDx {
  nombre: string;
  tipo: 'necesario' | 'deseo';
  montoMensual: Centavos;
}

export interface DeudaDx {
  id: string;
  acreedor: string;
  tipo: TipoDeuda;
  saldo: Centavos;
  tasaAnual: number;
  cobraIva: boolean;
  pagoMinimo: Centavos;
  periodicidad: 'semanal' | 'quincenal' | 'mensual';
  limiteCredito?: Centavos | null;
  cargosAnuales?: Centavos | null;
  interesesFijos: boolean;
  totalero: boolean;
  atrasosRecientes: number;
  saldoCreciente: boolean;
  soloMinimo?: boolean;
  pagadaConCredito?: boolean;
  ambito: Ambito;
}

export interface MsiDx {
  descripcion: string;
  mensualidad: Centavos;
  totalMensualidades: number;
  primerMes: Mes;
}

export interface CuentaDx {
  nombre: string;
  tipo: 'efectivo' | 'debito' | 'credito' | 'inversion';
  saldo: Centavos;
  esColchon: boolean;
  restringida: boolean;
  ambito: Ambito;
}

export interface EntradaDiagnostico {
  mes: Mes;
  ingresos: readonly IngresoDx[];
  gastosFijos: readonly GastoFijoDx[];
  estimaciones: readonly EstimacionDx[];
  deudas: readonly DeudaDx[];
  msi: readonly MsiDx[];
  cuentas: readonly CuentaDx[];
  mesesFondoObjetivo: number;
  /** El diagnóstico ya se completó (para la etapa). */
  completo: boolean;
  /** Fotos de meses anteriores (para contar meses seguidos de nivel sano). */
  fotosPrevias?: readonly FotoMes[];
  v: Valores;
}

export type GrupoGasto = 'fijos' | 'necesarios' | 'deseos' | 'deudas';
export const NOMBRE_GRUPO: Record<GrupoGasto, string> = { fijos: 'Gastos fijos', necesarios: 'Variables necesarios', deseos: 'Gustos y deseos', deudas: 'Pagos de deudas' };

export interface DeudaClasificada {
  id: string;
  acreedor: string;
  tipo: TipoDeuda;
  saldo: Centavos;
  costo: number;
  clase: ClaseDeuda;
  pagoMensual: Centavos;
  interesesFijos: boolean;
  totalero: boolean;
}

export interface Hallazgo {
  id: string;
  titulo: string;
  detalle: string;
  /** Lo que cuesta o libera al año (null si no se mide en pesos). */
  impactoAnual: Centavos | null;
  nivel: 'crit' | 'serious' | 'warn';
  etiqueta: 'CALCULO' | 'ESTIMACION';
}

export interface PasoPlan {
  titulo: string;
  detalle: string;
  /** Mes estimado (null si depende de algo que aún no pasa). */
  mes: Mes | null;
}

export interface Diagnostico {
  mes: Mes;
  /** Ingreso personal en efectivo al mes (sin negocio ni prestaciones). */
  ingresoNeto: Centavos;
  /** Prestaciones restringidas al mes (vales, monederos). */
  prestaciones: Centavos;
  /** Parte de las prestaciones que cubre gastos necesarios. */
  valesAplicados: Centavos;
  gastos: Record<GrupoGasto, Centavos> & { total: Centavos };
  distribucion: { grupo: GrupoGasto; monto: Centavos; fraccion: number }[];
  /** Ingreso + vales aplicados − gastos (negativo = déficit). */
  superavit: Centavos;
  esenciales: Centavos;
  fondoLiquido: Centavos;
  /** Meses para juntar el colchón de 1 mes con el sobrante actual (0 si ya está; null si no hay sobrante). */
  mesesParaColchon: number | null;
  indicadores: Indicador[];
  salud: ResumenSalud;
  deudas: DeudaClasificada[];
  totalDeuda: Centavos;
  hallazgos: Hallazgo[];
  plan: PasoPlan[];
  foto: FotoMes;
  etapa: ResultadoEtapa;
}

const pctTexto = (f: number) => `${(f * 100).toLocaleString('es-MX', { maximumFractionDigits: 1 })} %`;
const mxn = (c: Centavos) => `$${Math.round(c / 100).toLocaleString('es-MX')}`;
const NIVEL: Record<ClaseDeuda, Hallazgo['nivel']> = { toxica: 'crit', cara: 'serious', manejable: 'warn' };

/** MSI con mensualidades pendientes en el mes. */
export function msiVigentes(msi: readonly MsiDx[], mes: Mes): MsiDx[] {
  return msi.filter((m) => {
    const t = mesesEntre(m.primerMes, mes);
    return t >= 0 && t < m.totalMensualidades;
  });
}

export function diagnosticar(e: EntradaDiagnostico): Diagnostico {
  const { v } = e;
  const personal = <T extends { ambito: Ambito }>(xs: readonly T[]) => xs.filter((x) => x.ambito === 'personal');

  // ---------- Ingresos ----------
  const ingresos = personal(e.ingresos).filter((i) => i.activo);
  const ingresoNeto = sumar(ingresos.filter((i) => !i.restringido).map((i) => mensualizar(i.monto, i.frecuencia)));
  const prestacionesEsenciales = sumar(ingresos.filter((i) => i.restringido && i.usoPermitido === 'esenciales').map((i) => mensualizar(i.monto, i.frecuencia)));
  const prestaciones = sumar(ingresos.filter((i) => i.restringido).map((i) => mensualizar(i.monto, i.frecuencia)));

  // ---------- Gastos ----------
  const fijos = personal(e.gastosFijos).filter((g) => g.activo);
  const fijosMes = fijos.map((g) => ({ ...g, mensual: mensualizar(g.monto, g.frecuencia) }));
  const gastoFijo = sumar(fijosMes.map((g) => g.mensual));
  const necesarios = sumar(e.estimaciones.filter((x) => x.tipo === 'necesario').map((x) => x.montoMensual));
  const deseos = sumar(e.estimaciones.filter((x) => x.tipo === 'deseo').map((x) => x.montoMensual));
  const valesAplicados = Math.min(prestacionesEsenciales, necesarios);

  const deudasActivas = personal(e.deudas).filter((d) => d.saldo > 0);
  // Una tarjeta que se paga completa no es un pago de deuda: sus compras ya están en los gastos.
  const conPago = deudasActivas.filter((d) => !(d.tipo === 'tarjeta' && d.totalero));
  const pagoMensual = (d: DeudaDx) => mensualizar(d.pagoMinimo, d.periodicidad);
  const pagoHipoteca = sumar(conPago.filter((d) => d.tipo === 'hipotecario').map(pagoMensual));
  const msiMes = sumar(msiVigentes(e.msi, e.mes).map((m) => m.mensualidad));
  const pagoConsumo = sumar([...conPago.filter((d) => d.tipo !== 'hipotecario').map(pagoMensual), msiMes]);
  const pagosDeuda = pagoConsumo + pagoHipoteca;

  const gastos = { fijos: gastoFijo, necesarios, deseos, deudas: pagosDeuda, total: gastoFijo + necesarios + deseos + pagosDeuda };
  const distribucion = (['fijos', 'necesarios', 'deseos', 'deudas'] as const).map((grupo) => ({ grupo, monto: gastos[grupo], fraccion: gastos.total > 0 ? gastos[grupo] / gastos.total : 0 }));
  const superavit = ingresoNeto + valesAplicados - gastos.total;

  // Esenciales: fijos esenciales + variables necesarios + pagos obligatorios de deuda.
  const esenciales = sumar(fijosMes.filter((g) => g.esencial).map((g) => g.mensual)) + necesarios + pagosDeuda;
  const liquidas = personal(e.cuentas).filter((c) => (c.tipo === 'efectivo' || c.tipo === 'debito') && !c.restringida);
  const fondoLiquido = sumar(liquidas.map((c) => Math.max(0, c.saldo)));

  // ---------- Deudas ----------
  const deudas: DeudaClasificada[] = deudasActivas
    .map((d) => {
      const costo = d.totalero ? 0 : costoRealAnual({ ...d, cargosAnuales: d.cargosAnuales ?? undefined }, v.iva_intereses);
      return { id: d.id, acreedor: d.acreedor, tipo: d.tipo, saldo: d.saldo, costo, clase: clasificarCosto(costo, v), pagoMensual: d.tipo === 'tarjeta' && d.totalero ? 0 : pagoMensual(d), interesesFijos: d.interesesFijos, totalero: d.totalero };
    })
    .sort((a, b) => b.costo - a.costo);
  const totalDeuda = sumar(deudas.map((d) => d.saldo));
  // Una tarjeta liquidada (saldo 0) sigue abierta: cuenta en el uso de tarjetas como 0 % de su límite.
  const tarjetas = personal(e.deudas).filter((d) => d.tipo === 'tarjeta');
  const limites = tarjetas.filter((d) => (d.limiteCredito ?? 0) > 0);

  // ---------- Indicadores ----------
  const vivienda = sumar(fijosMes.filter((g) => g.categoria === 'vivienda' || g.categoria === 'hipoteca').map((g) => g.mensual)) + pagoHipoteca;
  const telecom = sumar(fijosMes.filter((g) => g.categoria === 'telecom').map((g) => g.mensual));
  const indicadores = calcularIndicadores(
    {
      ingresoNeto,
      vivienda,
      gastosFijosTotales: gastoFijo + pagosDeuda,
      pagosDeudaConsumo: pagoConsumo,
      pagosDeudaTotal: pagosDeuda,
      telecom,
      saldoTarjetas: limites.length ? sumar(limites.map((d) => d.saldo)) : undefined,
      limiteTarjetas: limites.length ? sumar(limites.map((d) => d.limiteCredito ?? 0)) : undefined,
      ahorroMensual: superavit,
      fondoLiquido,
      gastosEsenciales: esenciales,
    },
    v,
  );
  const ind = Object.fromEntries(indicadores.map((i) => [i.id, i]));

  // ---------- Hallazgos ----------
  const hallazgos: Hallazgo[] = [];
  if (superavit < 0) {
    hallazgos.push({ id: 'deficit', titulo: `Gastas ${mxn(-superavit)} más de lo que ganas cada mes`, detalle: 'Cerrar este déficit es la prioridad número uno: mientras exista, la deuda sigue creciendo.', impactoAnual: -superavit * 12, nivel: 'crit', etiqueta: 'CALCULO' });
  }
  for (const clase of ['toxica', 'cara'] as const) {
    const ds = deudas.filter((d) => d.clase === clase);
    if (!ds.length) continue;
    const intereses = sumar(ds.map((d) => redondearACentavos(multiplicarTasa(aExacto(d.saldo), tasaEscalada(d.costo)))));
    const nombres = ds.map((d) => d.acreedor).join(', ');
    hallazgos.push({
      id: `deuda-${clase}`,
      titulo: `${clase === 'toxica' ? 'Tus deudas tóxicas te cuestan' : 'Tus deudas caras te cuestan'} cerca de ${mxn(intereses)} al año`,
      detalle: `${nombres}: ${NOMBRE_CLASE[clase].toLowerCase()} (${clase === 'toxica' ? `más de ${pctTexto(v.deuda_toxica_mas_de)}` : `más de ${pctTexto(v.deuda_cara_mas_de)}`} de costo real). ${clase === 'toxica' ? 'Se liquidan primero, antes de cualquier inversión.' : 'Se liquidan antes de invertir a largo plazo.'}`,
      impactoAnual: intereses,
      nivel: NIVEL[clase],
      etiqueta: 'ESTIMACION',
    });
  }
  const exceso = (i: Indicador) => (i.estado === 'sano' || i.estado === 'sinDatos' || i.numerador === null || i.denominador === null ? 0 : Math.max(0, i.numerador - Math.round(i.denominador * i.umbralSano)));
  if (exceso(ind.vivienda) > 0) {
    hallazgos.push({ id: 'vivienda', titulo: `Tu vivienda se lleva el ${pctTexto(ind.vivienda.valor!)} de tu ingreso`, detalle: `Lo sano es hasta ${pctTexto(v.ind_vivienda_sano)}. La diferencia son ${mxn(exceso(ind.vivienda))} al mes; revisa opciones al renovar tu contrato.`, impactoAnual: exceso(ind.vivienda) * 12, nivel: ind.vivienda.estado === 'critico' ? 'crit' : 'serious', etiqueta: 'CALCULO' });
  }
  if (exceso(ind.telecom) > 0) {
    hallazgos.push({ id: 'telecom', titulo: `Pagas ${mxn(telecom)} al mes en celular, internet, TV y streaming`, detalle: `Es el ${pctTexto(ind.telecom.valor!)} de tu ingreso; lo sano es hasta ${pctTexto(v.ind_telecom_sano)}. Bajar al umbral libera ${mxn(exceso(ind.telecom))} al mes.`, impactoAnual: exceso(ind.telecom) * 12, nivel: ind.telecom.estado === 'critico' ? 'crit' : 'serious', etiqueta: 'CALCULO' });
  }
  if (deseos > 0) {
    const recorte = Math.round(deseos * v.hallazgo_recorte_deseos);
    hallazgos.push({ id: 'deseos', titulo: `Recortar ${pctTexto(v.hallazgo_recorte_deseos)} de tus gustos libera ${mxn(recorte * 12)} al año`, detalle: `Hoy son ${mxn(deseos)} al mes en gustos y deseos. Tú eliges cuáles; ese dinero iría a tus deudas.`, impactoAnual: recorte * 12, nivel: 'warn', etiqueta: 'ESTIMACION' });
  }
  if (ind.usoTarjetas.estado === 'alerta' || ind.usoTarjetas.estado === 'critico') {
    hallazgos.push({ id: 'tarjetas', titulo: `Usas el ${pctTexto(ind.usoTarjetas.valor!)} del límite de tus tarjetas`, detalle: `Arriba de ${pctTexto(v.ind_uso_tarjetas_sano)} afecta tu historial en el Buró y es señal de espiral de deuda.`, impactoAnual: null, nivel: ind.usoTarjetas.estado === 'critico' ? 'crit' : 'serious', etiqueta: 'CALCULO' });
  }
  if (ind.colchon.estado === 'critico') {
    hallazgos.push({ id: 'colchon', titulo: 'No tienes colchón para un imprevisto', detalle: `Tienes ${ind.colchon.valor !== null ? ind.colchon.valor.toLocaleString('es-MX', { maximumFractionDigits: 1 }) : '0'} meses de gastos esenciales; un imprevisto te obligaría a usar tarjeta.`, impactoAnual: null, nivel: 'crit', etiqueta: 'CALCULO' });
  }
  const atrasadas = deudasActivas.filter((d) => d.atrasosRecientes > 0);
  if (atrasadas.length) {
    hallazgos.push({ id: 'atrasos', titulo: 'Tuviste pagos atrasados en los últimos 3 meses', detalle: `${atrasadas.map((d) => d.acreedor).join(', ')}: los atrasos generan recargos e intereses moratorios y afectan tu Buró.`, impactoAnual: null, nivel: 'serious', etiqueta: 'CALCULO' });
  }
  const crecientes = deudasActivas.filter((d) => d.saldoCreciente || d.pagadaConCredito);
  if (crecientes.length) {
    hallazgos.push({ id: 'creciente', titulo: 'Sigues generando deuda nueva', detalle: `${crecientes.map((d) => d.acreedor).join(', ')}: ${crecientes.some((d) => d.pagadaConCredito) ? 'pagar una deuda con otra solo la cambia de lugar' : 'el saldo sube'}. Mientras no se detenga, ningún plan de pago avanza.`, impactoAnual: null, nivel: 'crit', etiqueta: 'CALCULO' });
  }
  // Los 5 más importantes (primero por gravedad, después por pesos), mostrados en orden de impacto en pesos.
  const orden: Record<Hallazgo['nivel'], number> = { crit: 0, serious: 1, warn: 2 };
  const porImpacto = (a: Hallazgo, b: Hallazgo) => {
    if (a.impactoAnual !== null && b.impactoAnual !== null) return b.impactoAnual - a.impactoAnual;
    if (a.impactoAnual !== null) return -1;
    if (b.impactoAnual !== null) return 1;
    return orden[a.nivel] - orden[b.nivel];
  };
  const principales = [...hallazgos].sort((a, b) => orden[a.nivel] - orden[b.nivel] || porImpacto(a, b)).slice(0, 5).sort(porImpacto);

  // ---------- Foto del mes y etapa ----------
  const deudasEnMes: DeudaEnMes[] = deudas.map((d) => ({ id: d.id, nombre: d.acreedor, tipo: d.tipo, saldo: d.saldo, costoRealAnual: d.costo, totalero: d.totalero }));
  const foto: FotoMes = {
    mes: e.mes,
    ingresoNeto,
    pagosDeudaConsumo: pagoConsumo,
    saldoTarjetas: sumar(limites.map((d) => d.saldo)),
    limiteTarjetas: sumar(limites.map((d) => d.limiteCredito ?? 0)),
    fondoLiquido,
    gastosEsenciales: esenciales,
    atrasos: atrasadas.length,
    deudas: deudasEnMes,
  };
  const fotos = [...(e.fotosPrevias ?? []).filter((f) => f.mes < e.mes), foto].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  const ns = evaluarNivelSano(fotos, v);
  const etapa = determinarEtapa(
    { diagnosticoCompleto: e.completo, superavitMensual: superavit, generaDeudaNueva: crecientes.length > 0, fondoLiquido, gastosEsenciales: esenciales, mesesFondoObjetivo: e.mesesFondoObjetivo, mesesSeguidosNivelSano: ns.mesesSeguidos, deudasActuales: deudasEnMes },
    v,
  );

  const colchon = Math.round(esenciales * v.colchon_minimo_meses);
  const mesesParaColchon = fondoLiquido >= colchon ? 0 : superavit > 0 ? Math.ceil((colchon - fondoLiquido) / superavit) : null;

  return {
    mes: e.mes,
    ingresoNeto,
    prestaciones,
    valesAplicados,
    gastos,
    distribucion,
    superavit,
    esenciales,
    fondoLiquido,
    mesesParaColchon,
    indicadores,
    salud: resumenSalud(indicadores),
    deudas,
    totalDeuda,
    hallazgos: principales,
    plan: planDeAccion({ e, superavit, esenciales, fondoLiquido, deudasActivas, deudas, pagoMensual }),
    foto,
    etapa,
  };
}

/**
 * Plan de acción con fechas estimadas (ESTIMACIÓN): colchón de 1 mes → deudas (avalancha con el sobrante)
 * → fondo de emergencia completo → invertir. El plan empieza el mes siguiente al diagnóstico.
 */
function planDeAccion(x: {
  e: EntradaDiagnostico;
  superavit: Centavos;
  esenciales: Centavos;
  fondoLiquido: Centavos;
  deudasActivas: DeudaDx[];
  deudas: DeudaClasificada[];
  pagoMensual: (d: DeudaDx) => Centavos;
}): PasoPlan[] {
  const { e, superavit, esenciales, v } = { ...x, v: x.e.v };
  const inicio = sumarMeses(e.mes, 1);
  const mesDe = (t: number) => sumarMeses(inicio, Math.max(0, t - 1));
  const pasos: PasoPlan[] = [];
  if (superavit <= 0) {
    pasos.push({ titulo: superavit < 0 ? `Cierra el déficit de ${mxn(-superavit)} al mes` : 'Logra que te sobre dinero cada mes', detalle: 'Recorta gastos fijos y gustos, o aumenta tus ingresos. Sin sobrante no hay plan que avance.', mes: null });
    pasos.push({ titulo: 'Después: colchón, deudas, fondo de emergencia e inversión', detalle: 'Las fechas aparecen en cuanto haya sobrante mensual.', mes: null });
    return pasos;
  }
  let t = 0;
  let fondo = x.fondoLiquido;
  const colchon = Math.round(esenciales * v.colchon_minimo_meses);
  if (fondo < colchon) {
    const meses = Math.ceil((colchon - fondo) / superavit);
    t += meses;
    fondo = colchon;
    pasos.push({ titulo: `Junta tu colchón de ${mxn(colchon)} (1 mes de gastos esenciales)`, detalle: `Apartando ${mxn(superavit)} al mes, en ${meses} ${meses === 1 ? 'mes' : 'meses'}.`, mes: mesDe(t) });
  }

  // Reciben pago extra solo las deudas caras y tóxicas (las manejables se pagan puntual y se puede invertir en paralelo).
  const clase = new Map(x.deudas.map((d) => [d.id, d.clase]));
  const conExtra = x.deudasActivas.filter((d) => d.tipo !== 'hipotecario' && !(d.tipo === 'tarjeta' && d.totalero) && clase.get(d.id) !== 'manejable');
  let mensualLibre = superavit;
  if (conExtra.length) {
    const plan: DeudaPlan[] = conExtra.map((d) => ({ id: d.id, nombre: d.acreedor, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: x.pagoMensual(d), interesesFijos: d.interesesFijos }));
    const minimos = sumar(plan.map((d) => d.pagoMinimo));
    const r = simularPlan(plan, minimos + superavit, 'avalancha', { ivaIntereses: v.iva_intereses });
    if (r.meses === null) {
      pasos.push({ titulo: 'Con tu sobrante actual las deudas no se liquidan', detalle: `Pagando ${mxn(minimos + superavit)} al mes, los intereses ganan. Recorta gastos para aumentar el pago o negocia con el banco.`, mes: null });
      return pasos;
    }
    const mesDeuda = (ids: string[]) => Math.max(0, ...ids.map((id) => r.porDeuda.find((p) => p.id === id)!.mesLiquidacion ?? 0));
    const toxicas = conExtra.filter((d) => clase.get(d.id) === 'toxica').map((d) => d.id);
    if (toxicas.length) {
      pasos.push({ titulo: 'Libre de deudas tóxicas', detalle: `Con avalancha: ${mxn(minimos + superavit)} al mes a tus deudas caras, primero a la más cara.`, mes: mesDe(t + mesDeuda(toxicas)) });
    }
    if (toxicas.length < conExtra.length || !toxicas.length) {
      pasos.push({ titulo: 'Nivel sano de deuda: sin deudas caras', detalle: `Ninguna deuda arriba de ${pctTexto(v.ns_costo_max)} de costo real.`, mes: mesDe(t + r.meses) });
    }
    t += r.meses;
    // Lo que pagabas a esas deudas pasa al fondo y luego a inversión.
    mensualLibre = superavit + minimos;
  }
  const esencialesDespues = Math.max(0, esenciales - (mensualLibre - superavit));
  const objetivo = Math.round(esencialesDespues * e.mesesFondoObjetivo);
  if (fondo < objetivo) {
    const meses = Math.ceil((objetivo - fondo) / mensualLibre);
    t += meses;
    pasos.push({ titulo: `Fondo de emergencia completo: ${mxn(objetivo)}`, detalle: `${e.mesesFondoObjetivo} meses de gastos esenciales, apartando ${mxn(mensualLibre)} al mes durante ${meses} ${meses === 1 ? 'mes' : 'meses'}.`, mes: mesDe(t) });
  }
  pasos.push({ titulo: `Empiezas a invertir ${mxn(mensualLibre)} al mes`, detalle: 'Retiro con beneficio fiscal, metas de 1 a 5 años y largo plazo, según tu perfil.', mes: mesDe(t + 1) });
  return pasos;
}

export interface EvaluacionMsi {
  fijosAntes: number | null;
  fijosDespues: number | null;
  estadoFijos: Indicador['estado'];
  consumoDespues: number | null;
  estadoConsumo: Indicador['estado'];
  /** Se puede aceptar sin pasar ningún umbral sano. */
  aceptable: boolean;
}

/** "¿Acepto otra compra a meses?": cómo quedarían tus gastos fijos y tus pagos de deuda con esa mensualidad. */
export function evaluarNuevoMsi(dx: Diagnostico, mensualidad: Centavos, v: Valores): EvaluacionMsi {
  const ind = Object.fromEntries(dx.indicadores.map((i) => [i.id, i]));
  const estado = (num: number, den: number, sano: number, alerta: number): Indicador['estado'] =>
    compararFraccion(num, den, sano) <= 0 ? 'sano' : compararFraccion(num, den, alerta) <= 0 ? 'alerta' : 'critico';
  const ingreso = dx.ingresoNeto;
  if (ingreso <= 0) return { fijosAntes: null, fijosDespues: null, estadoFijos: 'sinDatos', consumoDespues: null, estadoConsumo: 'sinDatos', aceptable: false };
  const fijos = (ind.gastosFijos.numerador ?? 0) + mensualidad;
  const consumo = (ind.deudaConsumo.numerador ?? 0) + mensualidad;
  const estadoFijos = estado(fijos, ingreso, v.ind_fijos_sano, v.ind_fijos_alerta);
  const estadoConsumo = estado(consumo, ingreso, v.ind_deuda_consumo_sano, v.ind_deuda_consumo_alerta);
  return { fijosAntes: ind.gastosFijos.valor, fijosDespues: fijos / ingreso, estadoFijos, consumoDespues: consumo / ingreso, estadoConsumo, aceptable: estadoFijos === 'sano' && estadoConsumo === 'sano' };
}
