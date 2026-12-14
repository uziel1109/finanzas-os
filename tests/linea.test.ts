// Línea de crédito con varios créditos: calendario, orden de liquidación y estrategia cuidando la liquidez.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { LocalDB } from '@shared/db/localdb';
import { antesDesdeHistorial, calendarioLinea, costoLiquidar, estrategiaLinea, leerCreditosCsv, ordenLiquidacion, restantesDe, tasaAprendida, tasaImplicita, type Subcredito } from '@shared/linea';

const sub = (id: string, mensualidad: number, restantes: number, extra: Partial<Subcredito> = {}): Subcredito => ({ id, nombre: id, mensualidad: pesos(mensualidad), restantes, faltaPagar: pesos(mensualidad) * restantes, ...extra });

describe('línea de crédito', () => {
  const subs = [sub('a', 100, 1), sub('b', 50, 2), sub('c', 300, 6), sub('d', 30, 10)];

  it('calendario: el pago baja cada vez que termina un crédito', () => {
    expect(restantesDe(11, 12)).toBe(2);
    expect(calendarioLinea(subs)).toEqual([pesos(480), pesos(380), ...Array(4).fill(pesos(330)), ...Array(4).fill(pesos(30))]);
  });

  it('liquidar cuesta lo que falta después de la mensualidad de este mes; con tasa, se descuenta interés', () => {
    expect(costoLiquidar(subs[0], null)).toBe(0);
    expect(costoLiquidar(subs[2], null)).toBe(pesos(1500));
    expect(costoLiquidar(subs[2], 0.05)).toBeLessThan(pesos(1500));
    expect(costoLiquidar({ ...subs[2], paraLiquidar: pesos(1600) }, null)).toBe(pesos(1300));
  });

  it('orden: primero los que más pago liberan por peso (los que tienen menos mensualidades por delante)', () => {
    expect(ordenLiquidacion(subs, null).map((s) => s.id)).toEqual(['b', 'c', 'd']);
  });

  it('primero el colchón; después liquida créditos completos y lo liberado se reutiliza', () => {
    const r = estrategiaLinea({ subs, mesInicio: '2027-01', disponibleHoy: 0, extraMensual: pesos(200), colchonFalta: pesos(300), mantenerPago: true, tasaAnual: null });
    expect(r.meses[0]).toMatchObject({ mes: '2027-01', mensualidades: pesos(480), aColchon: pesos(200), liquidar: [] });
    // Mes 2: termina "a" y "b" pide su última; 100 al colchón, 100 + 100 liberados se apartan.
    expect(r.meses[1].aColchon).toBe(pesos(100));
    expect(r.finNatural).toBe('2027-10');
    expect(r.fin! < r.finNatural!).toBe(true);
    expect(r.total).toBe(r.totalNatural);
    expect(r.ahorro).toBe(0);
    expect(r.pago.length).toBeLessThan(r.pagoNatural.length);
  });

  it('con tasa estimada, liquidar antes ahorra intereses', () => {
    const r = estrategiaLinea({ subs, mesInicio: '2027-01', disponibleHoy: pesos(2000), extraMensual: pesos(200), colchonFalta: 0, mantenerPago: true, tasaAnual: 0.8 });
    expect(r.meses[0].liquidar.length).toBeGreaterThan(0);
    expect(r.ahorro).toBeGreaterThan(0);
    expect(r.total).toBeLessThan(r.totalNatural);
  });

  it('lee el CSV con encabezado; calcula lo que falta si no viene', () => {
    const { creditos, errores } = leerCreditosCsv('nombre,solicitado,mensualidad,siguiente,total,falta_pagar\nCompra,2026-07-27,94.02,5,12,\n"Préstamo, app",27/10/2026,"$1,000.00",2,12,11000\nMal,2026-01-01,0,1,12,\n');
    expect(errores).toEqual(['Renglón 4: revisa mensualidad, siguiente y total.']);
    expect(creditos).toEqual([
      { nombre: 'Compra', solicitado: '2026-07-27', mensualidad: 9402, siguiente: 5, total: 12, faltaPagar: 75216, paraLiquidar: null },
      { nombre: 'Préstamo, app', solicitado: '2026-10-27', mensualidad: 100000, siguiente: 2, total: 12, faltaPagar: 1100000, paraLiquidar: null },
    ]);
  });
});

describe('la app aprende la tasa de descuento de tus liquidaciones', () => {
  it('sin descuento la tasa es 0; con descuento recupera la tasa con la que se calculó', () => {
    expect(tasaImplicita(pesos(100), 6, pesos(600))).toBe(0);
    const i = Math.pow(1.6, 1 / 12) - 1;
    const pagado = pesos(100) + Math.round(pesos(100) * ((1 - Math.pow(1 + i, -5)) / i));
    expect(tasaImplicita(pesos(100), 6, pagado)!).toBeCloseTo(0.6, 2);
    expect(tasaImplicita(pesos(100), 1, pesos(100))).toBe(0);
    expect(tasaImplicita(pesos(100), 6, pesos(50))).toBeNull();
  });

  it('usa la mediana de lo observado', () => {
    const obs = [0.4, 0.6, 2.5].map((t) => {
      const i = Math.pow(1 + t, 1 / 12) - 1;
      return { mensualidad: pesos(200), restantes: 9, pagado: pesos(200) + Math.round(pesos(200) * ((1 - Math.pow(1 + i, -8)) / i)) };
    });
    expect(tasaAprendida(obs)!).toBeCloseTo(0.6, 2);
    expect(tasaAprendida([])).toBeNull();
  });
});

describe('créditos capturados en la deuda equivocada', () => {
  it('lee del historial cómo estaba la deuda antes de que la línea le cambiara saldo y pago', async () => {
    const require = createRequire(import.meta.url);
    const SQL = await initSqlJs({ wasmBinary: fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm')) as unknown as ArrayBuffer });
    const db = new LocalDB(SQL, null, () => {});
    const d = db.guardar('deudas', { acreedor: 'Préstamo · nómina', tipo: 'nomina', saldo: pesos(12345.6), fechaSaldo: '2026-11-01', tasaAnual: 0.3, pagoMinimo: pesos(1234.5), periodicidad: 'quincenal' });
    db.guardar('deudas', { id: d.id, notas: 'antes de la línea' });
    const subs = db.guardarVarios('subcreditos', [
      { deudaId: d.id, nombre: 'Uno', mensualidad: pesos(100), siguiente: 2, total: 5, faltaPagar: pesos(400) },
      { deudaId: d.id, nombre: 'Dos', mensualidad: pesos(50), siguiente: 1, total: 2, faltaPagar: pesos(100) },
    ]);
    db.guardar('deudas', { id: d.id, saldo: pesos(500), pagoMinimo: pesos(150), periodicidad: 'mensual', interesesFijos: true, fechaSaldo: '2026-12-14' });
    db.guardar('deudas', { id: d.id, saldo: pesos(350), pagoMinimo: pesos(150) });
    const desde = subs.reduce((a, s) => (s.creado < a ? s.creado : a), '9999');
    expect(antesDesdeHistorial(db.listar('historial'), d.id, desde)).toEqual({ saldo: pesos(12345.6), pagoMinimo: pesos(1234.5), periodicidad: 'quincenal', interesesFijos: false, fechaSaldo: '2026-11-01' });
    expect(antesDesdeHistorial(db.listar('historial'), 'otra', desde)).toBeNull();
  });
});
