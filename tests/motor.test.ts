// Pruebas unitarias del motor financiero (src/shared).
import { describe, expect, it } from 'vitest';
import { compararFraccion, dividirRedondeando, formatoMXN, leerMonto, pesos, sumar } from '@shared/dinero';
import { clasificarCosto, clasificarDeuda, costoRealAnual, detectarEspiral, type Deuda } from '@shared/deudas';
import { diasEntre, mesesEntre, nombreMes, sumarMeses } from '@shared/fechas';
import { calcularIndicadores } from '@shared/indicadores';
import { rendimientoRealNeto, valorFuturo, xirr } from '@shared/inversion';
import { evaluarNivelSano, type FotoMes } from '@shared/nivelSano';
import { parametrosIniciales, revisarParametros, valores } from '@shared/parametros';
import { compararPagos, simularPlan } from '@shared/planDeudas';
import { costoDeInvertirConDeuda, determinarEtapa } from '@shared/etapas';

const v = valores();

describe('dinero', () => {
  it('lee montos escritos por la persona sin usar float', () => {
    expect(leerMonto('$1,234.56')).toBe(123456);
    expect(leerMonto('1234.5')).toBe(123450);
    expect(leerMonto('-300')).toBe(-30000);
    expect(leerMonto('0.105')).toBe(11);
    expect(leerMonto('.5')).toBe(50);
    expect(leerMonto('12,34')).toBeNull();
    expect(leerMonto('abc')).toBeNull();
    expect(leerMonto('')).toBeNull();
  });
  it('formatea en pesos mexicanos', () => {
    expect(formatoMXN(2106991)).toBe('$21,069.91');
    expect(formatoMXN(-5)).toBe('−$0.05');
    expect(formatoMXN(123456, { sinCentavos: true })).toBe('$1,235');
  });
  it('compara fracciones contra umbrales sin errores de redondeo', () => {
    expect(compararFraccion(6000, 20000, 0.3)).toBe(0);
    expect(compararFraccion(6001, 20000, 0.3)).toBe(1);
    expect(compararFraccion(-1, 100, 0.1)).toBe(-1);
  });
  it('redondea a la mitad lejos de cero', () => {
    expect(dividirRedondeando(5n, 2n)).toBe(3n);
    expect(dividirRedondeando(-5n, 2n)).toBe(-3n);
    expect(dividirRedondeando(4n, 3n)).toBe(1n);
  });
  it('rechaza montos que no son centavos enteros', () => {
    expect(() => sumar([1.5])).toThrow();
  });
});

describe('fechas', () => {
  it('suma y resta meses', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01');
    expect(sumarMeses('2026-01', -1)).toBe('2025-12');
    expect(mesesEntre('2026-09', '2027-02')).toBe(5);
    expect(nombreMes('2027-03')).toBe('marzo de 2027');
    expect(diasEntre('2026-01-01', '2026-03-01')).toBe(59);
  });
});

describe('indicadores', () => {
  it('marca sin datos lo que no se capturó y evalúa ahorro y colchón (mayor es mejor)', () => {
    const ind = Object.fromEntries(
      calcularIndicadores(
        { ingresoNeto: pesos(20000), vivienda: 0, gastosFijosTotales: 0, pagosDeudaConsumo: 0, pagosDeudaTotal: 0, telecom: 0, ahorroMensual: pesos(-1000), fondoLiquido: pesos(30000), gastosEsenciales: pesos(10000) },
        v,
      ).map((i) => [i.id, i]),
    );
    expect(ind.usoTarjetas.estado).toBe('sinDatos');
    expect(ind.tasaAhorro.estado).toBe('critico');
    expect(ind.colchon.valor).toBe(3);
    expect(ind.colchon.estado).toBe('sano');
  });
});

describe('deudas', () => {
  const tarjeta: Deuda = { id: 't', acreedor: 'Banco', tipo: 'tarjeta', saldo: pesos(20000), tasaAnual: 0.6, cobraIva: true, pagoMinimo: pesos(1000) };
  it('costo real = tasa × (1 + IVA) + cargos / saldo', () => {
    expect(costoRealAnual(tarjeta, 0.16)).toBeCloseTo(0.696, 10);
    expect(costoRealAnual({ ...tarjeta, cargosAnuales: pesos(1000) }, 0.16)).toBeCloseTo(0.746, 10);
  });
  it('clasifica: más de 30 % tóxica, más de 15 % cara, 15 % o menos manejable', () => {
    expect(clasificarCosto(0.3001, v)).toBe('toxica');
    expect(clasificarCosto(0.3, v)).toBe('cara');
    expect(clasificarCosto(0.15, v)).toBe('manejable');
    expect(clasificarCosto(0.1501, v)).toBe('cara');
    expect(clasificarDeuda(tarjeta, v).clase).toBe('toxica');
    expect(clasificarDeuda({ ...tarjeta, totalero: true }, v).clase).toBe('manejable');
  });
  it('detecta la espiral de deuda', () => {
    const h = [
      { mes: '2026-08', saldo: pesos(20000), pagado: pesos(1000), pagoMinimo: pesos(1000) },
      { mes: '2026-09', saldo: pesos(20300), pagado: pesos(1000), pagoMinimo: pesos(1000) },
      { mes: '2026-10', saldo: pesos(20500), pagado: pesos(1000), pagoMinimo: pesos(1000) },
      { mes: '2026-11', saldo: pesos(20600), pagado: pesos(1000), pagoMinimo: pesos(1000) },
    ];
    const s = detectarEspiral({ historial: { t: h }, saldoTarjetas: pesos(26000), limiteTarjetas: pesos(50000), pagoConCredito: true }, v).map((x) => x.senal);
    expect(s).toEqual(['soloMinimo', 'saldoNoBaja', 'tarjetaPagaTarjeta', 'usoTarjetasAlto']);
  });
});

