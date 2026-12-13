// Revisiones: semanal (5 minutos para tener todo al día) y mensual ("cerrar mes" con su informe).
import { sumar, type Centavos } from './dinero';
import { diasEntre, ultimoDia, type Dia, type Mes } from './fechas';
import { resumenPeriodo, type CategoriaM, type MovimientoM, type TipoCategoria } from './movimientos';
import { estadoLinea } from './presupuesto';

export interface InformeMes {
  mes: Mes;
  ingresos: Centavos;
  gastos: Centavos;
  ahorro: Centavos;
  tasaAhorro: number | null;
  porTipo: Record<TipoCategoria | 'SIN', Centavos>;
  top: { nombre: string; monto: Centavos }[];
  excedidas: { nombre: string; asignado: Centavos; gastado: Centavos }[];
  sinCategoria: number;
  movimientos: number;
  deudaTotal: Centavos | null;
  patrimonioNeto: Centavos | null;
  activos: Centavos | null;
  pasivos: Centavos | null;
  cambios: { gastos: Centavos | null; deuda: Centavos | null; patrimonio: Centavos | null };
  logros: string[];
  atencion: string[];
}

export interface EntradaInforme {
  mes: Mes;
  movs: readonly MovimientoM[];
  categorias: readonly CategoriaM[];
  presupuesto: readonly { categoriaId: string | null; concepto: string | null; monto: Centavos }[];
  aviso: number;
  deudaTotal?: Centavos | null;
  patrimonio?: { neto: Centavos; activos: Centavos; pasivos: Centavos } | null;
  anterior?: InformeMes | null;
}

const mxn = (c: Centavos) => `$${Math.round(Math.abs(c) / 100).toLocaleString('es-MX')}`;

export function informeMensual(e: EntradaInforme): InformeMes {
  const desde = `${e.mes}-01`;
  const hasta = `${e.mes}-${String(ultimoDia(e.mes)).padStart(2, '0')}`;
  const r = resumenPeriodo(e.movs, e.categorias, desde, hasta);
  const nombre = new Map(e.categorias.map((c) => [c.id, c.nombre]));
  const top = [...r.porCategoria.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, monto]) => ({ nombre: nombre.get(id) ?? 'Sin categoría', monto }));
  const excedidas = e.presupuesto
    .filter((l) => l.categoriaId)
    .map((l) => ({ nombre: nombre.get(l.categoriaId!) ?? l.concepto ?? '—', asignado: l.monto, gastado: r.porCategoria.get(l.categoriaId!) ?? 0 }))
    .filter((l) => estadoLinea(l.gastado, l.asignado, e.aviso) === 'excedido');
  const ahorro = r.ingresos - r.gastos;
  const tasaAhorro = r.ingresos > 0 ? ahorro / r.ingresos : null;
  const a = e.anterior ?? null;
  const cambios = {
    gastos: a ? r.gastos - a.gastos : null,
    deuda: a && a.deudaTotal !== null && e.deudaTotal !== undefined && e.deudaTotal !== null ? e.deudaTotal - a.deudaTotal : null,
    patrimonio: a && a.patrimonioNeto !== null && e.patrimonio ? e.patrimonio.neto - a.patrimonioNeto : null,
  };
  const logros: string[] = [];
  const atencion: string[] = [];
  if (ahorro > 0) logros.push(`Te sobraron ${mxn(ahorro)} (${Math.round((tasaAhorro ?? 0) * 100)} % de lo que entró).`);
  else if (r.movimientos > 0) atencion.push(`Gastaste ${mxn(-ahorro)} más de lo que entró.`);
  if (cambios.deuda !== null && cambios.deuda < 0) logros.push(`Tu deuda bajó ${mxn(cambios.deuda)}.`);
  if (cambios.deuda !== null && cambios.deuda > 0) atencion.push(`Tu deuda subió ${mxn(cambios.deuda)}.`);
  if (cambios.patrimonio !== null && cambios.patrimonio > 0) logros.push(`Tu patrimonio creció ${mxn(cambios.patrimonio)}.`);
  if (cambios.gastos !== null && cambios.gastos < 0) logros.push(`Gastaste ${mxn(cambios.gastos)} menos que el mes anterior.`);
  if (excedidas.length) atencion.push(`Te pasaste en ${excedidas.map((x) => x.nombre).join(', ')}.`);
  if (r.sinCategoria) atencion.push(`${r.sinCategoria} movimientos sin categoría.`);
  return {
    mes: e.mes,
    ingresos: r.ingresos,
    gastos: r.gastos,
    ahorro,
    tasaAhorro,
    porTipo: r.porTipo,
    top,
    excedidas,
    sinCategoria: r.sinCategoria,
    movimientos: r.movimientos,
    deudaTotal: e.deudaTotal ?? null,
    patrimonioNeto: e.patrimonio?.neto ?? null,
    activos: e.patrimonio?.activos ?? null,
    pasivos: e.patrimonio?.pasivos ?? null,
    cambios,
    logros,
    atencion,
  };
}

