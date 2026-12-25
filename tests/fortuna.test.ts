// Ideas integradas de FORTUNA: dinero libre (dinero intocable), ¿me alcanza?, intereses fijos,
// pagos quincenales, salud financiera, proyección de patrimonio y patrimonio que trabaja.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { diasDeCobro, motivoFaltante, dineroLibre, meAlcanza } from '@shared/disponible';
import { fechasEnDias, formatoFecha, formatoFechaHora, proximoCobro } from '@shared/fechas';
import { mensualizar } from '@shared/frecuencias';
import { calcularIndicadores, resumenSalud } from '@shared/indicadores';
import { HORIZONTES_MESES, patrimonioQueTrabaja, proyectarPatrimonio, siguienteHito, valorFuturo } from '@shared/inversion';
import { valores } from '@shared/parametros';
import { compararEstrategias, simularPlan } from '@shared/planDeudas';

const v = valores();

describe('fechas de cobro y cargos', () => {
  it('formatea DD/MM/AAAA', () => {
    expect(formatoFecha('2026-12-05')).toBe('05/12/2026');
    expect(formatoFechaHora('2026-12-05 19:24:31')).toBe('05/12/2026 19:24');
  });
  it('quincena del 15 y fin de mes, también en febrero', () => {
    expect(proximoCobro('2026-12-12', [15, 30])).toBe('2026-12-15');
    expect(proximoCobro('2026-12-15', [15, 30])).toBe('2026-12-30');
    expect(proximoCobro('2027-02-16', [15, 30])).toBe('2027-02-28');
    expect(fechasEnDias('2026-12-31', '2027-01-31', [1, 15])).toEqual(['2027-01-01', '2027-01-15']);
  });
});

describe('dinero libre para gastar (dinero intocable)', () => {
  const base = {
    hoy: '2026-12-12',
    proximoCobro: '2026-12-15',
    cuentas: [
      { nombre: 'Nómina', saldo: pesos(9000), tipo: 'debito' as const },
      { nombre: 'Cartera', saldo: pesos(500), tipo: 'efectivo' as const },
      { nombre: 'Colchón', saldo: pesos(5000), tipo: 'debito' as const, esColchon: true },
      { nombre: 'Vales', saldo: pesos(1300), tipo: 'debito' as const, restringida: true },
      { nombre: 'Cuenta del negocio', saldo: pesos(20000), tipo: 'debito' as const, ambito: 'negocio' as const },
      { nombre: 'Tarjeta', saldo: pesos(-3000), tipo: 'credito' as const },
    ],
    cargos: [
      { concepto: 'Préstamo (quincenal)', monto: pesos(1300), dias: [15, 30] },
      { concepto: 'Internet', monto: pesos(550), dias: [14] },
      { concepto: 'Renta', monto: pesos(7000), dias: [1] },
    ],
    sobres: [
      { nombre: 'Inversión', monto: pesos(1000), intocable: true },
      { nombre: 'Gustos', monto: pesos(300), intocable: false },
    ],
    reservaEsenciales: pesos(1200),
    valesParaEsenciales: pesos(800),
  };

  it('separa lo comprometido, lo apartado y la reserva de lo que tienes', () => {
    const r = dineroLibre(base);
    expect(r.enCuentas).toBe(pesos(9500)); // sin colchón, vales, negocio ni tarjeta
    expect(r.detalleComprometido.map((c) => c.concepto)).toEqual(['Internet', 'Préstamo (quincenal)']); // la renta cae después del cobro
    expect(r.comprometido).toBe(pesos(1850));
    expect(r.apartado).toBe(pesos(1000));
    expect(r.reserva).toBe(pesos(400)); // 1,200 de esenciales − 800 que cubren los vales
    expect(r.libre).toBe(pesos(6250));
    expect(r.dias).toBe(3);
    expect(r.librePorDia).toBe(208333);
  });

  it('si no alcanza, el libre es cero y dice cuánto falta', () => {
    const r = dineroLibre({ ...base, cuentas: [{ nombre: 'Nómina', saldo: pesos(2000), tipo: 'debito' }] });
    expect(r.libre).toBe(0);
    expect(r.faltante).toBe(pesos(1250));
  });

  it('¿me alcanza para gastar $1,000 hoy?', () => {
    const r = dineroLibre(base);
    expect(meAlcanza(pesos(1000), r)).toMatchObject({ alcanza: true, quedaria: pesos(5250) });
    expect(meAlcanza(pesos(7000), r).alcanza).toBe(false);
  });
});

describe('deudas: intereses fijos y pagos quincenales', () => {
  it('un pago quincenal de $1,300 equivale a $2,600 al mes', () => {
    expect(mensualizar(pesos(1300), 'quincenal')).toBe(pesos(2600));
  });

  it('con intereses ya fijados, el dinero extra va primero a la deuda donde sí ahorra intereses', () => {
    const deudas = [
      { id: 'fijo', nombre: 'Préstamo con intereses fijos', saldo: pesos(20000), tasaAnual: 0.9, cobraIva: true, pagoMinimo: pesos(2000), interesesFijos: true },
      { id: 'tdc', nombre: 'Tarjeta', saldo: pesos(15000), tasaAnual: 0.5, cobraIva: true, pagoMinimo: pesos(750) },
    ];
    const r = simularPlan(deudas, pesos(5000), 'avalancha', { ivaIntereses: v.iva_intereses });
    expect(r.ordenLiquidacion[0]).toBe('tdc');
    expect(r.porDeuda.find((d) => d.id === 'fijo')!.intereses).toBe(0); // ya venían en el saldo
    expect(r.porDeuda.find((d) => d.id === 'fijo')!.totalPagado).toBe(pesos(20000));
  });

  it('las pruebas de aceptación no cambian sin intereses fijos', () => {
    const { avalancha } = compararEstrategias(
      [
        { id: 'A', nombre: 'A', saldo: pesos(18000), tasaAnual: 0.72, cobraIva: false, pagoMinimo: pesos(900) },
        { id: 'APP', nombre: 'App', saldo: pesos(6000), tasaAnual: 0.95, cobraIva: false, pagoMinimo: pesos(600) },
        { id: 'B', nombre: 'B', saldo: pesos(4000), tasaAnual: 0.45, cobraIva: false, pagoMinimo: pesos(200) },
      ],
      pesos(4000),
      { ivaIntereses: v.iva_intereses },
    );
    expect(avalancha.costoFinanciero).toBe(pesos(8694.2));
  });
});

