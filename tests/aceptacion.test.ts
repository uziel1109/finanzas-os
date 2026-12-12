// Pruebas de aceptación del prompt FINANZAS OS v2 (casos 1 a 6). Los números deben coincidir exactamente.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { calcularIndicadores, resumirGastosFijos, type GastoFijo } from '@shared/indicadores';
import { valores } from '@shared/parametros';
import { compararEstrategias, simularDeuda, type DeudaPlan } from '@shared/planDeudas';
import { rendimientoReal, valorFuturo } from '@shared/inversion';
import { determinarEtapa, type EntradaEtapa } from '@shared/etapas';
import { evaluarNivelSano, type FotoMes } from '@shared/nivelSano';

const v = valores();
const IVA = v.iva_intereses;

describe('1. Indicadores', () => {
  it('vivienda 35 % alerta, telecom 6.5 % alerta, fijos 65.5 % crítico, deuda 12.5 % sano', () => {
    const fijos: GastoFijo[] = [
      { nombre: 'Renta', categoria: 'vivienda', mensual: pesos(7000) },
      { nombre: 'Celular', categoria: 'telecom', mensual: pesos(450) },
      { nombre: 'Internet', categoria: 'telecom', mensual: pesos(550) },
      { nombre: 'Streaming', categoria: 'telecom', mensual: pesos(300) },
      { nombre: 'Luz, agua y gas', categoria: 'servicios', mensual: pesos(800) },
      { nombre: 'Transporte', categoria: 'transporte', mensual: pesos(1500) },
      { nombre: 'Pagos de deuda', categoria: 'deudaConsumo', mensual: pesos(2500) },
    ];
    const r = resumirGastosFijos(fijos);
    expect(r.telecom).toBe(pesos(1300));
    expect(r.total).toBe(pesos(13100));
    const ind = Object.fromEntries(
      calcularIndicadores(
        { ingresoNeto: pesos(20000), vivienda: r.vivienda, gastosFijosTotales: r.total, pagosDeudaConsumo: r.pagosDeudaConsumo, pagosDeudaTotal: r.pagosDeudaTotal, telecom: r.telecom },
        v,
      ).map((i) => [i.id, i]),
    );
    expect(ind.vivienda.valor).toBeCloseTo(0.35, 10);
    expect(ind.vivienda.estado).toBe('alerta');
    expect(ind.telecom.valor).toBeCloseTo(0.065, 10);
    expect(ind.telecom.estado).toBe('alerta');
    expect(ind.gastosFijos.valor).toBeCloseTo(0.655, 10);
    expect(ind.gastosFijos.estado).toBe('critico');
    expect(ind.deudaConsumo.valor).toBeCloseTo(0.125, 10);
    expect(ind.deudaConsumo.estado).toBe('sano');
  });
});

describe('2. Deuda de $30,000 al 80 % pagando $3,000 al mes', () => {
  const deuda = { id: 'd', nombre: 'Deuda', saldo: pesos(30000), tasaAnual: 0.8 };
  it('sin IVA: 18 meses y $21,069.91 de intereses', () => {
    const r = simularDeuda({ ...deuda, cobraIva: false }, pesos(3000), { ivaIntereses: IVA });
    expect(r.meses).toBe(18);
    expect(r.costoFinanciero).toBe(pesos(21069.91));
    expect(r.iva).toBe(0);
  });
  it('con IVA sobre intereses: 20 meses y $29,785.96 de intereses + IVA', () => {
    const r = simularDeuda({ ...deuda, cobraIva: true }, pesos(3000), { ivaIntereses: IVA });
    expect(r.meses).toBe(20);
    expect(r.costoFinanciero).toBe(pesos(29785.96));
    expect(r.intereses + r.iva - r.costoFinanciero).toBeLessThanOrEqual(1); // cada parte se redondea por separado
  });
});

