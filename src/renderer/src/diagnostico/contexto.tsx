// Diagnóstico en vivo: lee de la base lo que capturaste y lo pasa por el motor (src/shared/diagnostico.ts).
// Se recalcula solo cuando cambian los datos.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { diagnosticar, msiVigentes, type Diagnostico } from '@shared/diagnostico';
import { diasDeCobro, dineroLibre, fechasPagadas, motivoFaltante, type CargoProgramado, type ResultadoDisponible } from '@shared/disponible';
import { esTransferencia, saldoCuenta } from '@shared/movimientos';
import type { Cobro } from '@shared/calendario';
import type { Centavos } from '@shared/dinero';
import { cobrosDesde, diasEntre, fechasEnDias, hoy, mesDe, sumarDias } from '@shared/fechas';
import type { Fila, Tabla } from '@shared/db/esquema';
import type { FotoMes } from '@shared/nivelSano';
import { api } from '../api';
import { useDatos } from '../datos';

export interface DatosDiagnostico {
  ingresos: Fila<'ingresos'>[];
  gastosFijos: Fila<'gastosFijos'>[];
  estimaciones: Fila<'estimaciones'>[];
  deudas: Fila<'deudas'>[];
  msi: Fila<'msi'>[];
  cuentas: Fila<'cuentas'>[];
  sobres: Fila<'sobres'>[];
  fotosMensuales: Fila<'fotosMensuales'>[];
  movimientos: Fila<'movimientos'>[];
  categorias: Fila<'categorias'>[];
  subcreditos: Fila<'subcreditos'>[];
  pagosDeuda: Fila<'pagosDeuda'>[];
}

const TABLAS: (keyof DatosDiagnostico & Tabla)[] = ['ingresos', 'gastosFijos', 'estimaciones', 'deudas', 'msi', 'cuentas', 'sobres', 'fotosMensuales', 'movimientos', 'categorias', 'subcreditos', 'pagosDeuda'];

interface Valor {
  filas: DatosDiagnostico;
  dx: Diagnostico;
  /** Saldo actual de cada cuenta: el capturado más los movimientos posteriores. */
  saldos: Map<string, Centavos>;
  libre: (ResultadoDisponible & { proximoCobro: string; fechaSaldos: string | null; sinDia: string[]; cobros: ReturnType<typeof cobrosDesde> | null; vales: Centavos; motivo: ReturnType<typeof motivoFaltante> }) | null;
}

const Ctx = createContext<Valor | null>(null);

async function leer(): Promise<DatosDiagnostico> {
  const r = await Promise.all(TABLAS.map((t) => api.listar(t, t === 'estimaciones' || t === 'sobres' || t === 'categorias' ? { orden: 'orden' } : undefined)));
  return Object.fromEntries(TABLAS.map((t, i) => [t, r[i]])) as unknown as DatosDiagnostico;
}

/** Pagos con día fijo: gastos fijos, mínimos de deudas y MSI (para el dinero libre y el plan de la quincena). */
export function cargosProgramados(f: DatosDiagnostico, hoyDia: string): CargoProgramado[] {
  return [
    ...f.gastosFijos.filter((g) => g.activo && g.ambito === 'personal' && g.diaCargo).map((g) => {
        const pagos = Object.keys(g.pagos ?? {}).map((periodo) => ({ periodo, fecha: `${periodo}-01` }));
        const pagadas = pagos.length ? fechasPagadas(fechasEnDias(sumarDias(hoyDia, -40), sumarDias(hoyDia, 200), [g.diaCargo!]), pagos) : undefined;
        return { concepto: g.nombre, monto: g.monto, dias: [g.diaCargo!], pagadas, id: g.id, origen: 'fijo' as const };
      }),
    ...f.deudas
      .filter((d) => !d.liquidada && d.saldo > 0 && d.ambito === 'personal' && !(d.tipo === 'tarjeta' && d.totalero) && (d.diasPago?.length || d.diaLimitePago))
      .map((d) => {
        const dias = d.diasPago?.length ? d.diasPago : [d.diaLimitePago!];
        const pagos = (f.pagosDeuda ?? []).filter((p) => p.deudaId === d.id && p.tipoLinea !== 'liquidacion');
        const pagadas = pagos.length ? fechasPagadas(fechasEnDias(sumarDias(hoyDia, -40), sumarDias(hoyDia, 200), dias), pagos) : undefined;
        return { concepto: d.acreedor, monto: d.pagoMinimo, dias, pagadas, id: d.id, origen: 'deuda' as const };
      }),
    ...msiVigentes(f.msi, mesDe(hoyDia)).flatMap((m) => {
      const fila = f.msi.find((x) => x.descripcion === m.descripcion && x.primerMes === m.primerMes);
      const deuda = f.deudas.find((d) => d.id === fila?.deudaId);
      const dia = deuda?.diaLimitePago ?? deuda?.diasPago?.[0];
      return dia ? [{ concepto: `MSI: ${m.descripcion}`, monto: m.mensualidad, dias: [dia], origen: 'msi' as const }] : [];
    }),
  ];
}

