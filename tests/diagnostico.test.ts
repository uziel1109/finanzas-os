// Diagnóstico financiero: flujo, distribución, semáforo, hallazgos, plan con fechas y etapa.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { diagnosticar, msiVigentes, type EntradaDiagnostico } from '@shared/diagnostico';
import { sumarMeses } from '@shared/fechas';
import { valores } from '@shared/parametros';
import { simularDeuda } from '@shared/planDeudas';

const v = valores();

function base(cambios: Partial<EntradaDiagnostico> = {}): EntradaDiagnostico {
  return {
    mes: '2026-12',
    completo: true,
    mesesFondoObjetivo: 3,
    v,
    ingresos: [
      { nombre: 'Sueldo', monto: pesos(10000), frecuencia: 'quincenal', ambito: 'personal', restringido: false, activo: true },
      { nombre: 'Vales de despensa', monto: pesos(1300), frecuencia: 'mensual', ambito: 'personal', restringido: true, usoPermitido: 'esenciales', activo: true },
      { nombre: 'Ventas del negocio', monto: pesos(15000), frecuencia: 'mensual', ambito: 'negocio', restringido: false, activo: true },
    ],
    gastosFijos: [
      { nombre: 'Renta', categoria: 'vivienda', monto: pesos(7000), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true },
      { nombre: 'Celular', categoria: 'telecom', monto: pesos(450), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true },
      { nombre: 'Internet', categoria: 'telecom', monto: pesos(550), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true },
      { nombre: 'Streaming', categoria: 'telecom', monto: pesos(300), frecuencia: 'mensual', esencial: false, ambito: 'personal', activo: true },
      { nombre: 'Luz, agua y gas', categoria: 'servicios', monto: pesos(800), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true },
      { nombre: 'Transporte', categoria: 'transporte', monto: pesos(1500), frecuencia: 'mensual', esencial: true, ambito: 'personal', activo: true },
    ],
    estimaciones: [
      { nombre: 'Supermercado', tipo: 'necesario', montoMensual: pesos(3000) },
      { nombre: 'Comida fuera', tipo: 'deseo', montoMensual: pesos(1200) },
    ],
    deudas: [
      { id: 'oro', acreedor: 'Tarjeta oro', tipo: 'tarjeta', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false, pagoMinimo: pesos(2500), periodicidad: 'mensual', limiteCredito: pesos(40000), interesesFijos: false, totalero: false, atrasosRecientes: 0, saldoCreciente: false, ambito: 'personal' },
      { id: 'azul', acreedor: 'Tarjeta azul', tipo: 'tarjeta', saldo: pesos(5000), tasaAnual: 0.6, cobraIva: true, pagoMinimo: pesos(500), periodicidad: 'mensual', limiteCredito: pesos(20000), interesesFijos: false, totalero: true, atrasosRecientes: 0, saldoCreciente: false, ambito: 'personal' },
    ],
    msi: [],
    cuentas: [
      { nombre: 'Nómina', tipo: 'debito', saldo: pesos(4000), esColchon: false, restringida: false, ambito: 'personal' },
      { nombre: 'Vales', tipo: 'debito', saldo: pesos(1300), esColchon: false, restringida: true, ambito: 'personal' },
      { nombre: 'Negocio', tipo: 'debito', saldo: pesos(30000), esColchon: false, restringida: false, ambito: 'negocio' },
    ],
    ...cambios,
  };
}

describe('diagnóstico: flujo y distribución', () => {
  const d = diagnosticar(base());
  it('ingreso personal en efectivo sin negocio ni vales; los vales cubren gastos necesarios', () => {
    expect(d.ingresoNeto).toBe(pesos(20000));
    expect(d.prestaciones).toBe(pesos(1300));
    expect(d.valesAplicados).toBe(pesos(1300));
  });
  it('gastos por grupo; la tarjeta que se paga completa no es un pago de deuda', () => {
    expect(d.gastos).toEqual({ fijos: pesos(10600), necesarios: pesos(3000), deseos: pesos(1200), deudas: pesos(2500), total: pesos(17300) });
    expect(d.distribucion.map((x) => x.grupo)).toEqual(['fijos', 'necesarios', 'deseos', 'deudas']);
    expect(d.distribucion.reduce((a, x) => a + x.fraccion, 0)).toBeCloseTo(1, 10);
    expect(d.superavit).toBe(pesos(4000));
  });
  it('esenciales y dinero líquido (sin negocio ni vales)', () => {
    expect(d.esenciales).toBe(pesos(15800)); // fijos sin streaming + súper + pago de deuda
    expect(d.fondoLiquido).toBe(pesos(4000));
  });
});

