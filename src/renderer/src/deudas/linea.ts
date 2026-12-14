// Acciones de una línea con varios créditos: importar, pagar la mensualidad (cada crédito avanza una), liquidar uno
// y deshacer. El saldo y el pago de la deuda siempre son la suma de sus créditos vivos.
import { sumar, type Centavos } from '@shared/dinero';
import { mesDe } from '@shared/fechas';
import { restantesDe, type FilaCredito } from '@shared/linea';
import type { Fila } from '@shared/db/esquema';
import { api } from '../api';

const vivos = (subs: Fila<'subcreditos'>[]) => subs.filter((s) => !s.liquidado && restantesDe(s.siguiente, s.total) > 0);

/** Deja la deuda igual a la suma de sus créditos: saldo, pago al mes, intereses incluidos. */
export async function sincronizarLinea(deudaId: string, fecha: string) {
  const subs = await api.listar('subcreditos', { donde: { deudaId } });
  const v = vivos(subs);
  const saldo = sumar(v.map((s) => s.faltaPagar));
  await api.guardar('deudas', { id: deudaId, saldo, pagoMinimo: sumar(v.map((s) => s.mensualidad)), periodicidad: 'mensual', interesesFijos: true, fechaSaldo: fecha, liquidada: saldo === 0 && subs.length ? fecha : null });
}

export async function importarCreditos(deuda: Fila<'deudas'>, creditos: FilaCredito[], anteriores: Fila<'subcreditos'>[], fecha: string) {
  for (const s of anteriores) await api.borrar('subcreditos', s.id);
  await api.guardarVarios(
    'subcreditos',
    creditos.map((c) => ({ deudaId: deuda.id, nombre: c.nombre, solicitado: c.solicitado, mensualidad: c.mensualidad, siguiente: c.siguiente, total: c.total, faltaPagar: c.faltaPagar, paraLiquidar: c.paraLiquidar })),
  );
  await sincronizarLinea(deuda.id, fecha);
}

interface Contexto {
  cuentaId: string | null;
  fecha: string;
  periodo?: string;
  cuentas: Fila<'cuentas'>[];
  categorias: Fila<'categorias'>[];
}

async function salida(deuda: Fila<'deudas'>, monto: Centavos, c: Contexto, concepto: string) {
  const cuenta = c.cuentaId ? c.cuentas.find((x) => x.id === c.cuentaId) : null;
  if (!cuenta) return null;
  const cat = c.categorias.find((x) => x.nombre === 'Pago de deudas');
  return api.guardar('movimientos', { fecha: c.fecha, monto: -monto, cuentaId: cuenta.id, categoriaId: cat?.id ?? null, comercio: concepto, clase: 'pagoDeuda', deudaId: deuda.id, ambito: cuenta.ambito, origen: 'manual' });
}

/** Pagaste la mensualidad de la línea: cada crédito vivo avanza una mensualidad (los de la última terminan). */
export async function pagarMensualidadLinea(deuda: Fila<'deudas'>, subs: Fila<'subcreditos'>[], monto: Centavos, c: Contexto) {
  const v = vivos(subs);
  const mov = await salida(deuda, monto, c, `Mensualidad de ${deuda.acreedor}`);
  await api.guardarVarios(
    'subcreditos',
    v.map((s) => {
      const quedan = restantesDe(s.siguiente, s.total) - 1;
      return { id: s.id, siguiente: s.siguiente + 1, faltaPagar: Math.max(0, s.faltaPagar - s.mensualidad), liquidado: quedan <= 0 ? c.fecha : null };
    }),
  );
  await api.guardar('pagosDeuda', { deudaId: deuda.id, fecha: c.fecha, monto, aTiempo: true, movimientoId: mov?.id ?? null, periodo: c.periodo ?? mesDe(c.fecha), tipoLinea: 'mensualidad', subcreditos: v.map((s) => s.id) });
  await sincronizarLinea(deuda.id, c.fecha);
}

/** Liquidaste un crédito de la línea (con el monto que te cobró tu app). */
export async function liquidarSubcredito(deuda: Fila<'deudas'>, sub: Fila<'subcreditos'>, monto: Centavos, c: Contexto) {
  const mov = await salida(deuda, monto, c, `Liquidación: ${sub.nombre}`);
  await api.guardar('subcreditos', { id: sub.id, liquidado: c.fecha });
  await api.guardar('pagosDeuda', { deudaId: deuda.id, fecha: c.fecha, monto, aTiempo: true, movimientoId: mov?.id ?? null, periodo: c.periodo ?? mesDe(c.fecha), tipoLinea: 'liquidacion', subcreditos: [sub.id] });
  await sincronizarLinea(deuda.id, c.fecha);
}

/** Deshace una mensualidad o una liquidación: los créditos vuelven como estaban y el dinero regresa a la cuenta. */
export async function deshacerPagoLinea(pago: Fila<'pagosDeuda'>, subs: Fila<'subcreditos'>[], fecha: string) {
  const ids = new Set(pago.subcreditos ?? []);
  const tocados = subs.filter((s) => ids.has(s.id));
  if (pago.tipoLinea === 'mensualidad') {
    await api.guardarVarios('subcreditos', tocados.map((s) => ({ id: s.id, siguiente: Math.max(1, s.siguiente - 1), faltaPagar: s.faltaPagar + s.mensualidad, liquidado: null })));
  } else {
    await api.guardarVarios('subcreditos', tocados.map((s) => ({ id: s.id, liquidado: null })));
  }
  await api.borrar('pagosDeuda', pago.id);
  if (pago.movimientoId) await api.borrar('movimientos', pago.movimientoId).catch(() => {});
  await sincronizarLinea(pago.deudaId, fecha);
}
