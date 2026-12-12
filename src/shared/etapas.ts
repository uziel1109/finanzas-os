// Etapas del sistema, en orden obligatorio, y bloqueo del módulo de inversión.
import { aExacto, compararFraccion, multiplicarTasa, redondearACentavos, tasaEscalada, type Centavos } from './dinero';
import { revolventesCaras, type DeudaEnMes } from './nivelSano';
import type { Valores } from './parametros';

export type Etapa = 0 | 1 | 2 | 3 | 4;

export const ETAPAS: { n: Etapa; nombre: string; resumen: string }[] = [
  { n: 0, nombre: 'Diagnóstico', resumen: 'Radiografía de ingresos, gastos, gastos fijos y deudas.' },
  { n: 1, nombre: 'Estabilizar', resumen: 'Cerrar el déficit, dejar de generar deuda nueva y juntar un colchón de 1 mes.' },
  { n: 2, nombre: 'Saldar deudas', resumen: 'Liquidar las deudas tóxicas y caras hasta el nivel sano de deuda.' },
  { n: 3, nombre: 'Fondo de emergencia', resumen: 'De 3 a 6 meses de gastos esenciales.' },
  { n: 4, nombre: 'Invertir', resumen: 'Repartir el excedente entre retiro, metas y largo plazo.' },
];

export interface EntradaEtapa {
  diagnosticoCompleto: boolean;
  /** Ingreso − gastos del mes (negativo = déficit). */
  superavitMensual: Centavos;
  /** El saldo de tarjetas o préstamos creció este mes por compras nuevas. */
  generaDeudaNueva: boolean;
  fondoLiquido: Centavos;
  gastosEsenciales: Centavos;
  /** Meses de fondo de emergencia que eligió la persona (entre el mínimo y el máximo). */
  mesesFondoObjetivo: number;
  /** De `evaluarNivelSano`. */
  mesesSeguidosNivelSano: number;
  /** Deudas vigentes hoy. */
  deudasActuales: readonly DeudaEnMes[];
}

export interface Requisito {
  texto: string;
  cumple: boolean;
}

export interface ResultadoEtapa {
  etapa: Etapa;
  /** Qué falta para pasar a la siguiente etapa (vacío en la etapa 4). */
  requisitosSiguiente: Requisito[];
  inversionDesbloqueada: boolean;
  motivoBloqueo: string | null;
}

export function determinarEtapa(e: EntradaEtapa, v: Valores): ResultadoEtapa {
  const tieneColchon = (meses: number) => e.gastosEsenciales > 0 && compararFraccion(e.fondoLiquido, e.gastosEsenciales, meses) >= 0;
  const objetivo = Math.min(Math.max(e.mesesFondoObjetivo, v.fondo_meses_min), v.fondo_meses_max);
  const caras = revolventesCaras(e.deudasActuales, v);

  const pasos: Requisito[][] = [
    [{ texto: 'Completar el diagnóstico (ingresos, gastos fijos y deudas)', cumple: e.diagnosticoCompleto }],
    [
      { texto: 'Sin déficit: ingresos iguales o mayores que los gastos', cumple: e.superavitMensual >= 0 },
      { texto: 'Dejar de generar deuda nueva', cumple: !e.generaDeudaNueva },
      { texto: `Colchón de ${v.colchon_minimo_meses} mes de gastos esenciales`, cumple: tieneColchon(v.colchon_minimo_meses) },
    ],
    [
      { texto: `Nivel sano de deuda durante ${v.ns_meses_seguidos} meses seguidos (llevas ${e.mesesSeguidosNivelSano})`, cumple: e.mesesSeguidosNivelSano >= v.ns_meses_seguidos },
      { texto: `Ninguna tarjeta o crédito revolvente con costo mayor a ${Math.round(v.ns_costo_max * 100)} % sin pagar completo`, cumple: caras.length === 0 },
    ],
    [{ texto: `Fondo de emergencia de ${objetivo} meses de gastos esenciales`, cumple: tieneColchon(objetivo) }],
  ];

  let etapa: Etapa = 4;
  for (let n = 0; n < pasos.length; n++) {
    if (!pasos[n].every((r) => r.cumple)) {
      etapa = n as Etapa;
      break;
    }
  }
  const inversionDesbloqueada = etapa === 4;
  let motivoBloqueo: string | null = null;
  if (!inversionDesbloqueada) {
    motivoBloqueo =
      caras.length > 0
        ? `Mientras tengas deuda revolvente cara (${caras.map((d) => d.nombre).join(', ')}), cada peso rinde más pagándola que invirtiéndolo.`
        : `La inversión se desbloquea al terminar la etapa 3 (${ETAPAS[3].nombre}).`;
  }
  return { etapa, requisitosSiguiente: etapa < 4 ? pasos[etapa] : [], inversionDesbloqueada, motivoBloqueo };
}

/**
 * Costo anual de invertir mientras se debe (ESTIMACIÓN para el desbloqueo bajo tu responsabilidad):
 * "invertir $X al 7 % mientras debes $Y al 70 % te cuesta $Z al año".
 * Z = mín(X, Y) × (costo de la deuda − rendimiento esperado), si la deuda cuesta más.
 */
export function costoDeInvertirConDeuda(montoInvertido: Centavos, rendimientoEsperado: number, saldoDeuda: Centavos, costoDeuda: number): Centavos {
  const diferencia = costoDeuda - rendimientoEsperado;
  if (diferencia <= 0 || montoInvertido <= 0 || saldoDeuda <= 0) return 0;
  const base = Math.min(montoInvertido, saldoDeuda);
  return redondearACentavos(multiplicarTasa(aExacto(base), tasaEscalada(diferencia)));
}
