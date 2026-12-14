// Plan de salida de deudas: pago extra después del colchón, plan con deudas reales, consolidación,
// recordatorios y calendario .ics, señales de espiral y "¿acepto otro MSI?".
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { evaluarConsolidacion, pagoFijo } from '@shared/consolidacion';
import { senalesEspiral } from '@shared/deudas';
import { diagnosticar, evaluarNuevoMsi, type DeudaDx, type EntradaDiagnostico } from '@shared/diagnostico';
import { cobrosDesde, sumarMeses } from '@shared/fechas';
import { dineroLibre, fechasPagadas } from '@shared/disponible';
import { valores } from '@shared/parametros';
import { simularDeuda, simularPlan } from '@shared/planDeudas';
import { eventosDeudas, generarIcs, proximosRecordatorios, reglaMensual } from '@shared/recordatorios';
import { instruccionesSalida, pagosDelMes, planDeSalida } from '@shared/salida';

const v = valores();
const op = { ivaIntereses: v.iva_intereses };

const deuda = (d: Partial<DeudaDx> & Pick<DeudaDx, 'id' | 'acreedor'>): DeudaDx => ({
  tipo: 'tarjeta', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false, pagoMinimo: pesos(2500), periodicidad: 'mensual',
  interesesFijos: false, totalero: false, atrasosRecientes: 0, saldoCreciente: false, ambito: 'personal', ...d,
});

describe('pago extra después de juntar el colchón', () => {
  it('los primeros meses paga solo mínimos; después, el presupuesto completo', () => {
    const d = [{ id: 'oro', nombre: 'Tarjeta oro', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false, pagoMinimo: pesos(2500) }];
    const ya = simularPlan(d, pesos(6600), 'avalancha', { ...op, detalle: true });
    const luego = simularPlan(d, pesos(6600), 'avalancha', { ...op, detalle: true, extraDesdeMes: 4 });
    expect(luego.detalle!.slice(0, 3).map((m) => m.pagos[0].pago)).toEqual([pesos(2500), pesos(2500), pesos(2500)]);
    expect(luego.detalle![3].pagos[0].pago).toBe(pesos(6600));
    expect(luego.meses!).toBeGreaterThan(ya.meses!);
    expect(luego.costoFinanciero).toBeGreaterThan(ya.costoFinanciero);
    expect(ya.meses).toBe(simularDeuda(d[0], pesos(6600), op).meses);
  });
});

describe('plan de salida con tus deudas', () => {
  const deudas = [
    deuda({ id: 'oro', acreedor: 'Tarjeta oro' }),
    deuda({ id: 'azul', acreedor: 'Tarjeta azul', saldo: pesos(5000), totalero: true }),
    deuda({ id: 'auto', acreedor: 'Crédito auto', tipo: 'automotriz', saldo: pesos(100000), tasaAnual: 0.12, pagoMinimo: pesos(1500), periodicidad: 'quincenal' }),
    deuda({ id: 'casa', acreedor: 'Hipoteca', tipo: 'hipotecario', saldo: pesos(900000), tasaAnual: 0.1, pagoMinimo: pesos(9000) }),
  ];
  const clases = new Map([['oro', 'toxica' as const], ['auto', 'manejable' as const]]);
  const p = planDeSalida({ deudas, clases, extra: pesos(4000), estrategia: 'avalancha', mesesSoloMinimos: 3, mes: '2026-12', ivaIntereses: v.iva_intereses });

  it('incluye las de consumo; deja fuera la hipoteca y la tarjeta que pagas completa', () => {
    expect(p.deudas.map((d) => d.id)).toEqual(['oro', 'auto']);
    expect(p.minimos).toBe(pesos(2500 + 3000)); // el auto es quincenal: 1,500 × 2
    expect(p.pagoMensual).toBe(pesos(9500));
    expect(p.inicio).toBe('2027-01');
  });
  it('fechas por deuda: primero la tóxica; el nivel sano llega al liquidarla', () => {
    expect(p.elegido.ordenLiquidacion[0]).toBe('oro');
    const oro = p.porDeuda.find((d) => d.id === 'oro')!;
    expect(oro.fecha).toBe(sumarMeses('2027-01', oro.mesLiquidacion! - 1));
    expect(p.fechaSinCaras).toBe(oro.fecha);
    expect(p.fechaLibre).toBe(sumarMeses('2027-01', p.elegido.meses! - 1));
  });
  it('compara avalancha y bola de nieve con el mismo dinero', () => {
    const b = planDeSalida({ deudas, clases, extra: pesos(4000), estrategia: 'bolaDeNieve', mesesSoloMinimos: 3, mes: '2026-12', ivaIntereses: v.iva_intereses });
    expect(b.elegido.estrategia).toBe('bolaDeNieve');
    expect(b.ahorroAvalancha).toBe(p.ahorroAvalancha);
    expect(p.ahorroAvalancha).toBe(p.bolaDeNieve.costoFinanciero - p.avalancha.costoFinanciero);
  });
});