export interface PasoRevision {
  id: string;
  texto: string;
  detalle: string;
  hecho: boolean;
}

export interface EntradaSemanal {
  hoy: Dia;
  ultimaRevision: Dia | null;
  /** Último movimiento registrado. */
  ultimoMovimiento: Dia | null;
  sinCategoria: number;
  lineasEnAviso: number;
  partidasPendientes: number;
  fechaSaldos: Dia | null;
}

/** Revisión semanal: lo mínimo para que los números sigan reflejando tu realidad. */
export function revisionSemanal(e: EntradaSemanal): { pasos: PasoRevision[]; toca: boolean } {
  const pasos: PasoRevision[] = [
    { id: 'registrar', texto: 'Registra lo que gastaste esta semana', detalle: e.ultimoMovimiento ? `Último movimiento: ${e.ultimoMovimiento}.` : 'Aún no registras movimientos.', hecho: !!e.ultimoMovimiento && diasEntre(e.ultimoMovimiento, e.hoy) <= 3 },
    { id: 'categorizar', texto: 'Ponle categoría a todo', detalle: e.sinCategoria ? `${e.sinCategoria} movimientos sin categoría.` : 'Todo tiene categoría.', hecho: e.sinCategoria === 0 },
    { id: 'presupuesto', texto: 'Revisa tu presupuesto', detalle: e.lineasEnAviso ? `${e.lineasEnAviso} categorías cerca o por encima del límite.` : 'Vas dentro de lo planeado.', hecho: e.lineasEnAviso === 0 },
    { id: 'quincena', texto: 'Marca lo que ya pagaste en tu plan de la quincena', detalle: e.partidasPendientes ? `${e.partidasPendientes} pendientes.` : 'Al día.', hecho: e.partidasPendientes === 0 },
    { id: 'saldos', texto: 'Confirma que tus saldos coinciden con el banco', detalle: e.fechaSaldos ? `Saldos capturados el ${e.fechaSaldos}.` : 'Sin saldos capturados.', hecho: !!e.fechaSaldos && diasEntre(e.fechaSaldos, e.hoy) <= 31 },
  ];
  return { pasos, toca: !e.ultimaRevision || diasEntre(e.ultimaRevision, e.hoy) >= 7 };
}

/** Suma lo gastado en un periodo por categoría (para el semáforo del presupuesto). */
export function gastadoPorCategoria(movs: readonly MovimientoM[], categorias: readonly CategoriaM[], mes: Mes): Map<string, Centavos> {
  return resumenPeriodo(movs, categorias, `${mes}-01`, `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`).porCategoria;
}

export const totalPresupuesto = (lineas: readonly { monto: Centavos }[]) => sumar(lineas.map((l) => l.monto));
