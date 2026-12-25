// Fase 1 (día a día): movimientos y transferencias, presupuesto base cero, plan de la quincena y gastos fijos.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { valores } from '@shared/parametros';
import { capturarSaldo, categoriasFrecuentes, resumenPeriodo, saldoCuenta, transferencia, type CategoriaM, type MovimientoM } from '@shared/movimientos';
import { estadoLinea, porAsignar, propuestaPresupuesto } from '@shared/presupuesto';
import { planQuincena } from '@shared/quincena';
import { analizarFijos, guionRetencion, type GastoFijoA } from '@shared/fijos';

const v = valores();
const CATS: CategoriaM[] = [
  { id: 'sueldo', nombre: 'Sueldo', tipo: 'INGRESO' },
  { id: 'super', nombre: 'Supermercado', tipo: 'NECESIDAD' },
  { id: 'cafe', nombre: 'Café y antojos', tipo: 'DESEO' },
  { id: 'comida', nombre: 'Comida fuera y a domicilio', tipo: 'DESEO' },
];

describe('movimientos', () => {
  it('7. una transferencia entre tus cuentas no cuenta como gasto ni como ingreso', () => {
    const movs: MovimientoM[] = [
      { fecha: '2026-11-15', monto: pesos(9_000), cuentaId: 'debito', categoriaId: 'sueldo' },
      { fecha: '2026-11-16', monto: -pesos(850), cuentaId: 'debito', categoriaId: 'super' },
      ...transferencia('debito', 'ahorro', pesos(2_000), '2026-11-16', 't1'),
    ];
    const r = resumenPeriodo(movs, CATS, '2026-11-01', '2026-11-30');
    expect(r.ingresos).toBe(pesos(9_000));
    expect(r.gastos).toBe(pesos(850));
    expect(r.neto).toBe(pesos(8_150));
    expect(r.movimientos).toBe(2);
    // Pero sí mueve los saldos de cada cuenta.
    expect(saldoCuenta({ id: 'debito', saldoInicial: 0 }, movs)).toBe(pesos(6_150));
    expect(saldoCuenta({ id: 'ahorro', saldoInicial: pesos(500) }, movs)).toBe(pesos(2_500));
  });

  it('el saldo actual parte del que capturaste y suma solo lo posterior', () => {
    const c = { id: 'c', saldoInicial: pesos(1_000), fechaSaldoInicial: '2026-11-10', saldoCapturado: '2026-11-10 12:00:00' };
    const movs: MovimientoM[] = [
      { fecha: '2026-11-09', monto: -pesos(100), cuentaId: 'c' },
      { fecha: '2026-11-10', monto: -pesos(50), cuentaId: 'c', creado: '2026-11-10 09:00:00' },
      { fecha: '2026-11-10', monto: -pesos(30), cuentaId: 'c', creado: '2026-11-10 13:00:00' },
      { fecha: '2026-11-11', monto: -pesos(20), cuentaId: 'c' },
    ];
    expect(saldoCuenta(c, movs)).toBe(pesos(950));
  });
  it('al escribir el saldo de hoy, un pago del mismo segundo no se resta otra vez; lo que registres después sí cuenta', () => {
    const hora = '2027-03-10 09:00:00';
    const pago: MovimientoM = { id: 'a', cuentaId: 'x', fecha: '2027-03-10', monto: pesos(-9_500), creado: hora };
    const otra: MovimientoM = { ...pago, id: 'b', cuentaId: 'y' };
    const futuro: MovimientoM = { ...pago, id: 'c', fecha: '2027-03-20', monto: pesos(-100) };
    const cuenta = { id: 'x', ...capturarSaldo('x', pesos(2_000), [pago, otra, futuro], '2027-03-10', hora) };
    expect(saldoCuenta(cuenta, [pago, otra])).toBe(pesos(2_000));
    expect(saldoCuenta(cuenta, [pago, otra, futuro])).toBe(pesos(1_900));
    expect(saldoCuenta(cuenta, [pago, { ...pago, id: 'd', monto: pesos(700) }])).toBe(pesos(2_700));
    const despues = { id: 'x', ...capturarSaldo('x', pesos(2_000), [pago], '2027-03-10', '2027-03-10 09:00:01') };
    expect(despues.saldoInicial).toBe(pesos(2_000));
  });

  it('rechaza transferencias a la misma cuenta o sin monto', () => {
    expect(() => transferencia('a', 'a', 100, '2026-11-01', 'x')).toThrow();
    expect(() => transferencia('a', 'b', 0, '2026-11-01', 'x')).toThrow();
  });

  it('atajos de captura: las categorías más usadas primero', () => {
    const movs: MovimientoM[] = [
      { fecha: '2026-11-01', monto: -100, cuentaId: 'c', categoriaId: 'cafe' },
      { fecha: '2026-11-02', monto: -100, cuentaId: 'c', categoriaId: 'super' },
      { fecha: '2026-11-03', monto: -100, cuentaId: 'c', categoriaId: 'cafe' },
    ];
    expect(categoriasFrecuentes(movs)).toEqual(['cafe', 'super']);
  });
});