describe('consolidación o transferencia de saldo', () => {
  it('pago fijo de un crédito: $100,000 al 24 % a 24 meses ≈ $5,287.11', () => {
    expect(Math.abs(pagoFijo(pesos(100000), 0.24, 24) - pesos(5287.11))).toBeLessThanOrEqual(1);
    expect(pagoFijo(pesos(1200), 0, 12)).toBe(pesos(100));
  });
  const tarjeta = [{ id: 'oro', nombre: 'Tarjeta oro', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false, pagoMinimo: pesos(2500) }];
  it('conviene si el crédito nuevo es más barato con el mismo pago mensual', () => {
    const r = evaluarConsolidacion({ deudas: tarjeta, tasaAnual: 0.3, cobraIva: true, plazoMeses: 12, comision: 0.02, ivaIntereses: v.iva_intereses });
    expect(r.monto).toBe(pesos(30000));
    expect(r.comision).toBe(pesos(600));
    expect(r.meses).toBe(12);
    expect(r.costoActual).not.toBeNull();
    expect(r.ahorro!).toBeGreaterThan(0);
    expect(r.conviene).toBe(true);
  });
  it('no conviene si el crédito nuevo cuesta más', () => {
    const r = evaluarConsolidacion({ deudas: tarjeta, tasaAnual: 1.2, cobraIva: true, plazoMeses: 12, comision: 0.02, ivaIntereses: v.iva_intereses });
    expect(r.ahorro!).toBeLessThan(0);
    expect(r.conviene).toBe(false);
  });
});