describe('diagnóstico: semáforo (coincide con la prueba de aceptación 1)', () => {
  const ind = Object.fromEntries(diagnosticar(base()).indicadores.map((i) => [i.id, i]));
  it('vivienda, telecom, fijos y deuda', () => {
    expect([ind.vivienda.valor, ind.vivienda.estado]).toEqual([0.35, 'alerta']);
    expect([ind.telecom.valor, ind.telecom.estado]).toEqual([0.065, 'alerta']);
    expect([ind.gastosFijos.valor, ind.gastosFijos.estado]).toEqual([0.655, 'critico']);
    expect([ind.deudaConsumo.valor, ind.deudaConsumo.estado]).toEqual([0.125, 'sano']);
  });
  it('uso de tarjetas, ahorro y colchón', () => {
    expect(ind.usoTarjetas.estado).toBe('critico'); // 35,000 / 60,000
    expect(ind.tasaAhorro.estado).toBe('sano'); // 4,000 / 20,000
    expect(ind.colchon.estado).toBe('critico'); // 4,000 / 15,800
  });
});

describe('diagnóstico: los 5 hallazgos ordenados por impacto en pesos', () => {
  it('elige los más graves y los ordena por pesos; los que no se miden en pesos van al final', () => {
    const h = diagnosticar(base()).hallazgos;
    // "Recortar gustos" (leve) queda fuera: no tener colchón y usar 58 % de las tarjetas pesan más.
    expect(h.map((x) => x.id)).toEqual(['deuda-toxica', 'vivienda', 'telecom', 'tarjetas', 'colchon']);
    expect(h[0].impactoAnual).toBe(pesos(24000)); // 30,000 × 80 %
    expect(h[1].impactoAnual).toBe(pesos(12000)); // (7,000 − 6,000) × 12
    expect(h[2].impactoAnual).toBe(pesos(3600)); // (1,300 − 1,000) × 12
    expect(h[3].impactoAnual).toBeNull();
  });
  it('recortar gustos aparece cuando hay lugar', () => {
    const h = diagnosticar(base({ deudas: [], cuentas: [{ nombre: 'Ahorro', tipo: 'debito', saldo: pesos(60000), esColchon: true, restringida: false, ambito: 'personal' }] })).hallazgos;
    expect(h.map((x) => x.id)).toEqual(['vivienda', 'telecom', 'deseos']);
    expect(h[2].impactoAnual).toBe(pesos(2880)); // 1,200 × 20 % × 12
  });
  it('un déficit aparece primero', () => {
    const d = diagnosticar(base({ estimaciones: [{ nombre: 'Súper', tipo: 'necesario', montoMensual: pesos(12000) }] }));
    expect(d.superavit).toBe(pesos(-3800)); // 20,000 + 1,300 de vales − (10,600 + 12,000 + 2,500)
    expect(d.hallazgos[0].id).toBe('deficit');
    expect(d.plan[0].titulo).toContain('Cierra el déficit de $3,800');
    expect(d.plan.every((p) => p.mes === null)).toBe(true);
  });
});

describe('diagnóstico: plan de acción con fechas', () => {
  it('colchón de 1 mes → libre de deudas tóxicas → fondo completo → invertir', () => {
    const p = diagnosticar(base()).plan;
    // Colchón: faltan 11,800 con 4,000 al mes = 3 meses (enero a marzo de 2027).
    expect(p[0]).toMatchObject({ mes: '2027-03' });
    expect(p[0].titulo).toContain('$15,800');
    // Deuda: 30,000 al 80 % con 2,500 + 4,000 al mes.
    const m = simularDeuda({ id: 'oro', nombre: 'Tarjeta oro', saldo: pesos(30000), tasaAnual: 0.8, cobraIva: false }, pesos(6500), { ivaIntereses: v.iva_intereses }).meses!;
    expect(p[1]).toMatchObject({ titulo: 'Libre de deudas tóxicas', mes: sumarMeses('2027-01', 3 + m - 1) });
    // Fondo: (15,800 − 2,500) × 3 = 39,900; faltan 24,000 con 6,500 al mes = 4 meses.
    expect(p[2].titulo).toContain('$39,900');
    expect(p[2].mes).toBe(sumarMeses('2027-01', 3 + m + 4 - 1));
    expect(p[3].titulo).toBe('Empiezas a invertir $6,500 al mes');
    expect(p[3].mes).toBe(sumarMeses('2027-01', 3 + m + 4));
  });
  it('sin deudas caras: del colchón pasa directo al fondo', () => {
    const p = diagnosticar(base({ deudas: [] })).plan;
    // Sin pagos de deuda sobran 6,500 al mes.
    expect(p.map((x) => x.titulo)).toEqual(['Junta tu colchón de $13,300 (1 mes de gastos esenciales)', 'Fondo de emergencia completo: $39,900', 'Empiezas a invertir $6,500 al mes']);
  });
});