describe('presupuesto base cero', () => {
  const categorias = [
    { id: 'viv', nombre: 'Vivienda' },
    { id: 'tel', nombre: 'Telefonía e internet' },
    { id: 'str', nombre: 'Streaming y suscripciones' },
    { id: 'deu', nombre: 'Pago de deudas' },
    { id: 'sup', nombre: 'Supermercado' },
    { id: 'otros', nombre: 'Otros gastos' },
  ];

  it('la primera línea depende de la etapa y cada peso tiene un trabajo', () => {
    const lineas = propuestaPresupuesto({
      etapa: 2,
      prioridad: pesos(1_500),
      fijos: [
        { nombre: 'Renta', categoria: 'vivienda', mensual: pesos(6_000) },
        { nombre: 'Celular', categoria: 'telecom', mensual: pesos(400) },
        { nombre: 'Netflix', categoria: 'telecom', mensual: pesos(250), esStreaming: true },
      ],
      estimaciones: [{ nombre: 'Supermercado y mercado', montoMensual: pesos(3_500) }, { nombre: 'Algo raro', montoMensual: pesos(200) }],
      pagosDeuda: pesos(2_000),
      categorias,
    });
    expect(lineas[0]).toMatchObject({ clave: 'prioridad', concepto: 'Pago extra a deudas', monto: pesos(1_500), prioridad: true });
    expect(lineas.find((l) => l.concepto === 'Streaming y suscripciones')?.monto).toBe(pesos(250));
    expect(lineas.find((l) => l.concepto === 'Otros gastos')?.monto).toBe(pesos(200));
    expect(porAsignar(pesos(14_000), lineas)).toBe(pesos(14_000 - 1_500 - 6_000 - 400 - 250 - 2_000 - 3_500 - 200));
  });

  it('semáforo: aviso al 80 % y excedido al pasarse', () => {
    expect(estadoLinea(pesos(700), pesos(1_000), 0.8)).toBe('ok');
    expect(estadoLinea(pesos(800), pesos(1_000), 0.8)).toBe('aviso');
    expect(estadoLinea(pesos(1_000), pesos(1_000), 0.8)).toBe('aviso');
    expect(estadoLinea(pesos(1_001), pesos(1_000), 0.8)).toBe('excedido');
    expect(estadoLinea(pesos(10), 0, 0.8)).toBe('sinPresupuesto');
  });
});