describe('recordatorios y calendario', () => {
  const deudas = [
    { id: 'oro', acreedor: 'Tarjeta oro', tipo: 'tarjeta', saldo: pesos(30000), pagoMinimo: pesos(2500), pagoNoIntereses: pesos(8000), diaCorte: 5, diaLimitePago: 25 },
    { id: 'p', acreedor: 'Préstamo', tipo: 'prestamoPersonal', saldo: pesos(20000), pagoMinimo: pesos(1300), diasPago: [15, 30] },
    { id: 'pagada', acreedor: 'Pagada', tipo: 'tarjeta', saldo: 0, pagoMinimo: 0, diaLimitePago: 10 },
  ];
  it('próximas fechas de corte y pago, en orden', () => {
    const r = proximosRecordatorios(deudas, '2026-12-12', 25);
    expect(r.map((x) => `${x.fecha} ${x.tipo} ${x.deudaId}`)).toEqual(['2026-12-15 pago p', '2026-12-25 pago oro', '2026-12-30 pago p', '2027-01-05 corte oro']);
    expect(r[1].titulo).toBe('Pago de Tarjeta oro: $8,000.00 para no generar intereses');
    expect(r[1].monto).toBe(pesos(8000));
  });
  it('días 29 a 31 caen en el último día de los meses cortos', () => {
    expect(reglaMensual(20)).toBe('FREQ=MONTHLY;BYMONTHDAY=20');
    expect(reglaMensual(30)).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1');
    expect(reglaMensual(31)).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
  });
  it('genera un .ics válido: CRLF, reglas mensuales, comas escapadas y líneas de máximo 75 octetos', () => {
    const ics = generarIcs(eventosDeudas(deudas, '2026-12-12'), new Date('2026-12-12T18:00:00Z'));
    const lineas = ics.split('\r\n');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(lineas.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(4); // 1 pago + 1 corte de la tarjeta, 2 pagos del préstamo
    expect(ics).toContain('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261215');
    expect(ics).toContain('$8\\,000.00');
    expect(ics).toContain('DTSTAMP:20261212T180000Z');
    for (const l of lineas) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(ics).not.toContain('Pagada');
  });
});

describe('señales de espiral', () => {
  it('detecta mínimo, saldo que sube, pagar con otra deuda y uso alto', () => {
    const s = senalesEspiral(
      [
        { acreedor: 'Oro', tipo: 'tarjeta', saldo: pesos(35000), limiteCredito: pesos(40000), soloMinimo: true, saldoCreciente: true },
        { acreedor: 'App', tipo: 'appPrestamos', saldo: pesos(5000), pagadaConCredito: true },
        { acreedor: 'Azul', tipo: 'tarjeta', saldo: pesos(2000), limiteCredito: pesos(20000), totalero: true, soloMinimo: true },
      ],
      v,
    );
    expect(s.map((x) => x.senal)).toEqual(['soloMinimo', 'saldoNoBaja', 'tarjetaPagaTarjeta', 'usoTarjetasAlto']);
    expect(s[0].detalle).toContain('Oro');
    expect(s[0].detalle).not.toContain('Azul'); // la totalera no cuenta
    expect(s[3].titulo).toBe('Usas el 62 % de tus tarjetas');
  });
});

describe('¿acepto otro MSI? y colchón', () => {
  const entrada = (cambios: Partial<EntradaDiagnostico> = {}): EntradaDiagnostico => ({
    mes: '2026-12', completo: true, mesesFondoObjetivo: 3, v, msi: [], estimaciones: [],
    ingresos: [{ nombre: 'Sueldo', monto: pesos(20000), frecuencia: 'mensual', ambito: 'personal', restringido: false, activo: true }],
    gastosFijos: [{ nombre: 'Renta', categoria: 'vivienda', monto: pesos(7000), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true }],
    deudas: [deuda({ id: 'oro', acreedor: 'Tarjeta oro' })],
    cuentas: [],
    ...cambios,
  });
  it('avisa antes de aceptar un MSI que te saca del rango sano', () => {
    const dx = diagnosticar(entrada());
    const caro = evaluarNuevoMsi(dx, pesos(1000), v);
    expect(caro).toMatchObject({ fijosAntes: 0.475, fijosDespues: 0.525, estadoFijos: 'alerta', consumoDespues: 0.175, estadoConsumo: 'alerta', aceptable: false });
    expect(evaluarNuevoMsi(dx, pesos(300), v).aceptable).toBe(true);
  });
  it('meses para juntar el colchón con el sobrante', () => {
    expect(diagnosticar(entrada()).mesesParaColchon).toBe(1); // faltan 9,500 y sobran 10,500
    expect(diagnosticar(entrada({ cuentas: [{ nombre: 'Ahorro', tipo: 'debito', saldo: pesos(10000), esColchon: true, restringida: false, ambito: 'personal' }] })).mesesParaColchon).toBe(0);
    expect(diagnosticar(entrada({ gastosFijos: [{ nombre: 'Renta', categoria: 'vivienda', monto: pesos(20000), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true }] })).mesesParaColchon).toBeNull();
  });
  it('pagar una deuda con otra cuenta como generar deuda nueva', () => {
    const dx = diagnosticar(entrada({ deudas: [deuda({ id: 'oro', acreedor: 'Tarjeta oro', pagadaConCredito: true })] }));
    expect(dx.hallazgos.find((h) => h.id === 'creciente')!.detalle).toContain('pagar una deuda con otra');
  });
});

describe('qué hacer con cada deuda', () => {
  const deudas = [
    deuda({ id: 'oro', acreedor: 'Tarjeta oro', saldo: pesos(20000), tasaAnual: 0.6, pagoMinimo: pesos(1000) }),
    deuda({ id: 'app', acreedor: 'App de préstamos', tipo: 'appPrestamos', saldo: pesos(9000), tasaAnual: 0.4, pagoMinimo: pesos(800) }),
    deuda({ id: 'nom', acreedor: 'Crédito de nómina', tipo: 'nomina', saldo: pesos(24000), tasaAnual: 0.3, pagoMinimo: pesos(600), periodicidad: 'quincenal', interesesFijos: true }),
  ];
  const clases = new Map([['oro', 'toxica' as const], ['app', 'toxica' as const], ['nom', 'cara' as const]]);
  const base = { deudas, clases, extra: pesos(2000), estrategia: 'avalancha' as const, mes: '2026-12', ivaIntereses: v.iva_intereses };

  it('enfócate en la más cara, mínimo a las demás y pago fijo a la de intereses fijos', () => {
    const plan = planDeSalida({ ...base, mesesSoloMinimos: 0 });
    const q = instruccionesSalida(plan, 0);
    expect(q.mes).toBe('2027-01');
    expect(q.foco).toMatchObject({ id: 'oro', pago: pesos(3000), minimo: pesos(1000), extra: pesos(2000), accion: 'foco' });
    expect(q.deudas.map((d) => [d.id, d.accion])).toEqual([['oro', 'foco'], ['app', 'minimo'], ['nom', 'fijo']]);
    expect(q.deudas.find((d) => d.id === 'nom')!.minimo).toBe(pesos(1200));
    // Al liquidar cada una se libera su pago, que pasa a la siguiente; al final, todo el pago mensual.
    expect(q.cascada.map((c) => c.id)).toEqual(plan.porDeuda.slice().sort((a, b) => a.mesLiquidacion! - b.mesLiquidacion!).map((d) => d.id));
    expect(q.cascada[0]).toMatchObject({ libera: q.deudas.find((d) => d.id === q.cascada[0].id)!.minimo, siguiente: q.cascada[1].nombre });
    expect(q.cascada.at(-1)!.acumulado).toBe(pesos(1000 + 800 + 1200));
    expect(q.cascada.at(-1)!.siguiente).toBeNull();
    expect(q.totalLiberado).toBe(pesos(3000 + 2000));
    expect(q.foco!.fecha).toBe(plan.porDeuda.find((d) => d.id === 'oro')!.fecha);
  });

  it('con bola de nieve el foco es la de menor saldo', () => {
    const q = instruccionesSalida(planDeSalida({ ...base, estrategia: 'bolaDeNieve', mesesSoloMinimos: 0 }), 0);
    expect(q.foco!.id).toBe('app');
  });

  it('si primero juntas el colchón, el extra empieza después y lo dice', () => {
    const q = instruccionesSalida(planDeSalida({ ...base, mesesSoloMinimos: 3 }), 3);
    expect(q.mesesColchon).toBe(3);
    expect(q.mes).toBe('2027-04');
    expect(q.foco!.id).toBe('oro');
  });

  it('sin pago extra no hay foco: mínimos a todas', () => {
    const q = instruccionesSalida(planDeSalida({ ...base, extra: 0, mesesSoloMinimos: 0 }), 0);
    expect(q.foco).toBeNull();
    expect(q.deudas.every((d) => d.accion !== 'foco')).toBe(true);
  });
});

describe('pagos del mes con su día', () => {
  const deudas = [
    deuda({ id: 'pres', acreedor: 'Préstamo personal', tipo: 'prestamoPersonal', saldo: pesos(40000), tasaAnual: 0.5, pagoMinimo: pesos(5000), interesesFijos: true }),
    deuda({ id: 'nom', acreedor: 'Crédito de nómina', tipo: 'nomina', saldo: pesos(30000), tasaAnual: 0.3, pagoMinimo: pesos(1000), periodicidad: 'quincenal' }),
  ];
  const clases = new Map([['pres', 'toxica' as const], ['nom', 'cara' as const]]);
  const plan = planDeSalida({ deudas, clases, extra: pesos(3000), estrategia: 'avalancha', mesesSoloMinimos: 0, mes: '2026-12', ivaIntereses: v.iva_intereses });
  const cal = new Map([
    ['pres', { periodicidad: 'mensual' as const, dias: [1] }],
    ['nom', { periodicidad: 'quincenal' as const, dias: [30, 15] }],
  ]);

  it('el préstamo de pago fijo conserva su pago el día 1; el extra va a la otra, en dos quincenas', () => {
    const m = pagosDelMes(plan, 1, cal);
    expect(m.mes).toBe('2027-01');
    expect(m.pagos.map((p) => [p.dia, p.nombre, p.monto])).toEqual([
      [1, 'Préstamo personal', pesos(5000)],
      [15, 'Crédito de nómina', pesos(2500)],
      [30, 'Crédito de nómina', pesos(2500)],
    ]);
    expect(m.pagos[0]).toMatchObject({ fijo: true, extra: 0 });
    expect(m.pagos[1]).toMatchObject({ minimo: pesos(1000), extra: pesos(1500) });
    expect(m).toMatchObject({ total: pesos(10000), obligatorio: pesos(7000), extra: pesos(3000) });
    expect(m.total).toBe(plan.pagoMensual);
  });

  it('sin día capturado el pago queda sin día', () => {
    const m = pagosDelMes(plan, 1, new Map());
    expect(m.pagos.every((p) => p.dia === null)).toBe(true);
    expect(m.total).toBe(pesos(10000));
  });
});

describe('pagos del mes en curso', () => {
  it('antes de que empiece el plan: los pagos de siempre, sin extra', () => {
    const deudas = [deuda({ id: 'a', acreedor: 'A', pagoMinimo: pesos(1000), periodicidad: 'quincenal' }), deuda({ id: 'b', acreedor: 'B', saldo: pesos(5000), pagoMinimo: pesos(700) })];
    const plan = planDeSalida({ deudas, clases: new Map(), extra: pesos(3000), estrategia: 'avalancha', mesesSoloMinimos: 0, mes: '2026-12', ivaIntereses: v.iva_intereses });
    const m = pagosDelMes(plan, 0, new Map([['a', { periodicidad: 'quincenal' as const, dias: [15, 30] }], ['b', { periodicidad: 'mensual' as const, dias: [20] }]]));
    expect(m.mes).toBe('2026-12');
    expect(m.pagos.map((p) => [p.dia, p.id, p.monto, p.extra])).toEqual([[15, 'a', pesos(1000), 0], [20, 'b', pesos(700), 0], [30, 'a', pesos(1000), 0]]);
    expect(m.total).toBe(pesos(2700));
  });
});

describe('te depositaron antes del día de cobro', () => {
  it('sin marcar, cuenta hasta el día de cobro; ya pagado, hasta el cobro que sigue', () => {
    expect(cobrosDesde('2026-12-14', [15, 30])).toEqual({ calendario: '2026-12-15', despues: '2026-12-30', yaPagado: false, hasta: '2026-12-15' });
    expect(cobrosDesde('2026-12-14', [15, 30], '2026-12-15')).toEqual({ calendario: '2026-12-15', despues: '2026-12-30', yaPagado: true, hasta: '2026-12-30' });
    // Llegado el día, lo marcado ya no cambia nada: el siguiente cobro es el 30.
    expect(cobrosDesde('2026-12-15', [15, 30], '2026-12-15')).toMatchObject({ calendario: '2026-12-30', yaPagado: false, hasta: '2026-12-30' });
    expect(cobrosDesde('2027-02-26', [15, 30], '2027-02-28')).toMatchObject({ calendario: '2027-02-28', despues: '2027-03-15', yaPagado: true });
  });
});

describe('pagos ya marcados no se vuelven a apartar', () => {
  it('cada pago del mes cubre una fecha de ese mes, aunque se haya hecho antes', () => {
    const fechas = ['2026-12-15', '2026-12-30', '2027-01-15'];
    expect(fechasPagadas(fechas, [])).toEqual([]);
    expect(fechasPagadas(fechas, [{ periodo: '2026-12', fecha: '2026-12-14' }])).toEqual(['2026-12-15']);
    expect(fechasPagadas(fechas, [{ periodo: '2026-12', fecha: '2026-12-14' }, { periodo: '2026-12', fecha: '2026-12-20' }])).toEqual(['2026-12-15', '2026-12-30']);
    expect(fechasPagadas(fechas, [{ periodo: null, fecha: '2027-01-02' }])).toEqual(['2027-01-15']);
  });

  it('el dinero libre ya no resta lo que marcaste como pagado', () => {
    const base = { hoy: '2026-12-14', proximoCobro: '2026-12-29', cuentas: [{ nombre: 'Débito', saldo: pesos(1500), tipo: 'debito' as const }] };
    const cargo = { concepto: 'Préstamo', monto: pesos(1490), dias: [15, 30] };
    expect(dineroLibre({ ...base, cargos: [cargo] }).libre).toBe(pesos(10));
    expect(dineroLibre({ ...base, cargos: [{ ...cargo, pagadas: ['2026-12-15'] }] }).libre).toBe(pesos(1500));
  });
});
