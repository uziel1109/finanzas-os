// Movimientos: saldos reales por cuenta, resumen del periodo y transferencias entre tus cuentas
// (las dos patas comparten transferenciaId y no cuentan como gasto ni ingreso).
import { sumar, type Centavos } from './dinero';
import type { Dia } from './fechas';

export type TipoCategoria = 'NECESIDAD' | 'DESEO' | 'AHORRO_INVERSION' | 'DEUDA' | 'INGRESO';

export interface MovimientoM {
  id?: string;
  fecha: Dia;
  monto: Centavos;
  cuentaId: string;
  categoriaId?: string | null;
  transferenciaId?: string | null;
  clase?: string | null;
  comercio?: string | null;
  ambito?: 'personal' | 'negocio';
  creado?: string;
}

export interface CuentaM {
  id: string;
  saldoInicial: Centavos;
  fechaSaldoInicial?: Dia | null;
  saldoCapturado?: string | null;
}

export interface CategoriaM {
  id: string;
  nombre: string;
  tipo: TipoCategoria;
}

export const esTransferencia = (m: Pick<MovimientoM, 'transferenciaId' | 'clase'>) => !!m.transferenciaId || m.clase === 'transferencia';

/** ¿El movimiento ya estaba incluido en el saldo que capturaste? */
function cuentaParaSaldo(c: CuentaM, m: MovimientoM): boolean {
  if (!c.fechaSaldoInicial) return true;
  if (m.fecha > c.fechaSaldoInicial) return true;
  if (m.fecha < c.fechaSaldoInicial) return false;
  return !!(c.saldoCapturado && m.creado && m.creado >= c.saldoCapturado);
}

/** Saldo actual: el que capturaste más los movimientos posteriores. */
export function saldoCuenta(c: CuentaM, movs: readonly MovimientoM[]): Centavos {
  return c.saldoInicial + sumar(movs.filter((m) => m.cuentaId === c.id && cuentaParaSaldo(c, m)).map((m) => m.monto));
}

/**
 * Lo que se guarda al escribir el saldo de hoy. La hora se guarda en segundos: si hoy hubo un movimiento en este mismo
 * segundo, `saldoCuenta` lo sumaría otra vez, así que se compensa y el saldo queda justo en lo que escribiste.
 */
export function capturarSaldo(cuentaId: string, monto: Centavos, movs: readonly MovimientoM[], hoy: Dia, ahora: string): { saldoInicial: Centavos; fechaSaldoInicial: Dia; saldoCapturado: string } {
  const repetidos = movs.filter((m) => m.cuentaId === cuentaId && m.fecha === hoy && !!m.creado && m.creado >= ahora);
  return { saldoInicial: monto - sumar(repetidos.map((m) => m.monto)), fechaSaldoInicial: hoy, saldoCapturado: ahora };
}

export interface ResumenPeriodo {
  ingresos: Centavos;
  gastos: Centavos;
  neto: Centavos;
  porCategoria: Map<string, Centavos>;
  porTipo: Record<TipoCategoria | 'SIN', Centavos>;
  sinCategoria: number;
  movimientos: number;
}

/** Ingresos y gastos del periodo (fechas incluidas). Las transferencias propias no cuentan. */
export function resumenPeriodo(movs: readonly MovimientoM[], categorias: readonly CategoriaM[], desde: Dia, hasta: Dia): ResumenPeriodo {
  const tipo = new Map(categorias.map((c) => [c.id, c.tipo]));
  const enRango = movs.filter((m) => m.fecha >= desde && m.fecha <= hasta && !esTransferencia(m) && (m.ambito ?? 'personal') === 'personal');
  const porCategoria = new Map<string, Centavos>();
  const porTipo: ResumenPeriodo['porTipo'] = { NECESIDAD: 0, DESEO: 0, AHORRO_INVERSION: 0, DEUDA: 0, INGRESO: 0, SIN: 0 };
  let ingresos = 0;
  let gastos = 0;
  for (const m of enRango) {
    if (m.monto >= 0) ingresos += m.monto;
    else {
      gastos += -m.monto;
      const k = m.categoriaId ?? '';
      porCategoria.set(k, (porCategoria.get(k) ?? 0) - m.monto);
      porTipo[(m.categoriaId && tipo.get(m.categoriaId)) || 'SIN'] += -m.monto;
    }
  }
  return { ingresos, gastos, neto: ingresos - gastos, porCategoria, porTipo, sinCategoria: enRango.filter((m) => !m.categoriaId).length, movimientos: enRango.length };
}

/** Las dos patas de una transferencia entre tus cuentas. */
export function transferencia(origen: string, destino: string, monto: Centavos, fecha: Dia, id: string, nota?: string): MovimientoM[] {
  if (origen === destino) throw new Error('Elige dos cuentas distintas.');
  if (!Number.isSafeInteger(monto) || monto <= 0) throw new Error('El monto debe ser mayor que cero.');
  return [
    { fecha, monto: -monto, cuentaId: origen, transferenciaId: id, clase: 'transferencia', comercio: nota ?? null },
    { fecha, monto, cuentaId: destino, transferenciaId: id, clase: 'transferencia', comercio: nota ?? null },
  ];
}

/** Categorías más usadas (para los atajos de captura rápida). */
export function categoriasFrecuentes(movs: readonly MovimientoM[], n = 6): string[] {
  const c = new Map<string, number>();
  for (const m of movs) if (m.categoriaId && !esTransferencia(m)) c.set(m.categoriaId, (c.get(m.categoriaId) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}