describe('plan de la quincena', () => {
  it('primero las obligaciones con fecha, luego la prioridad de tu etapa y lo que queda para gastar', () => {
    const p = planQuincena({
      fechaPago: '2026-12-15',
      siguienteCobro: '2026-12-30',
      ingreso: pesos(9_000),
      ingresoMensual: pesos(18_000),
      cargos: [
        { concepto: 'Renta', monto: pesos(6_000), dias: [1] },
        { concepto: 'Tarjeta', monto: pesos(1_200), dias: [20] },
        { concepto: 'Internet', monto: pesos(500), dias: [15] },
      ],
      etapa: 2,
      prioridadMensual: pesos(2_000),
      deudaPrioritaria: 'Tarjeta',
    });
    expect(p.partidas.map((x) => x.destino)).toEqual(['Paga Internet', 'Paga Tarjeta', 'Pago extra a Tarjeta', 'Para súper, transporte y gustos']);
    expect(p.partidas.find((x) => x.tipo === 'prioridad')?.monto).toBe(pesos(1_000));
    expect(p.paraGastar).toBe(pesos(9_000 - 500 - 1_200 - 1_000));
    expect(p.hasta).toBe('2026-12-29');
    expect(p.faltante).toBe(0);
  });

  it('si las obligaciones no caben, avisa cuánto falta y no aparta prioridad', () => {
    const p = planQuincena({ fechaPago: '2026-12-30', siguienteCobro: '2027-01-15', ingreso: pesos(5_000), ingresoMensual: pesos(10_000), cargos: [{ concepto: 'Renta', monto: pesos(6_000), dias: [1] }], etapa: 1, prioridadMensual: pesos(1_000) });
    expect(p.faltante).toBe(pesos(1_000));
    expect(p.paraGastar).toBe(0);
    expect(p.partidas.some((x) => x.tipo === 'prioridad')).toBe(false);
  });
});

describe('análisis de gastos fijos', () => {
  const fijo = (x: Partial<GastoFijoA> & Pick<GastoFijoA, 'id' | 'nombre' | 'categoria' | 'monto'>): GastoFijoA => ({ frecuencia: 'mensual', activo: true, ...x });

  it('detecta TV + streaming, varias plataformas, plan de datos de sobra y membresías sin uso', () => {
    const a = analizarFijos(
      [
        fijo({ id: 'renta', nombre: 'Renta', categoria: 'vivienda', monto: pesos(5_000) }),
        fijo({ id: 'tv', nombre: 'TV de paga', categoria: 'telecom', monto: pesos(600) }),
        fijo({ id: 'nf', nombre: 'Netflix', categoria: 'telecom', monto: pesos(300) }),
        fijo({ id: 'sp', nombre: 'Spotify', categoria: 'telecom', monto: pesos(130) }),
        fijo({ id: 'cel', nombre: 'Celular', categoria: 'telecom', monto: pesos(500), detallePlan: { gb: 30 }, usoReal: { gbUsados: 8 } }),
        fijo({ id: 'gym', nombre: 'Gimnasio', categoria: 'suscripciones', monto: pesos(700), ultimoUso: '2026-08-01' }),
      ],
      pesos(20_000),
      '2026-12-13',
      v,
    );
    const ids = a.sugerencias.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['tv-streaming', 'rotar-streaming', 'gb-cel', 'sin-uso-gym']));
    expect(a.sugerencias.find((s) => s.id === 'tv-streaming')?.ahorroMensual).toBe(pesos(600));
    expect(a.sugerencias.find((s) => s.id === 'rotar-streaming')?.ahorroMensual).toBe(pesos(130));
    expect(a.sugerencias.find((s) => s.id === 'gb-cel')?.ahorroMensual).toBe(pesos(150));
    expect(a.telecom.mensual).toBe(pesos(1_530));
    expect(a.telecom.estado).toBe('alerta');
    expect(a.vivienda.estado).toBe('sano');
    expect(a.ahorroAnual).toBe(a.ahorroMensual * 12);
  });

  it('vivienda arriba del umbral dice cuánto debería costar; avisa renovaciones próximas', () => {
    const a = analizarFijos([fijo({ id: 'renta', nombre: 'Renta', categoria: 'vivienda', monto: pesos(9_000), renovacion: '2027-01-20' })], pesos(20_000), '2026-12-13', v);
    expect(a.vivienda.estado).toBe('critico');
    expect(a.sugerencias.find((s) => s.id === 'renta')?.detalle).toContain('$6,000');
    expect(a.avisos).toHaveLength(1);
    expect(a.avisos[0].texto).toContain('38 días');
  });

  it('guion de retención con el monto', () => {
    expect(guionRetencion('Internet', pesos(550))).toContain('$550');
  });
});