describe('salud financiera explicable', () => {
  it('cuenta indicadores sanos, en alerta y críticos sin inventar una calificación', () => {
    const ind = calcularIndicadores({ ingresoNeto: pesos(20000), vivienda: pesos(7000), gastosFijosTotales: pesos(13100), pagosDeudaConsumo: pesos(2500), pagosDeudaTotal: pesos(2500), telecom: pesos(1300) }, v);
    expect(resumenSalud(ind)).toEqual({ sanos: 2, alertas: 2, criticos: 1, sinDatos: 3, peor: 'critico' });
  });
});

describe('hasta cuándo tiene que durar el dinero y por qué no alcanza', () => {
  it('un ingreso chico no corta la quincena; uno parecido sí', () => {
    expect(diasDeCobro([{ monto: pesos(9000), diasPago: [14, 29] }, { monto: pesos(600), diasPago: [15, 30] }])).toEqual([14, 29]);
    expect(diasDeCobro([{ monto: pesos(9000), diasPago: [15] }, { monto: pesos(6000), diasPago: [30] }])).toEqual([15, 30]);
    // Un ingreso grande sin día no borra los demás.
    expect(diasDeCobro([{ monto: pesos(90000), diasPago: null }, { monto: pesos(4000), diasPago: [10] }])).toEqual([10]);
    expect(diasDeCobro([])).toEqual([]);
  });
  it('distingue saldo que no cuadra, pagos sin cubrir y solo el súper', () => {
    const cuenta = (saldo: number) => [{ nombre: 'Débito', saldo: pesos(saldo), tipo: 'debito' as const }];
    const calcular = (saldo: number) => dineroLibre({ hoy: '2027-03-02', proximoCobro: '2027-03-15', cuentas: cuenta(saldo), cargos: [{ concepto: 'Internet', monto: pesos(450), dias: [11] }], reservaEsenciales: pesos(800) });
    expect(motivoFaltante(calcular(-3000), cuenta(-3000))).toBe('saldo');
    expect(motivoFaltante(calcular(300), cuenta(300))).toBe('pagos');
    expect(motivoFaltante(calcular(700), cuenta(700))).toBe('super');
    expect(motivoFaltante(calcular(5000), cuenta(5000))).toBeNull();
    // Una tarjeta de crédito sí puede estar en negativo.
    expect(motivoFaltante(calcular(5000), [...cuenta(5000), { nombre: 'Tarjeta', saldo: pesos(-900), tipo: 'credito' }])).toBeNull();
  });
});

describe('proyección de patrimonio', () => {
  it('coincide con el valor futuro y separa aportaciones de rendimientos', () => {
    const p = proyectarPatrimonio({ inicial: 0, aportacion: pesos(2000), frecuencia: 'mensual', tasaAnual: 0.1, inflacion: 0.04, meses: 120 });
    const fin = p.at(-1)!;
    expect(fin.total).toBe(valorFuturo(pesos(2000), 0.1, 120));
    expect(fin.aportado).toBe(pesos(240000));
    expect(fin.rendimientos).toBe(fin.total - fin.aportado);
    expect(fin.real).toBeLessThan(fin.total);
    expect(HORIZONTES_MESES).toEqual([6, 12, 36, 60, 120, 240]);
  });
  it('aportación quincenal de $1,000 = $2,000 al mes', () => {
    const q = proyectarPatrimonio({ inicial: pesos(5000), aportacion: pesos(1000), frecuencia: 'quincenal', tasaAnual: 0.08, inflacion: 0, meses: 12 });
    const m = proyectarPatrimonio({ inicial: pesos(5000), aportacion: pesos(2000), frecuencia: 'mensual', tasaAnual: 0.08, inflacion: 0, meses: 12 });
    expect(q.at(-1)!.total).toBe(m.at(-1)!.total);
  });
});

describe('patrimonio que trabaja para ti e hitos', () => {
  it('$60,000 invertidos al 8 % neto producen $4,800 al año y $400 al mes', () => {
    const r = patrimonioQueTrabaja([{ saldo: pesos(60000), rendimientoNeto: 0.08 }], pesos(100000));
    expect(r).toEqual({ invertido: pesos(60000), proporcion: 0.6, rendimientoAnual: pesos(4800), rendimientoMensual: pesos(400) });
  });
  it('siguiente hito: $10,000, $50,000, $100,000 invertidos', () => {
    const hitos = [pesos(10000), pesos(50000), pesos(100000)];
    expect(siguienteHito(pesos(3000), hitos)).toEqual({ hito: pesos(10000), falta: pesos(7000), avance: 0.3 });
    expect(siguienteHito(pesos(60000), hitos)!.hito).toBe(pesos(100000));
    expect(siguienteHito(pesos(100000), hitos)).toBeNull();
  });
});
