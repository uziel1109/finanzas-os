// Pagos a deudas: registrar ("ya lo pagué"), deshacer y liquidar. Un pago sale de una de tus cuentas (movimiento),
// queda anotado en la deuda (pagosDeuda) y baja su saldo; al deshacerlo, todo vuelve como estaba.
import { mesDe } from '@shared/fechas';
import type { Centavos } from '@shared/dinero';
import type { Fila } from '@shared/db/esquema';
import { api } from '../api';

export interface PagoNuevo {
  deuda: Fila<'deudas'>;
  /** null = no se registra salida de dinero (p. ej. ya lo descontaste al capturar tus saldos). */
  cuentaId: string | null;
  monto: Centavos;
  fecha: string;
  /** Mes del plan al que corresponde (por defecto, el de la fecha). */
  periodo?: string;
  categorias: Fila<'categorias'>[];
  cuentas: Fila<'cuentas'>[];
  /** Este pago la liquida por completo. */
  liquida?: boolean;
}

export async function registrarPagoDeuda(p: PagoNuevo) {
  const cuenta = p.cuentaId ? p.cuentas.find((c) => c.id === p.cuentaId) : null;
  const cat = p.categorias.find((c) => c.nombre === 'Pago de deudas');
  const mov = cuenta
    ? await api.guardar('movimientos', { fecha: p.fecha, monto: -p.monto, cuentaId: cuenta.id, categoriaId: cat?.id ?? null, comercio: `Pago a ${p.deuda.acreedor}`, clase: 'pagoDeuda', deudaId: p.deuda.id, ambito: cuenta.ambito, origen: 'manual' })
    : null;
  const saldo = p.liquida ? 0 : Math.max(0, p.deuda.saldo - p.monto);
  // Lo que de verdad bajó el saldo (para poder deshacerlo exacto).
  const bajo = p.deuda.saldo - saldo;
  await api.guardar('pagosDeuda', { deudaId: p.deuda.id, fecha: p.fecha, monto: bajo > 0 ? bajo : p.monto, aTiempo: true, movimientoId: mov?.id ?? null, periodo: p.periodo ?? mesDe(p.fecha), liquido: saldo === 0 });
  await api.guardar('deudas', { id: p.deuda.id, saldo, fechaSaldo: p.fecha, liquidada: saldo === 0 ? p.fecha : null });
  return { saldo, liquidada: saldo === 0 };
}

/** Quita un pago: borra su movimiento (el dinero regresa a la cuenta) y regresa el saldo de la deuda. */
export async function deshacerPagoDeuda(pago: Fila<'pagosDeuda'>, deuda: Fila<'deudas'>) {
  await api.borrar('pagosDeuda', pago.id);
  if (pago.movimientoId) await api.borrar('movimientos', pago.movimientoId).catch(() => {});
  await api.guardar('deudas', { id: deuda.id, saldo: deuda.saldo + pago.monto, liquidada: null });
}
