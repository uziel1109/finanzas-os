// Libertad financiera: capital necesario, acumulación con aportaciones que suben y tabla de interés compuesto.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { valorFuturo } from '@shared/inversion';
import { acumular, aportadoPorMes, capitalParaGanar, capitalParaIngreso, celdaInteres, gananciaMensual, mesBajoUmbral, mesesParaCapital, rachaAportando, RETIROS } from '@shared/libertad';

describe('libertad financiera', () => {
  it('capital = ingreso mensual × 12 ÷ tasa de retiro', () => {
    expect(capitalParaIngreso(pesos(15000), RETIROS.moderado)).toBe(pesos(4_500_000));
    expect(capitalParaIngreso(pesos(100000), RETIROS.conservador)).toBe(pesos(40_000_000));
    expect(capitalParaIngreso(pesos(5000), RETIROS.agresivo)).toBe(pesos(1_200_000));
    expect(() => capitalParaIngreso(pesos(1), 0)).toThrow();
  });

  it('sin aumento, acumular coincide con el valor futuro de siempre', () => {
    const p = acumular({ inicial: pesos(10000), aportacion: pesos(5000), tasaAnual: 0.08, aumentoAnual: 0 }, 120).at(-1)!;
    expect(p.capital).toBe(valorFuturo(pesos(5000), 0.08, 120, pesos(10000)));
    expect(p.aportado).toBe(pesos(10000 + 5000 * 120));
  });

  it('la aportación sube cada 12 meses', () => {
    const p = acumular({ inicial: 0, aportacion: pesos(1000), tasaAnual: 0, aumentoAnual: 0.1 }, 24);
    expect(p[12].aportado).toBe(pesos(12000));
    expect(p[24].aportado).toBe(pesos(12000 + 13200));
    expect(p[24].capital).toBe(pesos(25200));
  });

  it('con espera, lo invertido crece solo y las aportaciones empiezan después', () => {
    const p = acumular({ inicial: pesos(1000), aportacion: pesos(100), tasaAnual: 0, aumentoAnual: 0.5, espera: 6 }, 18);
    expect(p[6].aportado).toBe(pesos(1000));
    expect(p[7].aportado).toBe(pesos(1100));
    expect(p[18].aportado).toBe(pesos(1000 + 1200));
    const q = acumular({ inicial: pesos(1000), aportacion: pesos(100), tasaAnual: 0, aumentoAnual: 0.5, espera: 6 }, 19);
    expect(q[19].aportado - q[18].aportado).toBe(pesos(150));
  });

  it('meses para llegar a una meta', () => {
    expect(mesesParaCapital({ inicial: 0, aportacion: pesos(1000), tasaAnual: 0, aumentoAnual: 0 }, pesos(12000))).toBe(12);
    expect(mesesParaCapital({ inicial: pesos(50000), aportacion: 0, tasaAnual: 0, aumentoAnual: 0 }, pesos(10000))).toBe(0);
    expect(mesesParaCapital({ inicial: 0, aportacion: pesos(1), tasaAnual: 0, aumentoAnual: 0 }, pesos(1_000_000), 120)).toBeNull();
  });

  it('la celda separa lo aportado de lo que puso el interés', () => {
    const c = celdaInteres(pesos(5000), 0.08, 20);
    expect(c.aportado).toBe(pesos(5000 * 240));
    expect(c.capital).toBe(c.aportado + c.interes);
    expect(c.fraccionInteres).toBeGreaterThan(0.4);
    expect(c.fraccionInteres).toBeLessThan(0.6);
  });

  it('lo que gana tu dinero no es lo que puedes gastar para siempre', () => {
    // Un café de $60 al mes a 8 %: 60 × 12 ÷ 0.08 = $9,000.
    expect(capitalParaGanar(pesos(60), 0.08)).toBe(pesos(9000));
    expect(gananciaMensual(pesos(9000), 0.08)).toBe(pesos(60));
    // $100 mil al mes: a 12 % gana con $10 millones, pero para gastarlo sin que se acabe (4 %) necesitas $30 millones.
    expect(capitalParaGanar(pesos(100000), 0.12)).toBe(pesos(10_000_000));
    expect(capitalParaIngreso(pesos(100000), RETIROS.moderado)).toBe(pesos(30_000_000));
    expect(() => capitalParaGanar(pesos(1), 0)).toThrow();
  });

  it('lo que liberas al terminar tus deudas se suma a la aportación', () => {
    const p = acumular({ inicial: 0, aportacion: pesos(500), tasaAnual: 0, aumentoAnual: 0, extras: [{ mes: 4, monto: pesos(2000) }] }, 5);
    expect(p[3].aportado).toBe(pesos(1500));
    expect(p[5].aportado - p[4].aportado).toBe(pesos(2500));
    // Sin aportación propia y con espera: empiezas cuando terminas las deudas.
    const q = acumular({ inicial: 0, aportacion: 0, tasaAnual: 0, aumentoAnual: 0, espera: 3, extras: [{ mes: 3, monto: pesos(1000) }] }, 5);
    expect(q[3].aportado).toBe(0);
    expect(q[5].aportado).toBe(pesos(2000));
  });

  it('mes en que tus pagos de deuda bajan al 30 % de tu ingreso', () => {
    const ingreso = pesos(20000);
    expect(mesBajoUmbral([pesos(9000), pesos(7000), pesos(6000), pesos(2000)], ingreso, 0.3)).toBe(3);
    expect(mesBajoUmbral([pesos(5000)], ingreso, 0.3)).toBe(1);
    expect(mesBajoUmbral([pesos(9000)], ingreso, 0.3)).toBeNull();
    expect(mesBajoUmbral([pesos(1)], 0, 0.3)).toBeNull();
  });

  it('constancia: lo aportado por mes y los meses seguidos aportando', () => {
    const aportes = [
      { fecha: '2026-09-02', monto: pesos(500) },
      { fecha: '2026-10-15', monto: pesos(500) },
      { fecha: '2026-11-01', monto: pesos(300) },
      { fecha: '2026-11-20', monto: pesos(200) },
      { fecha: '2026-07-10', monto: pesos(500) },
      { fecha: '2026-11-25', monto: -pesos(100) },
    ];
    const m = aportadoPorMes(aportes, '2026-12', 4);
    expect(m.map((x) => x.mes)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']);
    expect(m.map((x) => x.monto)).toEqual([pesos(500), pesos(500), pesos(500), 0]);
    // Diciembre aún no aporta: cuenta septiembre, octubre y noviembre (julio no, se cortó en agosto).
    expect(rachaAportando(aportes, '2026-12')).toBe(3);
    expect(rachaAportando([...aportes, { fecha: '2026-12-01', monto: pesos(500) }], '2026-12')).toBe(4);
    expect(rachaAportando([], '2026-12')).toBe(0);
  });
});