describe('diagnóstico: casos especiales', () => {
  it('la hipoteca cuenta como vivienda y deuda total, no como deuda de consumo', () => {
    const d = diagnosticar(base({ gastosFijos: [], deudas: [{ id: 'h', acreedor: 'Hipoteca', tipo: 'hipotecario', saldo: pesos(900000), tasaAnual: 0.11, cobraIva: false, pagoMinimo: pesos(8000), periodicidad: 'mensual', interesesFijos: false, totalero: false, atrasosRecientes: 0, saldoCreciente: false, ambito: 'personal' }] }));
    const ind = Object.fromEntries(d.indicadores.map((i) => [i.id, i]));
    expect(ind.vivienda.numerador).toBe(pesos(8000));
    expect(ind.deudaConsumo.numerador).toBe(0);
    expect(ind.deudaTotal.numerador).toBe(pesos(8000));
    expect(d.deudas[0].clase).toBe('manejable');
  });
  it('pagos quincenales se cuentan al mes y los MSI solo mientras están vigentes', () => {
    const msi = [
      { descripcion: 'Pantalla', mensualidad: pesos(500), totalMensualidades: 12, primerMes: '2026-06' },
      { descripcion: 'Celular', mensualidad: pesos(300), totalMensualidades: 6, primerMes: '2026-05' },
    ];
    expect(msiVigentes(msi, '2026-12').map((m) => m.descripcion)).toEqual(['Pantalla']);
    const d = diagnosticar(base({ msi, deudas: [{ ...base().deudas[0], pagoMinimo: pesos(1250), periodicidad: 'quincenal' }] }));
    expect(d.gastos.deudas).toBe(pesos(2500 + 500));
  });
  it('etapa 1 (falta el colchón) y foto del mes para el nivel sano', () => {
    const d = diagnosticar(base());
    expect(d.etapa.etapa).toBe(1);
    expect(d.etapa.requisitosSiguiente.find((r) => !r.cumple)!.texto).toContain('Colchón');
    expect(d.foto).toMatchObject({ mes: '2026-12', ingresoNeto: pesos(20000), pagosDeudaConsumo: pesos(2500), fondoLiquido: pesos(4000), atrasos: 0 });
    expect(diagnosticar(base({ completo: false })).etapa.etapa).toBe(0);
  });
  it('generar deuda nueva o tener atrasos aparece en hallazgos y bloquea el avance', () => {
    const d = diagnosticar(base({ deudas: [{ ...base().deudas[0], saldoCreciente: true, atrasosRecientes: 1 }], cuentas: [{ nombre: 'Ahorro', tipo: 'debito', saldo: pesos(20000), esColchon: true, restringida: false, ambito: 'personal' }] }));
    expect(d.hallazgos.map((h) => h.id)).toContain('creciente');
    expect(d.foto.atrasos).toBe(1);
    expect(d.etapa.etapa).toBe(1);
    expect(d.etapa.requisitosSiguiente.find((r) => !r.cumple)!.texto).toContain('deuda nueva');
  });
});

describe('tarjeta liquidada', () => {
  it('sigue contando en el uso de tarjetas como 0 % (no "sin datos")', () => {
    const tarjeta = { id: 't', acreedor: 'Tarjeta', tipo: 'tarjeta' as const, saldo: 0, tasaAnual: 0.8, cobraIva: true, pagoMinimo: 0, periodicidad: 'mensual' as const, limiteCredito: pesos(20000), interesesFijos: false, totalero: false, atrasosRecientes: 0, saldoCreciente: false, ambito: 'personal' as const };
    const ind = Object.fromEntries(diagnosticar(base({ deudas: [tarjeta] })).indicadores.map((i) => [i.id, i]));
    expect(ind.usoTarjetas.valor).toBe(0);
    expect(ind.usoTarjetas.estado).toBe('sano');
    expect(diagnosticar(base({ deudas: [tarjeta] })).deudas).toHaveLength(0);
  });
});