describe('plan de deudas', () => {
  const op = { ivaIntereses: 0.16 };
  it('avisa si el presupuesto no alcanza los mínimos o si la deuda nunca se liquida', () => {
    const r = simularPlan([{ id: 'x', nombre: 'X', saldo: pesos(10000), tasaAnual: 0.9, cobraIva: true, pagoMinimo: pesos(1000) }], pesos(500), 'avalancha', { ...op, maxMeses: 24 });
    expect(r.advertencias).toContain('presupuestoMenorQueMinimos');
    expect(r.advertencias).toContain('noSeLiquida');
    expect(r.meses).toBeNull();
  });
  it('si los pagos no cubren los intereses, corta la simulación con cifras válidas', () => {
    const r = simularPlan([{ id: 'x', nombre: 'X', saldo: pesos(30000), tasaAnual: 0.9, cobraIva: true, pagoMinimo: pesos(3000) }], pesos(1000), 'avalancha', { ...op, detalle: true });
    expect(r.meses).toBeNull();
    expect(r.advertencias).toEqual(expect.arrayContaining(['presupuestoMenorQueMinimos', 'noSeLiquida']));
    expect(r.detalle!.length).toBeLessThan(600);
    for (const m of r.detalle!) expect(Number.isSafeInteger(m.saldoTotal)).toBe(true);
    expect(Number.isSafeInteger(r.costoFinanciero)).toBe(true);
  });
  it('el detalle mes a mes cuadra con los totales', () => {
    const r = simularPlan([{ id: 'x', nombre: 'X', saldo: pesos(5000), tasaAnual: 0.5, cobraIva: false, pagoMinimo: pesos(500) }], pesos(1000), 'avalancha', { ...op, detalle: true });
    expect(r.detalle!.length).toBe(r.meses);
    expect(r.detalle!.at(-1)!.saldoTotal).toBe(0);
    const pagado = r.detalle!.reduce((a, m) => a + m.pagos[0].pago, 0);
    expect(Math.abs(pagado - r.totalPagado)).toBeLessThanOrEqual(r.meses!);
    expect(r.totalPagado - pesos(5000)).toBe(r.costoFinanciero);
  });
  it('pago mínimo contra pagar más: cuánto tiempo y dinero se ahorra', () => {
    const c = compararPagos({ id: 'x', nombre: 'X', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false }, pesos(3000), pesos(5000), op);
    expect(c.mesesMenos).toBeGreaterThan(0);
    expect(c.ahorro).toBeGreaterThan(0);
  });
});

describe('nivel sano de deuda', () => {
  const foto = (mes: string, cambios: Partial<FotoMes> = {}): FotoMes => ({
    mes, ingresoNeto: pesos(30000), pagosDeudaConsumo: pesos(3000), saldoTarjetas: pesos(5000), limiteTarjetas: pesos(50000),
    fondoLiquido: pesos(15000), gastosEsenciales: pesos(12000), atrasos: 0, deudas: [], ...cambios,
  });
  it('cumple las 5 condiciones', () => {
    const r = evaluarNivelSano([foto('2026-10'), foto('2026-11')], v);
    expect(r.condiciones.every((c) => c.cumple)).toBe(true);
    expect(r.alcanzado).toBe(true);
  });
  it('un atraso cuenta durante 3 meses', () => {
    const r = evaluarNivelSano([foto('2026-09', { atrasos: 1 }), foto('2026-10'), foto('2026-11')], v);
    expect(r.condiciones.find((c) => c.id === 'sinAtrasos')!.cumple).toBe(false);
    expect(r.mesesSeguidos).toBe(0);
  });
  it('un mes sin registro corta la racha', () => {
    const r = evaluarNivelSano([foto('2026-08'), foto('2026-10'), foto('2026-11')], v);
    expect(r.mesesSeguidos).toBe(2);
    const r2 = evaluarNivelSano([foto('2026-09'), foto('2026-11')], v);
    expect(r2.mesesSeguidos).toBe(1);
  });
  it('los MSI y las tarjetas totaleras no cuentan como deuda cara', () => {
    const r = evaluarNivelSano([foto('2026-11', { deudas: [
      { id: 'm', nombre: 'MSI', tipo: 'tarjeta', saldo: pesos(6000), costoRealAnual: 0.7, esMsi: true },
      { id: 't', nombre: 'Tarjeta', tipo: 'tarjeta', saldo: pesos(2000), costoRealAnual: 0.7, totalero: true },
      { id: 'h', nombre: 'Hipoteca', tipo: 'hipotecario', saldo: pesos(900000), costoRealAnual: 0.11 },
    ] })], v);
    expect(r.condiciones.find((c) => c.id === 'sinDeudaCara')!.cumple).toBe(true);
  });
  it('uso de tarjetas arriba de 30 % no cumple', () => {
    const r = evaluarNivelSano([foto('2026-11', { saldoTarjetas: pesos(15001) })], v);
    expect(r.condiciones.find((c) => c.id === 'usoTarjetas')!.cumple).toBe(false);
  });
});

