// Asistente opcional con IA (Claude). Aquí se arma EXACTAMENTE lo que se enviaría, para mostrarlo antes de enviarlo.
// Por defecto solo van cifras agregadas y redondeadas: sin nombres de bancos, comercios ni movimientos.
import type { Centavos } from '../dinero';

export const MODELO_IA = 'claude-opus-5-5';

export const SISTEMA_IA = [
  'Eres el asistente de educación financiera de FINANZAS OS, una app personal para personas en México.',
  'Responde en español de México, claro y breve (máximo 250 palabras salvo que te pidan detalle).',
  'Reglas: propones, no impones; la persona decide. Nunca pidas contraseñas, claves ni datos bancarios.',
  'Orden de prioridades de la app: 1) estabilizar (sin déficit, sin deuda nueva, colchón de 1 mes), 2) saldar deudas caras',
  '(avalancha por costo real anual), 3) fondo de emergencia de 3 a 6 meses de gastos esenciales, 4) invertir.',
  'No recomiendes invertir mientras haya deuda revolvente cara. No recomiendes productos o instituciones específicas;',
  'puedes explicar tipos de instrumentos (Cetes, pagarés con protección IPAB, SOFIPOs con PROSOFIPO, PPR, ETF).',
  'Marca cada número que des como CÁLCULO (sale de los datos), ESTIMACIÓN (supuesto) o RECOMENDACIÓN.',
  'Si los datos no alcanzan para responder, dilo y explica qué dato falta. No es asesoría fiscal ni de inversión personalizada.',
].join(' ');

/** Redondea a cientos de pesos para no enviar cifras exactas. */
export const redondearCientos = (c: Centavos) => Math.round(c / 10_000) * 100;

export interface DatosResumen {
  etapa: number;
  nombreEtapa: string;
  ingresoMensual: Centavos;
  prestaciones: Centavos;
  gastos: { fijos: Centavos; necesarios: Centavos; deseos: Centavos; deudas: Centavos };
  superavit: Centavos;
  esenciales: Centavos;
  fondoLiquido: Centavos;
  deudas: { acreedor: string; tipo: string; saldo: Centavos; costoAnual: number; clase: string; pagoMensual: Centavos }[];
  indicadores: { nombre: string; estado: string; valor: number | null }[];
  gastoMesPorCategoria?: { categoria: string; monto: Centavos }[];
  invertido?: Centavos;
  objetivos?: { nombre: string; meta: Centavos; aportado: Centavos }[];
}

/** Resumen que se envía: agregado por defecto; con `detalle` incluye nombres de acreedores, categorías y metas. */
export function armarResumen(d: DatosResumen, detalle: boolean) {
  const r = redondearCientos;
  return {
    nota: 'Cifras mensuales en pesos mexicanos, redondeadas a cientos.',
    etapa: `${d.etapa} de 4: ${d.nombreEtapa}`,
    ingresoMensual: r(d.ingresoMensual),
    prestacionesRestringidas: r(d.prestaciones),
    gastosMensuales: { fijos: r(d.gastos.fijos), variablesNecesarios: r(d.gastos.necesarios), gustos: r(d.gastos.deseos), pagosDeDeuda: r(d.gastos.deudas) },
    sobranteMensual: r(d.superavit),
    gastosEsenciales: r(d.esenciales),
    fondoDeEmergencia: { liquido: r(d.fondoLiquido), mesesCubiertos: d.esenciales > 0 ? Math.round((d.fondoLiquido / d.esenciales) * 10) / 10 : null },
    deudas: d.deudas.map((x, i) => ({
      ...(detalle ? { acreedor: x.acreedor } : { deuda: `Deuda ${i + 1}` }),
      tipo: x.tipo,
      saldo: r(x.saldo),
      costoRealAnual: `${Math.round(x.costoAnual * 1000) / 10} %`,
      clase: x.clase,
      pagoMensual: r(x.pagoMensual),
    })),
    semaforo: d.indicadores.map((i) => ({ indicador: i.nombre, estado: i.estado, valor: i.valor === null ? null : Math.round(i.valor * 1000) / 1000 })),
    ...(d.invertido !== undefined ? { invertido: r(d.invertido) } : {}),
    ...(detalle && d.gastoMesPorCategoria?.length ? { gastoDelMesPorCategoria: d.gastoMesPorCategoria.map((g) => ({ categoria: g.categoria, monto: r(g.monto) })) } : {}),
    ...(detalle && d.objetivos?.length ? { metas: d.objetivos.map((o) => ({ meta: o.nombre, objetivo: r(o.meta), llevas: r(o.aportado) })) } : {}),
  };
}

export interface PeticionIa {
  modelo: string;
  sistema: string;
  mensaje: string;
}

/** Lo que viaja a la API (se muestra completo en la vista previa). */
export function armarPeticion(pregunta: string, resumen: ReturnType<typeof armarResumen>): PeticionIa {
  const p = pregunta.trim().slice(0, 2000);
  return { modelo: MODELO_IA, sistema: SISTEMA_IA, mensaje: `Mis datos (resumen de FINANZAS OS):\n${JSON.stringify(resumen, null, 2)}\n\nMi pregunta: ${p}` };
}
