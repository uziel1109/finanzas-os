// Libertad financiera: capital necesario, acumulación con aportaciones que suben y tabla de interés compuesto.
import { describe, expect, it } from 'vitest';
import { pesos } from '@shared/dinero';
import { valorFuturo } from '@shared/inversion';
import { acumular, capitalParaIngreso, celdaInteres, mesesParaCapital, RETIROS } from '@shared/libertad';

describe('libertad financiera', () => {
  it('capital = ingreso mensual × 12 ÷ tasa de retiro', () => {
    expect(capitalParaIngreso(pesos(17500), RETIROS.moderado)).toBe(pesos(5_250_000));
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
});