/** Tus ingresos en efectivo con día, y qué cobros ya están en tus cuentas. */
export function cobrosProgramados(f: DatosDiagnostico, hoyDia: string, adelantado?: string | null): (Cobro & { id: string })[] {
  const diarias = f.cuentas.filter((c) => !c.archivada && c.ambito === 'personal' && !c.esColchon && !c.restringida && (c.tipo === 'debito' || c.tipo === 'efectivo'));
  // Un saldo que capturaste después del día de cobro ya trae ese depósito.
  const captura = diarias.map((c) => c.fechaSaldoInicial ?? '').sort().at(-1) ?? '';
  return ingresosConDia(f).map((i) => ({
    id: i.id,
    concepto: i.nombre,
    monto: i.monto,
    dias: i.diasPago!,
    cobradas: fechasEnDias(sumarDias(hoyDia, -62), sumarDias(hoyDia, 40), i.diasPago!).filter(
      (d) =>
        d in (i.cobros ?? {}) || d < captura || d === adelantado ||
        // Ya lo registraste a mano (o llegó con tu estado de cuenta).
        f.movimientos.some((m) => m.monto === i.monto && !esTransferencia(m) && Math.abs(diasEntre(m.fecha, d)) <= 5),
    ),
  }));
}

export const ingresosConDia = (f: DatosDiagnostico) => f.ingresos.filter((i) => i.activo && !i.restringido && i.ambito === 'personal' && i.diasPago?.length);

