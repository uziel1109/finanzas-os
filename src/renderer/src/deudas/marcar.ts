// "Ya lo pagué" y deshacer, para deudas y gastos fijos. Lo usan el calendario de Inicio y los pagos de Deudas.
import { formatoMXN, type Centavos } from '@shared/dinero';
import { hoy } from '@shared/fechas';
import { CATEGORIA_DE_FIJO } from '@shared/presupuesto';
import type { Fila } from '@shared/db/esquema';
import type { DatosDiagnostico } from '../diagnostico/contexto';
import { api } from '../api';
import { deshacerPagoDeuda, registrarPagoDeuda } from './pagos';
import { deshacerPagoLinea, pagarMensualidadLinea } from './linea';

/** Cuentas desde las que puedes pagar (sin tarjetas de crédito ni vales). */
export const cuentasParaPagar = (cuentas: Fila<'cuentas'>[]) => cuentas.filter((c) => !c.archivada && c.tipo !== 'credito' && !c.restringida);

/** Cuenta desde la que se paga por defecto: la última usada o la de débito. */
export function cuentaPorDefecto(cuentas: Fila<'cuentas'>[]): string {
  const g = localStorage.getItem('finanzasos-ultima-cuenta');
  const propias = cuentasParaPagar(cuentas);
  return propias.find((c) => c.id === g)?.id ?? propias.find((c) => c.tipo === 'debito' && !c.esColchon)?.id ?? propias[0]?.id ?? '';
}

interface Pago {
  monto: Centavos;
  /** Vacío = ya lo descontaste de tus saldos. */
  cuentaId: string;
  /** Mes al que corresponde ("2026-12"). */
  periodo: string;
}

/** Registra el pago de una deuda (o la mensualidad de una línea con créditos). Devuelve el aviso para la persona. */
export async function pagarDeuda(filas: DatosDiagnostico, deuda: Fila<'deudas'>, p: Pago): Promise<string> {
  if (p.cuentaId) localStorage.setItem('finanzasos-ultima-cuenta', p.cuentaId);
  const cuenta = filas.cuentas.find((c) => c.id === p.cuentaId);
  const salio = cuenta ? ` salió de ${cuenta.nombre}` : '';
  const c = { cuentaId: p.cuentaId || null, fecha: hoy(), periodo: p.periodo, cuentas: filas.cuentas, categorias: filas.categorias };
  const subs = filas.subcreditos.filter((x) => x.deudaId === deuda.id);
  if (subs.length) {
    // Línea con varios créditos: cada crédito avanza una mensualidad.
    await pagarMensualidadLinea(deuda, subs, p.monto, c);
    return `Mensualidad registrada: ${formatoMXN(p.monto)}${salio}. Cada crédito de ${deuda.acreedor} avanzó una mensualidad.`;
  }
  const r = await registrarPagoDeuda({ deuda, monto: p.monto, ...c });
  return r.liquidada ? `¡Liquidaste ${deuda.acreedor}!` : `Pago registrado: ${formatoMXN(p.monto)}${salio}. ${deuda.acreedor} queda en ${formatoMXN(r.saldo)}.`;
}

export async function deshacerDeuda(filas: DatosDiagnostico, pago: Fila<'pagosDeuda'>, deuda: Fila<'deudas'>): Promise<void> {
  if (pago.tipoLinea) await deshacerPagoLinea(pago, filas.subcreditos, hoy());
  else await deshacerPagoDeuda(pago, deuda);
}

/** Marca un gasto fijo como pagado ese mes: sale de tu cuenta como movimiento y deja de restarse de lo que puedes gastar. */
export async function pagarFijo(filas: DatosDiagnostico, gasto: Fila<'gastosFijos'>, p: Pago): Promise<string> {
  if (p.cuentaId) localStorage.setItem('finanzasos-ultima-cuenta', p.cuentaId);
  const cuenta = filas.cuentas.find((c) => c.id === p.cuentaId);
  const cat = filas.categorias.find((c) => c.nombre === CATEGORIA_DE_FIJO[gasto.categoria]);
  const mov = cuenta
    ? await api.guardar('movimientos', { fecha: hoy(), monto: -p.monto, cuentaId: cuenta.id, categoriaId: cat?.id ?? null, comercio: gasto.nombre, clase: 'gasto', tipoGasto: 'fijo', ambito: cuenta.ambito, origen: 'manual' })
    : null;
  await api.guardar('gastosFijos', { id: gasto.id, pagos: { ...(gasto.pagos ?? {}), [p.periodo]: mov?.id ?? null } });
  return `${gasto.nombre} pagado: ${formatoMXN(p.monto)}${cuenta ? ` salió de ${cuenta.nombre}` : ''}.`;
}

export async function deshacerFijo(gasto: Fila<'gastosFijos'>, periodo: string): Promise<void> {
  const { [periodo]: movimiento, ...resto } = gasto.pagos ?? {};
  if (movimiento) await api.borrar('movimientos', movimiento).catch(() => {});
  await api.guardar('gastosFijos', { id: gasto.id, pagos: resto });
}
