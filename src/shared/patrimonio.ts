// Patrimonio neto: lo que tienes (cuentas, inversiones, retiro) menos lo que debes. Intereses que pagas vs. los que ganas.
import { aExacto, interesMensual, redondearACentavos, sumar, tasaEscalada, type Centavos } from './dinero';
import type { Mes } from './fechas';

export interface EntradaPatrimonio {
  cuentas: readonly { nombre: string; tipo: string; saldo: Centavos; ambito?: string }[];
  inversiones: readonly { nombre: string; valor: Centavos; clase: string }[];
  deudas: readonly { acreedor: string; saldo: Centavos; tipo?: string }[];
}

export interface Patrimonio {
  liquidez: Centavos;
  invertido: Centavos;
  retiro: Centavos;
  activos: Centavos;
  pasivos: Centavos;
  neto: Centavos;
  /** Proporción de tus activos que está invertida (trabajando). */
  proporcionInvertida: number | null;
}

export function calcularPatrimonio(e: EntradaPatrimonio): Patrimonio {
  // Las cuentas de crédito no son activos: lo que debes en ellas está en tus deudas.
  const liquidez = sumar(e.cuentas.filter((c) => c.tipo !== 'credito' && (c.ambito ?? 'personal') === 'personal').map((c) => Math.max(0, c.saldo)));
  const retiro = sumar(e.inversiones.filter((i) => i.clase === 'retiro').map((i) => i.valor));
  const invertido = sumar(e.inversiones.filter((i) => i.clase !== 'retiro').map((i) => i.valor));
  const activos = liquidez + invertido + retiro;
  const pasivos = sumar(e.deudas.map((d) => d.saldo));
  return { liquidez, invertido, retiro, activos, pasivos, neto: activos - pasivos, proporcionInvertida: activos > 0 ? (invertido + retiro) / activos : null };
}

export interface EntradaIntereses {
  deudas: readonly { saldo: Centavos; tasaAnual: number; cobraIva: boolean; interesesFijos?: boolean }[];
  inversiones: readonly { valor: Centavos; tasaNeta: number }[];
  ivaIntereses: number;
}

/** Intereses de un mes (ESTIMACIÓN con saldos y tasas de hoy): los que pagas y los que ganas. */
export function interesesDelMes(e: EntradaIntereses): { pagados: Centavos; ganados: Centavos } {
  const pagados = sumar(
    e.deudas
      .filter((d) => !d.interesesFijos && d.saldo > 0)
      .map((d) => {
        const i = redondearACentavos(interesMensual(aExacto(d.saldo), tasaEscalada(d.tasaAnual)));
        return d.cobraIva ? Math.round(i * (1 + e.ivaIntereses)) : i;
      }),
  );
  const ganados = sumar(e.inversiones.filter((i) => i.valor > 0).map((i) => redondearACentavos(interesMensual(aExacto(i.valor), tasaEscalada(Math.max(0, i.tasaNeta))))));
  return { pagados, ganados };
}

export interface PuntoPatrimonio {
  mes: Mes;
  neto: Centavos;
  activos: Centavos;
  pasivos: Centavos;
}

/** Serie mensual a partir de tus cierres de mes más el valor de hoy. */
export function seriePatrimonio(cierres: readonly PuntoPatrimonio[], actual: PuntoPatrimonio): PuntoPatrimonio[] {
  const m = new Map(cierres.map((c) => [c.mes, c]));
  m.set(actual.mes, actual);
  return [...m.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1));
}