describe('etapas', () => {
  const base = { diagnosticoCompleto: true, superavitMensual: pesos(1000), generaDeudaNueva: false, fondoLiquido: pesos(5000), gastosEsenciales: pesos(12000), mesesFondoObjetivo: 3, mesesSeguidosNivelSano: 0, deudasActuales: [] };
  it('etapa 0 sin diagnóstico y etapa 1 con déficit o sin colchón', () => {
    expect(determinarEtapa({ ...base, diagnosticoCompleto: false }, v).etapa).toBe(0);
    const r = determinarEtapa(base, v);
    expect(r.etapa).toBe(1);
    expect(r.requisitosSiguiente.find((x) => !x.cumple)!.texto).toContain('Colchón');
  });
  it('costo de invertir mientras se debe: $10,000 al 7 % con deuda al 70 % cuesta $6,300 al año', () => {
    expect(costoDeInvertirConDeuda(pesos(10000), 0.07, pesos(20000), 0.7)).toBe(pesos(6300));
    expect(costoDeInvertirConDeuda(pesos(50000), 0.07, pesos(20000), 0.7)).toBe(pesos(12600));
    expect(costoDeInvertirConDeuda(pesos(10000), 0.1, pesos(20000), 0.08)).toBe(0);
  });
});

describe('inversión', () => {
  it('valor futuro sin aportaciones = saldo inicial capitalizado', () => {
    expect(valorFuturo(0, 0.12, 12, pesos(10000))).toBe(pesos(11268.25));
  });
  it('rendimiento real neto: nominal − comisión − ISR y luego Fisher', () => {
    const r = rendimientoRealNeto({ nominal: 0.1, comisionAnual: 0.005, isrRetencion: 0.009, inflacion: 0.04 });
    expect(r.netoNominal).toBeCloseTo(0.086, 10);
    expect(r.real).toBeCloseTo(1.086 / 1.04 - 1, 12);
  });
  it('XIRR coincide con el ejemplo de la documentación de Excel (37.34 %)', () => {
    const r = xirr([
      { fecha: '2008-01-01', monto: pesos(-10000) },
      { fecha: '2008-03-01', monto: pesos(2750) },
      { fecha: '2008-10-30', monto: pesos(4250) },
      { fecha: '2009-02-15', monto: pesos(3250) },
      { fecha: '2009-04-01', monto: pesos(2750) },
    ]);
    expect(r).toBeCloseTo(0.373362535, 6);
  });
  it('XIRR sin flujos de ambos signos no tiene solución', () => {
    expect(xirr([{ fecha: '2026-01-01', monto: -100 }, { fecha: '2026-02-01', monto: -100 }])).toBeNull();
  });
});

describe('parámetros', () => {
  it('los datos de mercado y fiscales propuestos quedan por confirmar', () => {
    const avisos = revisarParametros(parametrosIniciales(), '2026-12-12');
    expect(avisos.map((a) => a.id).sort()).toEqual(['inflacion_anual', 'isr_retencion_intereses', 'iva_intereses', 'tasa_banxico', 'tasa_cetes_28', 'tasa_marginal_isr', 'uma_diaria']);
    expect(avisos.every((a) => a.motivo === 'porConfirmar')).toBe(true);
  });
  it('avisa cuando un dato confirmado lleva más de 60 días sin actualizarse', () => {
    const p = parametrosIniciales();
    p.tasa_cetes_28 = { ...p.tasa_cetes_28, confirmado: true, actualizado: '2026-10-01' };
    p.inflacion_anual = { ...p.inflacion_anual, confirmado: true, actualizado: '2026-11-15' };
    const avisos = revisarParametros(p, '2026-12-12');
    expect(avisos.find((a) => a.id === 'tasa_cetes_28')).toEqual({ id: 'tasa_cetes_28', motivo: 'vencido', dias: 72 });
    expect(avisos.find((a) => a.id === 'inflacion_anual')).toBeUndefined();
  });
  it('las reglas del sistema no caducan', () => {
    const avisos = revisarParametros(parametrosIniciales(), '2030-01-01');
    expect(avisos.some((a) => a.id.startsWith('ind_'))).toBe(false);
  });
});