describe('3. Avalancha contra bola de nieve ($4,000 al mes, sin IVA)', () => {
  const deudas: DeudaPlan[] = [
    { id: 'A', nombre: 'Tarjeta A', saldo: pesos(18000), tasaAnual: 0.72, cobraIva: false, pagoMinimo: pesos(900) },
    { id: 'APP', nombre: 'Préstamo de app', saldo: pesos(6000), tasaAnual: 0.95, cobraIva: false, pagoMinimo: pesos(600) },
    { id: 'B', nombre: 'Tarjeta B', saldo: pesos(4000), tasaAnual: 0.45, cobraIva: false, pagoMinimo: pesos(200) },
  ];
  const { avalancha, bolaDeNieve, ahorroAvalancha } = compararEstrategias(deudas, pesos(4000), { ivaIntereses: IVA });
  const mesDe = (r: typeof avalancha, id: string) => r.porDeuda.find((d) => d.id === id)!.mesLiquidacion;

  it('avalancha: 10 meses, $8,694.20; app en el mes 3, Tarjeta A en el 9, Tarjeta B en el 10', () => {
    expect(avalancha.meses).toBe(10);
    expect(avalancha.costoFinanciero).toBe(pesos(8694.2));
    expect(mesDe(avalancha, 'APP')).toBe(3);
    expect(mesDe(avalancha, 'A')).toBe(9);
    expect(mesDe(avalancha, 'B')).toBe(10);
    expect(avalancha.ordenLiquidacion).toEqual(['APP', 'A', 'B']);
  });
  it('bola de nieve: 10 meses, $9,786.82; Tarjeta B en el mes 2, app en el 4, Tarjeta A en el 10', () => {
    expect(bolaDeNieve.meses).toBe(10);
    expect(bolaDeNieve.costoFinanciero).toBe(pesos(9786.82));
    expect(mesDe(bolaDeNieve, 'B')).toBe(2);
    expect(mesDe(bolaDeNieve, 'APP')).toBe(4);
    expect(mesDe(bolaDeNieve, 'A')).toBe(10);
  });
  it('la diferencia es de $1,092.62 a favor de avalancha', () => {
    expect(ahorroAvalancha).toBe(pesos(1092.62));
  });
});

describe('4. Interés compuesto', () => {
  it('$2,000 al final de cada mes, 10 % anual capitalizable mensual, 10 años = $409,689.96', () => {
    expect(valorFuturo(pesos(2000), 0.1, 120)).toBe(pesos(409689.96));
  });
});

describe('5. Rendimiento real (Fisher)', () => {
  it('10 % nominal con 4 % de inflación = 5.77 %, no 6 %', () => {
    const r = rendimientoReal(0.1, 0.04);
    expect(Math.round(r * 10_000) / 100).toBe(5.77);
    expect(r).not.toBeCloseTo(0.06, 3);
  });
});

describe('6. Bloqueo del módulo de inversión', () => {
  const tarjeta = { id: 't', nombre: 'Tarjeta oro', tipo: 'tarjeta' as const, saldo: pesos(15000), costoRealAnual: 0.6 * 1.16 };
  const base: EntradaEtapa = {
    diagnosticoCompleto: true,
    superavitMensual: pesos(5000),
    generaDeudaNueva: false,
    fondoLiquido: pesos(40000),
    gastosEsenciales: pesos(12000),
    mesesFondoObjetivo: 3,
    mesesSeguidosNivelSano: 2,
    deudasActuales: [],
  };

  it('bloqueado mientras exista una deuda revolvente con costo mayor a 15 %', () => {
    const r = determinarEtapa({ ...base, deudasActuales: [tarjeta] }, v);
    expect(r.inversionDesbloqueada).toBe(false);
    expect(r.etapa).toBe(2);
    expect(r.motivoBloqueo).toContain('Tarjeta oro');
  });

  it('una tarjeta que se paga completa cada mes no bloquea', () => {
    const r = determinarEtapa({ ...base, deudasActuales: [{ ...tarjeta, totalero: true }] }, v);
    expect(r.inversionDesbloqueada).toBe(true);
  });

  it('se desbloquea con nivel sano 2 meses seguidos y el fondo de emergencia completo', () => {
    // Fotos mensuales: deuda tóxica en septiembre; liquidada en octubre y noviembre.
    const foto = (mes: string, deudas: FotoMes['deudas']): FotoMes => ({
      mes,
      ingresoNeto: pesos(30000),
      pagosDeudaConsumo: pesos(2000),
      saldoTarjetas: pesos(3000),
      limiteTarjetas: pesos(40000),
      fondoLiquido: pesos(40000),
      gastosEsenciales: pesos(12000),
      atrasos: 0,
      deudas,
    });
    const fotos = [foto('2026-09', [tarjeta]), foto('2026-10', []), foto('2026-11', [])];
    const ns = evaluarNivelSano(fotos, v);
    expect(ns.mesesSeguidos).toBe(2);
    expect(ns.alcanzado).toBe(true);

    const soloUnMes = determinarEtapa({ ...base, mesesSeguidosNivelSano: evaluarNivelSano(fotos.slice(0, 2), v).mesesSeguidos }, v);
    expect(soloUnMes.inversionDesbloqueada).toBe(false);

    const sinFondo = determinarEtapa({ ...base, mesesSeguidosNivelSano: ns.mesesSeguidos, fondoLiquido: pesos(30000) }, v);
    expect(sinFondo.etapa).toBe(3);
    expect(sinFondo.inversionDesbloqueada).toBe(false);

    const listo = determinarEtapa({ ...base, mesesSeguidosNivelSano: ns.mesesSeguidos }, v);
    expect(listo.etapa).toBe(4);
    expect(listo.inversionDesbloqueada).toBe(true);
    expect(listo.motivoBloqueo).toBeNull();
  });
});
