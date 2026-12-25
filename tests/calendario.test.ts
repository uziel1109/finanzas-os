// Calendario de pagos del mes y hitos de la barra de progreso (datos inventados).
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { cuadriculaMes, diaInicial, eventosDelMes } from '@shared/calendario';
import { hitosEnBarra } from '@shared/avance';

const cargos = [
  { concepto: 'Luz', monto: pesos(540), dias: [11], id: 'g1', origen: 'fijo' as const, pagadas: ['2027-03-11'] },
  { concepto: 'Auto', monto: pesos(1180), dias: [15, 31], id: 'd1', origen: 'deuda' as const },
  { concepto: 'Renta', monto: pesos(6500), dias: [20], id: 'g2', origen: 'fijo' as const },
];
const cobros = [{ concepto: 'Sueldo', monto: pesos(11500), dias: [15, 30] }];

describe('calendario del mes', () => {
  it('ordena cobros y pagos; el cobro va primero si caen el mismo día', () => {
    const e = eventosDelMes('2027-03', cargos, cobros);
    expect(e.map((x) => [x.fecha.slice(8), x.concepto])).toEqual([['11', 'Luz'], ['15', 'Sueldo'], ['15', 'Auto'], ['20', 'Renta'], ['30', 'Sueldo'], ['31', 'Auto']]);
    expect(e.filter((x) => x.pagado).map((x) => x.concepto)).toEqual(['Luz']);
  });

  it('en febrero, el 30 y el 31 caen en el último día', () => {
    const e = eventosDelMes('2027-02', cargos, cobros);
    expect(e.filter((x) => x.fecha === '2027-02-28').map((x) => x.concepto)).toEqual(['Sueldo', 'Auto']);
  });

  it('la semana empieza en lunes y cada día suma lo que falta por pagar', () => {
    const { vacias, dias } = cuadriculaMes('2027-03', eventosDelMes('2027-03', cargos, cobros));
    expect(vacias).toBe(0); // 1 de marzo de 2027 es lunes
    expect(cuadriculaMes('2026-12', []).vacias).toBe(1); // 1 de diciembre de 2026 es martes
    expect(cuadriculaMes('2027-08', []).vacias).toBe(6); // 1 de agosto de 2027 es domingo
    expect(dias).toHaveLength(31);
    expect(dias[10]).toMatchObject({ porPagar: 0, todoPagado: true });
    expect(dias[14]).toMatchObject({ porPagar: pesos(1180), cobras: pesos(11500), todoPagado: false });
  });

  it('abre en lo siguiente que pagas; si ya no hay pagos, en tu cobro; si no, hoy', () => {
    const sumado = [{ ...cobros[0], cobradas: ['2027-03-15'] }];
    const { dias } = cuadriculaMes('2027-03', eventosDelMes('2027-03', cargos, sumado));
    expect(diaInicial(dias, '2027-03-10')).toBe('2027-03-15');
    expect(diaInicial(dias, '2027-03-16')).toBe('2027-03-20');
    const solo = cuadriculaMes('2027-03', eventosDelMes('2027-03', [], sumado)).dias;
    expect(diaInicial(solo, '2027-03-16')).toBe('2027-03-30');
    expect(diaInicial(cuadriculaMes('2027-03', []).dias, '2027-03-16')).toBe('2027-03-16');
    expect(diaInicial(cuadriculaMes('2027-04', []).dias, '2027-03-16')).toBe('2027-04-01');
  });
});

describe('cobros ya sumados a tus cuentas', () => {
  const conCobro = (cobradas: string[]) => cuadriculaMes('2027-03', eventosDelMes('2027-03', cargos, [{ ...cobros[0], id: 'i1', cobradas }])).dias;
  it('marca el cobro que ya entró y deja pendiente el otro', () => {
    const d = conCobro(['2027-03-15']);
    expect(d[14].eventos[0]).toMatchObject({ tipo: 'cobro', id: 'i1', pagado: true });
    expect([d[14].porCobrar, d[29].porCobrar]).toEqual([false, true]);
    expect(d[14].todoPagado).toBe(false);
  });
  it('un cobro de estos días sin sumar abre primero; ya sumado, sigue el siguiente pago', () => {
    expect(diaInicial(conCobro([]), '2027-03-17')).toBe('2027-03-15');
    expect(diaInicial(conCobro(['2027-03-15']), '2027-03-17')).toBe('2027-03-20');
    expect(diaInicial(conCobro([]), '2027-03-19')).toBe('2027-03-20');
  });
});

describe('hitos en la barra de progreso', () => {
  // Debías 120,000 y hoy 76,800: llevas 36 %.
  const hitos = [
    { nombre: 'Auto', mes: '2028-01', saldo: 0 },
    { nombre: 'Tienda', mes: '2027-04', saldo: pesos(65338) },
    { nombre: 'Tarjeta', mes: '2027-09', saldo: pesos(31108) },
  ];
  it('cada deuda cae donde irá la barra cuando la termines', () => {
    const h = hitosEnBarra(0.36, pesos(76800), hitos, 640);
    expect(h.map((x) => x.nombres[0])).toEqual(['Tienda', 'Tarjeta', 'Auto']);
    expect(h[0].posicion).toBeCloseTo((120000 - 65338) / 120000, 4);
    expect(h[1].posicion).toBeCloseTo((120000 - 31108) / 120000, 4);
    expect(h[2].posicion).toBe(1);
    expect(h.every((x) => x.conNombre)).toBe(true);
  });
  it('si no caben los nombres, conserva el último y los que sí tienen espacio', () => {
    expect(hitosEnBarra(0.36, pesos(76800), hitos, 260).map((x) => x.conNombre)).toEqual([true, false, true]);
    expect(hitosEnBarra(0.36, 0, hitos, 640)).toEqual([]);
  });
  it('junta las que terminas el mismo mes', () => {
    const h = hitosEnBarra(0, pesos(100), [{ nombre: 'A', mes: '2027-01', saldo: 0 }, { nombre: 'B', mes: '2027-01', saldo: 0 }], 640);
    expect(h).toHaveLength(1);
    expect(h[0].nombres).toEqual(['A', 'B']);
  });
});