export function calcular(f: DatosDiagnostico, perfil: Fila<'perfil'>, v: ReturnType<typeof useDatos>['v']): Valor {
  const mes = mesDe(hoy());
  const saldos = new Map(f.cuentas.map((c) => [c.id, saldoCuenta(c, f.movimientos)]));
  const saldo = (id: string) => saldos.get(id) ?? 0;
  const dx = diagnosticar({
    mes,
    completo: perfil.diagnosticoCompleto,
    mesesFondoObjetivo: perfil.mesesFondoObjetivo,
    v,
    ingresos: f.ingresos.map((i) => ({ nombre: i.nombre, monto: i.monto, frecuencia: i.frecuencia, ambito: i.ambito, restringido: i.restringido, usoPermitido: i.usoPermitido, activo: i.activo })),
    gastosFijos: f.gastosFijos.map((g) => ({ nombre: g.nombre, categoria: g.categoria, monto: g.monto, frecuencia: g.frecuencia, esencial: g.esencial, ambito: g.ambito, activo: g.activo })),
    estimaciones: f.estimaciones.map((x) => ({ nombre: x.nombre, tipo: x.tipo, montoMensual: x.montoMensual })),
    deudas: f.deudas
      // Las liquidadas salen del diagnóstico, salvo las tarjetas: siguen abiertas y cuentan (en cero) en el uso de tarjetas.
      .filter((d) => !d.liquidada || d.tipo === 'tarjeta')
      .map((d) => ({ id: d.id, acreedor: d.acreedor, tipo: d.tipo, saldo: d.liquidada ? 0 : d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: d.pagoMinimo, periodicidad: d.periodicidad, limiteCredito: d.limiteCredito, cargosAnuales: d.cargosAnuales, interesesFijos: d.interesesFijos, totalero: d.totalero, atrasosRecientes: d.atrasosRecientes, saldoCreciente: d.saldoCreciente, soloMinimo: d.soloMinimo, pagadaConCredito: d.pagadaConCredito, ambito: d.ambito })),
    msi: f.msi.map((m) => ({ descripcion: m.descripcion, mensualidad: m.mensualidad, totalMensualidades: m.totalMensualidades, primerMes: m.primerMes })),
    cuentas: f.cuentas.filter((c) => !c.archivada).map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldo: saldo(c.id), esColchon: c.esColchon, restringida: c.restringida, ambito: c.ambito })),
    fotosPrevias: f.fotosMensuales.map((x) => x.foto as unknown as FotoMes).filter((x) => x && typeof x.mes === 'string'),
  });

  // Dinero libre hasta el próximo cobro (necesita días de pago de algún ingreso en efectivo).
  let libre: Valor['libre'] = null;
  const hoyDia = hoy();
  const cobros = f.ingresos.filter((i) => i.activo && !i.restringido && i.ambito === 'personal');
  const dias = diasDeCobro(cobros);
  const semanal = cobros.some((i) => i.frecuencia === 'semanal');
  if (perfil.diagnosticoCompleto && (dias.length || semanal)) {
    const cobros = dias.length ? cobrosDesde(hoyDia, dias, perfil.cobroAdelantado) : null;
    const cobro = cobros ? cobros.hasta : sumarDias(hoyDia, 7);
    const cargos = cargosProgramados(f, hoyDia);
    const diasHasta = Math.max(1, Math.round((Date.parse(cobro) - Date.parse(hoyDia)) / 86_400_000));
    const necesariosDia = Math.round(f.estimaciones.filter((x) => x.tipo === 'necesario').reduce((a, x) => a + x.montoMensual, 0) / 30);
    const vales = f.cuentas.filter((c) => c.restringida && !c.archivada).reduce((a, c) => a + Math.max(0, saldo(c.id)), 0);
    const valesEsenciales = f.ingresos.some((i) => i.restringido && i.usoPermitido === 'esenciales') ? vales : 0;
    const cuentas = f.cuentas.filter((c) => !c.archivada).map((c) => ({ nombre: c.nombre, saldo: saldo(c.id), tipo: c.tipo, esColchon: c.esColchon, restringida: c.restringida, ambito: c.ambito }));
    const r = dineroLibre({
      hoy: hoyDia,
      proximoCobro: cobro,
      cuentas,
      cargos,
      sobres: f.sobres.map((s) => ({ nombre: s.nombre, monto: s.monto, intocable: s.intocable })),
      reservaEsenciales: necesariosDia * diasHasta,
      valesParaEsenciales: valesEsenciales,
    });
    const fechas = [...f.cuentas.map((c) => c.fechaSaldoInicial), ...f.movimientos.map((m) => m.fecha)].filter((x): x is string => !!x && x <= hoyDia).sort();
    // Pagos sin día: no se pueden descontar; se avisa para que no parezca que sobra más de lo real.
    const sinDia = [
      ...f.gastosFijos.filter((g) => g.activo && g.ambito === 'personal' && !g.diaCargo).map((g) => g.nombre),
      ...f.deudas.filter((d) => !d.liquidada && d.saldo > 0 && d.pagoMinimo > 0 && d.ambito === 'personal' && !(d.tipo === 'tarjeta' && d.totalero) && !d.diasPago?.length && !d.diaLimitePago).map((d) => d.acreedor),
    ];
    libre = { ...r, proximoCobro: cobro, fechaSaldos: fechas.at(-1) ?? null, sinDia, cobros, vales, motivo: motivoFaltante(r, cuentas) };
  }
  return { filas: f, dx, libre, saldos };
}

export function DiagnosticoProvider({ children }: { children: ReactNode }) {
  const { perfil, v } = useDatos();
  const [filas, setFilas] = useState<DatosDiagnostico | null>(null);
  useEffect(() => {
    const recargar = () => leer().then(setFilas);
    recargar();
    return api.escuchar((t) => {
      if (t === '*' || (TABLAS as string[]).includes(t)) recargar();
    });
  }, []);
  if (!filas) return null;
  return <Ctx.Provider value={calcular(filas, perfil, v)}>{children}</Ctx.Provider>;
}

export function useDiagnostico(): Valor {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDiagnostico fuera de DiagnosticoProvider');
  return c;
}

/** Etapa actual y lo que falta, calculada con tu diagnóstico. */
export function useEtapa() {
  return useDiagnostico().dx.etapa;
}
