// Cuánto de tus deudas ya pagaste: líneas con créditos, deudas con saldo, liquidadas y tarjetas totaleras.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { avanceDeudas, saldoMasViejo } from '@shared/avance';

const h = (filaId: string, creado: string, resumen: string) => ({ tabla: 'deudas', filaId, accion: 'cambio', creado, resumen });

describe('avance de tus deudas', () => {
  it('toma el saldo más viejo del historial', () => {
    const hist = [h('t', '2026-12-10 10:00:00', 'Tarjeta · saldo: $19,000.00 → $0.00; liquidada: — → 2026-12-10'), h('t', '2026-12-01 09:00:00', 'Tarjeta · tasaAnual: 0.7 → 0.8')];
    expect(saldoMasViejo(hist, 't')).toBe(pesos(19000));
    expect(saldoMasViejo(hist, 'otra')).toBeNull();
  });

  it('suma líneas, deudas con saldo y liquidadas; las tarjetas totaleras no cuentan', () => {
    const deudas = [
      { id: 'linea', tipo: 'appPrestamos', saldo: pesos(800) },
      { id: 't', tipo: 'tarjeta', saldo: 0, liquidada: '2026-12-10' },
      { id: 'n', tipo: 'nomina', saldo: pesos(10000), saldoInicial: pesos(12000) },
      { id: 'tot', tipo: 'tarjeta', saldo: pesos(3000), totalero: true },
    ];
    const creditos = [
      { deudaId: 'linea', mensualidad: pesos(100), total: 12, siguiente: 5, faltaPagar: pesos(800) },
      { deudaId: 'linea', mensualidad: pesos(50), total: 4, siguiente: 2, faltaPagar: pesos(150), liquidado: '2026-12-01' },
    ];
    const hist = [h('t', '2026-12-10 10:00:00', 'Tarjeta · saldo: $19,000.00 → $0.00')];
    const a = avanceDeudas(deudas, creditos, hist);
    expect(a.original).toBe(pesos(1400 + 19000 + 12000));
    expect(a.actual).toBe(pesos(800 + 0 + 10000));
    expect(a.pagado).toBe(pesos(600 + 19000 + 2000));
    expect(a.fraccion).toBeCloseTo(21600 / 32400, 10);
    expect(a.bases.get('t')).toBe(pesos(19000));
    expect(a.bases.has('linea')).toBe(false);
  });

  it('sin deudas no hay porcentaje', () => {
    expect(avanceDeudas([], [], []).fraccion).toBeNull();
  });
});
