// Fase 2 (fugas, importación, recurrentes, fondo, patrimonio, revisiones, historial) y Fase 3 (inversiones, Monte Carlo,
// metas, exportación, PIN y resumen para la IA). Cifras inventadas.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { pesos } from '@shared/dinero';
import { valores } from '@shared/parametros';
import { sumarDias } from '@shared/fechas';
import type { CategoriaM, MovimientoM } from '@shared/movimientos';
import { normalizarTexto, patronDe } from '@shared/comercios';
import { aprenderRegla, categorizar, convertirFilas, detectarFormatoFecha, leerFecha, leerImporte, parsearCsv, sugerirMapeo } from '@shared/importacion';
import { cargosDuplicados, detectarRecurrentes } from '@shared/recurrentes';
import { detectarFugas, inicioSemana, planRecorte, rachaRecorte } from '@shared/fugas';
import { planFondo } from '@shared/fondo';
import { calcularPatrimonio, interesesDelMes, seriePatrimonio } from '@shared/patrimonio';
import { informeMensual, revisionSemanal } from '@shared/revision';
import { compararConReferencias, deduccionPpr, evaluarPerfil, rebalanceo, rendimientoInstrumento, rendimientoPosicion } from '@shared/portafolio';
import { aportacionNecesaria, generador, probabilidadMeta, simularMonteCarlo } from '@shared/montecarlo';
import { valorFuturo } from '@shared/inversion';
import { movimientosACsv } from '@shared/exportar';
import { crearPin, pinValido, verificarPin } from '@shared/pin';
import { armarPeticion, armarResumen, SISTEMA_IA } from '@shared/ia/resumen';
import { LocalDB } from '@shared/db/localdb';
import { INSTRUMENTOS_INICIALES } from '@shared/db/esquema';

const v = valores();
const CATS: CategoriaM[] = [
  { id: 'sueldo', nombre: 'Sueldo', tipo: 'INGRESO' },
  { id: 'super', nombre: 'Supermercado', tipo: 'NECESIDAD' },
  { id: 'cafe', nombre: 'Café y antojos', tipo: 'DESEO' },
  { id: 'comida', nombre: 'Comida fuera y a domicilio', tipo: 'DESEO' },
  { id: 'com', nombre: 'Intereses y comisiones', tipo: 'DEUDA' },
  { id: 'str', nombre: 'Streaming y suscripciones', tipo: 'DESEO' },
];

describe('importación de CSV', () => {
  it('lee comillas, separador punto y coma y BOM', () => {
    const f = parsearCsv('﻿Fecha;Concepto;Importe\r\n05/11/2026;"OXXO; SUC 12";-45.50\r\n\r\n06/11/2026;"Dice ""hola""";1.234,56\n');
    expect(f).toEqual([['Fecha', 'Concepto', 'Importe'], ['05/11/2026', 'OXXO; SUC 12', '-45.50'], ['06/11/2026', 'Dice "hola"', '1.234,56']]);
  });

  it('montos en formatos de bancos mexicanos, sin decimales flotantes', () => {
    expect(leerImporte('$1,234.56')).toBe(123_456);
    expect(leerImporte('(1,234.56)')).toBe(-123_456);
    expect(leerImporte('1.234,5')).toBe(123_450);
    expect(leerImporte('250-')).toBe(-25_000);
    expect(leerImporte('MXN 0.10')).toBe(10);
    expect(leerImporte('abc')).toBeNull();
  });

  it('fechas: día/mes/año por defecto, detecta el orden y entiende meses en texto', () => {
    expect(detectarFormatoFecha(['03/04/2026', '13/04/2026'])).toBe('DMY');
    expect(detectarFormatoFecha(['04/13/2026'])).toBe('MDY');
    expect(detectarFormatoFecha(['2026-04-13'])).toBe('YMD');
    expect(leerFecha('05/11/26', 'DMY')).toBe('2026-11-05');
    expect(leerFecha('5-OCT-2026', 'DMY')).toBe('2026-10-05');
    expect(leerFecha('2026-02-30', 'YMD')).toBeNull();
    expect(leerFecha('2026-11-05T10:20:00', 'YMD')).toBe('2026-11-05');
  });

  it('mapeo sugerido con columnas de cargo y abono; huella estable que distingue compras iguales del mismo día', () => {
    const filas = parsearCsv('Fecha,Descripción,Cargo,Abono\n01/11/2026,STARBUCKS COYOACAN,65.00,\n01/11/2026,STARBUCKS COYOACAN,65.00,\n02/11/2026,NOMINA,,9000.00\n31/02/2026,MAL,1,');
    const m = sugerirMapeo(filas[0], filas.slice(1));
    expect(m).toMatchObject({ fecha: 'Fecha', descripcion: 'Descripción', cargo: 'Cargo', abono: 'Abono', monto: null, formatoFecha: 'DMY' });
    const r = convertirFilas(filas[0], filas.slice(1), m, 'cta');
    expect(r.movimientos.map((x) => x.monto)).toEqual([-6_500, -6_500, 900_000]);
    expect(r.movimientos[0].huella).not.toBe(r.movimientos[1].huella);
    expect(r.errores).toEqual([{ fila: 5, motivo: 'Fecha no reconocida: "31/02/2026"' }]);
    const otraVez = convertirFilas(filas[0], filas.slice(1), m, 'cta');
    expect(otraVez.movimientos.map((x) => x.huella)).toEqual(r.movimientos.map((x) => x.huella));
  });

  it('reglas de categoría que aprenden de tus correcciones', () => {
    expect(normalizarTexto('Café  Ñandú #1234')).toBe('cafe nandu');
    expect(patronDe('COMPRA POS STARBUCKS COYOACAN 4411')).toBe('starbucks');
    expect(patronDe('OXXO GUADALUPE')).toBe('oxxo');
    const primera = aprenderRegla('STARBUCKS COYOACAN', 'cafe', []);
    expect(primera).toEqual({ accion: 'nueva', regla: { patron: 'starbucks', categoriaId: 'cafe', prioridad: 1 } });
    expect(categorizar('starbucks reforma 55', [primera.regla])).toBe('cafe');
    expect(categorizar('UBEREATS', [{ patron: 'uber', categoriaId: 'transporte', prioridad: 0 }])).toBeNull();
    expect(aprenderRegla('Starbucks Polanco', 'comida', [primera.regla]).accion).toBe('actualizar');
    expect(categorizar('PAGO NETFLIX', [{ patron: 'netflix', categoriaId: 'a', prioridad: 0 }, { patron: 'pago netflix', categoriaId: 'b', prioridad: 0 }])).toBe('b');
  });
});

describe('recurrentes, cobros dobles y fugas', () => {
  const hoy = '2026-12-13';
  const movs: MovimientoM[] = [];
  for (let i = 0; i < 3; i++) movs.push({ id: `nf${i}`, fecha: sumarDias('2026-09-20', i * 30), monto: -pesos(299), cuentaId: 'tdc', comercio: 'NETFLIX.COM', categoriaId: 'str' });
  for (let i = 0; i < 20; i++) movs.push({ id: `c${i}`, fecha: sumarDias('2026-09-15', i * 4), monto: -pesos(58), cuentaId: 'deb', comercio: `CAFETERIA ${i}`, categoriaId: 'cafe' });
  for (let i = 0; i < 6; i++) movs.push({ id: `r${i}`, fecha: sumarDias('2026-09-16', i * 14), monto: -pesos(420), cuentaId: 'deb', comercio: `RESTAURANTE ${i % 3}`, categoriaId: 'comida' });
  movs.push({ id: 'i1', fecha: '2026-11-25', monto: -pesos(350), cuentaId: 'tdc', comercio: 'INTERESES', categoriaId: 'com' });
  movs.push({ id: 'd1', fecha: '2026-12-01', monto: -pesos(799), cuentaId: 'tdc', comercio: 'TIENDA ELECTRO', categoriaId: null });
  movs.push({ id: 'd2', fecha: '2026-12-02', monto: -pesos(799), cuentaId: 'tdc', comercio: 'TIENDA ELECTRO', categoriaId: null });
  movs.push(...[0, 1].map((i) => ({ id: `t${i}`, fecha: '2026-12-05', monto: i ? pesos(1_000) : -pesos(1_000), cuentaId: i ? 'ahorro' : 'deb', transferenciaId: 'tr', clase: 'transferencia' })));

  it('detecta la suscripción mensual y el cobro doble', () => {
    const rec = detectarRecurrentes(movs, hoy);
    const nf = rec.find((r) => r.clave === 'netflix')!;
    expect(nf).toMatchObject({ frecuencia: 'mensual', montoTipico: pesos(299), ocurrencias: 3, esSuscripcion: true, vigente: true, proxima: '2026-12-19' });
    const dup = cargosDuplicados(movs);
    expect(dup).toHaveLength(1);
    expect(dup[0].monto).toBe(pesos(799));
  });

  it('dinero recuperable: hormiga, gustos, comisiones; plan de recorte con las 3 que más liberan', () => {
    const r = detectarFugas({ movs, categorias: CATS, hoy, v, recurrentes: detectarRecurrentes(movs, hoy), duplicados: cargosDuplicados(movs) });
    const tipos = r.fugas.map((f) => f.tipo);
    expect(tipos).toEqual(expect.arrayContaining(['hormiga', 'gusto', 'comisiones', 'suscripcion', 'duplicado']));
    const hormiga = r.fugas.find((f) => f.tipo === 'hormiga')!;
    // 20 cafés de $58 en 90 días → $386.67 al mes; recorte de 20 %.
    expect(hormiga.mensual).toBe(38_667);
    expect(hormiga.recuperable).toBe(7_733);
    expect(r.fugas.find((f) => f.id === 'gusto-comida')!.mensual).toBe(84_000);
    expect(r.reclamable).toBe(pesos(799));
    expect(r.recuperableAnual).toBe(r.recuperableMensual * 12);
    expect(r.preliminar).toBe(false);
    const plan = planRecorte(r);
    expect(plan).toHaveLength(3);
    expect(plan.every((f) => f.recuperable > 0)).toBe(true);
  });

  it('racha: semanas seguidas dentro del límite', () => {
    expect(inicioSemana('2026-12-13')).toBe('2026-12-07');
    const cafe: MovimientoM[] = [
      { fecha: '2026-11-17', monto: -pesos(50), cuentaId: 'x', categoriaId: 'cafe' },
      { fecha: '2026-11-24', monto: -pesos(60), cuentaId: 'x', categoriaId: 'cafe' },
      { fecha: '2026-12-02', monto: -pesos(40), cuentaId: 'x', categoriaId: 'cafe' },
      { fecha: '2026-11-10', monto: -pesos(900), cuentaId: 'x', categoriaId: 'cafe' },
    ];
    const r = rachaRecorte({ origen: 'fuga:gusto-cafe', categoriaId: 'cafe', limiteMensual: pesos(300), desde: '2026-11' }, cafe, CATS, '2026-12-13', v.fuga_hormiga_max);
    expect(r.limiteSemanal).toBe(pesos(70));
    expect(r.semanas).toBe(3);
    expect(r.vaBien).toBe(true);
  });
});

describe('fondo, patrimonio y revisiones', () => {
  it('fondo de emergencia: meta, avance y fecha', () => {
    const f = planFondo({ esenciales: pesos(10_000), actual: pesos(12_000), mesesObjetivo: 3, aportacionMensual: pesos(3_000), estabilidad: 'variable', mes: '2026-12', v });
    expect(f).toMatchObject({ objetivo: pesos(30_000), falta: pesos(18_000), mesesParaMeta: 6, fechaMeta: '2027-06', recomendados: 6, fase: 'fondo', mesesCubiertos: 1.2 });
    expect(planFondo({ esenciales: pesos(10_000), actual: pesos(5_000), mesesObjetivo: 3, aportacionMensual: 0, estabilidad: 'estable', mes: '2026-12', v })).toMatchObject({ fase: 'colchon', mesesParaMeta: null });
  });

  it('patrimonio neto sin contar dos veces las tarjetas; intereses pagados vs ganados', () => {
    const p = calcularPatrimonio({
      cuentas: [{ nombre: 'Débito', tipo: 'debito', saldo: pesos(5_000) }, { nombre: 'TDC', tipo: 'credito', saldo: -pesos(8_000) }, { nombre: 'Negocio', tipo: 'debito', saldo: pesos(9_999), ambito: 'negocio' }],
      inversiones: [{ nombre: 'Cetes', valor: pesos(20_000), clase: 'liquidez' }, { nombre: 'PPR', valor: pesos(10_000), clase: 'retiro' }],
      deudas: [{ acreedor: 'TDC', saldo: pesos(8_000) }],
    });
    expect(p).toMatchObject({ liquidez: pesos(5_000), invertido: pesos(20_000), retiro: pesos(10_000), activos: pesos(35_000), pasivos: pesos(8_000), neto: pesos(27_000) });
    const i = interesesDelMes({ deudas: [{ saldo: pesos(10_000), tasaAnual: 0.6, cobraIva: true }], inversiones: [{ valor: pesos(12_000), tasaNeta: 0.06 }], ivaIntereses: 0.16 });
    expect(i).toEqual({ pagados: pesos(580), ganados: pesos(60) });
    expect(seriePatrimonio([{ mes: '2026-11', neto: 1, activos: 1, pasivos: 0 }], { mes: '2026-12', neto: 2, activos: 2, pasivos: 0 }).map((x) => x.mes)).toEqual(['2026-11', '2026-12']);
  });

  it('informe mensual con logros y focos de atención', () => {
    const movs: MovimientoM[] = [
      { fecha: '2026-11-15', monto: pesos(10_000), cuentaId: 'd', categoriaId: 'sueldo' },
      { fecha: '2026-11-16', monto: -pesos(1_200), cuentaId: 'd', categoriaId: 'comida' },
      { fecha: '2026-11-17', monto: -pesos(300), cuentaId: 'd' },
      { fecha: '2026-12-01', monto: -pesos(999), cuentaId: 'd', categoriaId: 'comida' },
    ];
    const anterior = informeMensual({ mes: '2026-10', movs: [], categorias: CATS, presupuesto: [], aviso: 0.8, deudaTotal: pesos(20_000), patrimonio: { neto: pesos(1_000), activos: pesos(21_000), pasivos: pesos(20_000) } });
    const inf = informeMensual({ mes: '2026-11', movs, categorias: CATS, presupuesto: [{ categoriaId: 'comida', concepto: null, monto: pesos(1_000) }], aviso: 0.8, deudaTotal: pesos(18_500), patrimonio: { neto: pesos(4_000), activos: pesos(22_500), pasivos: pesos(18_500) }, anterior });
    expect(inf).toMatchObject({ ingresos: pesos(10_000), gastos: pesos(1_500), ahorro: pesos(8_500), sinCategoria: 1 });
    expect(inf.excedidas).toEqual([{ nombre: 'Comida fuera y a domicilio', asignado: pesos(1_000), gastado: pesos(1_200) }]);
    expect(inf.cambios).toEqual({ gastos: pesos(1_500), deuda: -pesos(1_500), patrimonio: pesos(3_000) });
    expect(inf.logros.join(' ')).toContain('Tu deuda bajó $1,500');
    expect(inf.atencion.join(' ')).toContain('Comida fuera');
  });

  it('revisión semanal: toca cada 7 días', () => {
    const r = revisionSemanal({ hoy: '2026-12-13', ultimaRevision: '2026-12-01', ultimoMovimiento: '2026-12-12', sinCategoria: 2, lineasEnAviso: 0, partidasPendientes: 0, fechaSaldos: '2026-12-01' });
    expect(r.toca).toBe(true);
    expect(r.pasos.filter((p) => !p.hecho).map((p) => p.id)).toEqual(['categorizar']);
  });
});

describe('historial de cambios', () => {
  let SQL: SqlJsStatic;
  beforeAll(async () => {
    const require = createRequire(import.meta.url);
    SQL = await initSqlJs({ wasmBinary: fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm')) as unknown as ArrayBuffer });
  });

  it('anota altas, cambios (con antes y después) y bajas; no anota lo sembrado', () => {
    const db = new LocalDB(SQL, null, () => {});
    expect(db.listar('historial')).toHaveLength(0);
    expect(db.listar('instrumentos')).toHaveLength(INSTRUMENTOS_INICIALES.length);
    const g = db.guardar('gastosFijos', { nombre: 'Internet', categoria: 'telecom', monto: pesos(600) });
    db.guardar('gastosFijos', { id: g.id, monto: pesos(450) });
    db.guardar('gastosFijos', { id: g.id, monto: pesos(450) });
    db.borrar('gastosFijos', g.id);
    const h = db.listar('historial');
    expect(h.map((x) => x.accion)).toEqual(['alta', 'cambio', 'baja']);
    expect(h[1].resumen).toBe('Internet · monto: $600.00 → $450.00');
  });
});

describe('inversiones, Monte Carlo y metas', () => {
  it('perfil de inversionista: horizonte corto siempre conservador', () => {
    expect(evaluarPerfil([3, 3, 3, 3, 3]).perfil).toBe('agresivo');
    expect(evaluarPerfil([2, 2, 2, 1, 2]).perfil).toBe('moderado');
    expect(evaluarPerfil([0, 3, 3, 3, 3]).perfil).toBe('conservador');
    expect(() => evaluarPerfil([1, 2])).toThrow();
  });

  it('rendimiento real neto: comisión, ISR y Fisher', () => {
    const r = rendimientoInstrumento({ tasaAnual: 0.1, comisionAnual: 0.01, isr: 'ganancia10' }, v);
    expect(r.isr).toBeCloseTo(0.009, 10);
    expect(r.netoNominal).toBeCloseTo(0.081, 10);
    expect(r.real).toBeCloseTo(1.081 / 1.04 - 1, 10);
    expect(rendimientoInstrumento({ tasaAnual: 0.07, comisionAnual: 0, isr: 'retencion' }, v).netoNominal).toBeCloseTo(0.07 - v.isr_retencion_intereses, 10);
  });

  it('XIRR de una posición contra Cetes e inflación', () => {
    const tir = rendimientoPosicion([{ fecha: '2025-12-13', monto: pesos(10_000) }], pesos(11_000), '2026-12-13');
    expect(tir).toBeCloseTo(0.1, 6);
    expect(compararConReferencias(tir, v)).toMatchObject({ leGanaALaInflacion: true });
  });

  it('rebalanceo: avisa con más de 5 puntos de desviación', () => {
    const r = rebalanceo([{ clase: 'liquidez', valor: pesos(50_000) }, { clase: 'rentaFija', valor: pesos(40_000) }, { clase: 'rentaVariable', valor: pesos(10_000) }, { clase: 'retiro', valor: pesos(99_999) }], 'moderado', v.rebalanceo_umbral);
    expect(r.total).toBe(pesos(100_000));
    expect(r.necesita).toBe(true);
    expect(r.lineas.find((l) => l.clase === 'rentaVariable')!.ajuste).toBe(pesos(25_000));
    expect(rebalanceo([{ clase: 'liquidez', valor: pesos(10_000) }, { clase: 'rentaFija', valor: pesos(55_000) }, { clase: 'rentaVariable', valor: pesos(35_000) }], 'moderado', 0.05).necesita).toBe(false);
  });

  it('PPR: tope de 10 % del ingreso o 5 UMA anuales; devolución con tu tasa marginal', () => {
    const r = deduccionPpr({ aportacionAnual: pesos(30_000), ingresoAnual: pesos(240_000), umaDiaria: 11_731, tasaMarginal: 0.2 });
    expect(r).toMatchObject({ topeIngreso: pesos(24_000), tope: pesos(24_000), deducible: pesos(24_000), excedente: pesos(6_000), devolucion: pesos(4_800) });
    expect(deduccionPpr({ aportacionAnual: pesos(500_000), ingresoAnual: pesos(5_000_000), umaDiaria: 11_731, tasaMarginal: 0.3 }).tope).toBe(11_731 * 365 * 5);
  });

  it('Monte Carlo con semilla: reproducible, ordenado y sin volatilidad igual a la proyección fija', () => {
    const e = { inicial: pesos(10_000), aportacion: pesos(2_000), frecuencia: 'mensual' as const, meses: 60, tasaAnual: 0.08, volatilidad: 0.15, inflacion: 0.04, trayectorias: 500, semilla: 7 };
    const a = simularMonteCarlo(e);
    const b = simularMonteCarlo(e);
    expect(a.puntos).toEqual(b.puntos);
    const fin = a.puntos.at(-1)!;
    expect(fin.p10).toBeLessThan(fin.p50);
    expect(fin.p50).toBeLessThan(fin.p90);
    expect(fin.aportado).toBe(pesos(10_000 + 2_000 * 60));
    const fijo = simularMonteCarlo({ ...e, volatilidad: 0, trayectorias: 3 }).puntos.at(-1)!;
    expect(Math.abs(fijo.p50 - valorFuturo(pesos(2_000), Math.pow(1.08, 1 / 12) * 12 - 12, 60, pesos(10_000)))).toBeLessThan(100);
    expect(probabilidadMeta(a.finales, 0)).toBe(1);
    const r = generador(1);
    expect(r()).toBe(generador(1)());
  });

  it('aportación necesaria para una meta', () => {
    expect(aportacionNecesaria(pesos(12_000), 0, 12, 0)).toBe(pesos(1_000));
    expect(aportacionNecesaria(pesos(1_000), pesos(2_000), 12, 0.05)).toBe(0);
    const ap = aportacionNecesaria(pesos(100_000), pesos(10_000), 36, 0.08);
    const i = Math.pow(1.08, 1 / 12) - 1;
    let s = pesos(10_000);
    for (let m = 0; m < 36; m++) s = s * (1 + i) + ap;
    expect(s).toBeGreaterThanOrEqual(pesos(100_000));
    expect(s - pesos(100_000)).toBeLessThan(100);
  });
});

describe('exportación, PIN e IA', () => {
  it('CSV con BOM, centavos exactos y protegido contra fórmulas', () => {
    const csv = movimientosACsv([{ fecha: '2026-11-02', monto: -123_405, cuentaId: 'c', categoriaId: 'cafe', comercio: '=HYPERLINK("x")', nota: 'con, coma' }], new Map([['c', 'Débito']]), new Map([['cafe', 'Café']]));
    expect(csv.startsWith('﻿Fecha,Cuenta')).toBe(true);
    expect(csv).toContain('2026-11-02,Débito,Café,"\'=HYPERLINK(""x"")","con, coma",-1234.05,gasto,personal');
  });

  it('PIN: guarda solo la huella y la verifica', async () => {
    expect(pinValido('12a4')).toBe(false);
    const p = await crearPin('2468');
    expect(p.hash).not.toContain('2468');
    expect(await verificarPin('2468', p.hash, p.sal)).toBe(true);
    expect(await verificarPin('2469', p.hash, p.sal)).toBe(false);
  }, 20_000);

  it('resumen para la IA: agregado y redondeado por defecto, sin nombres de acreedores', () => {
    const datos = {
      etapa: 2, nombreEtapa: 'Saldar deudas', ingresoMensual: 1_843_299, prestaciones: 0, gastos: { fijos: 900_000, necesarios: 300_000, deudas: 200_000, deseos: 150_000 }, superavit: 293_299, esenciales: 1_200_000, fondoLiquido: 600_000,
      deudas: [{ acreedor: 'Banco Ejemplo', tipo: 'tarjeta', saldo: 2_345_678, costoAnual: 0.81234, clase: 'toxica', pagoMensual: 150_000 }], indicadores: [], gastoMesPorCategoria: [{ categoria: 'Café', monto: 12_345 }],
    };
    const r = armarResumen(datos, false);
    const texto = JSON.stringify(r);
    expect(texto).not.toContain('Banco Ejemplo');
    expect(texto).not.toContain('Café');
    expect(r.ingresoMensual).toBe(18_400);
    expect(r.deudas[0]).toMatchObject({ deuda: 'Deuda 1', saldo: 23_500, costoRealAnual: '81.2 %' });
    expect(JSON.stringify(armarResumen(datos, true))).toContain('Banco Ejemplo');
    const p = armarPeticion('¿Qué pago primero?', r);
    expect(p).toMatchObject({ modelo: 'claude-opus-5-5', sistema: SISTEMA_IA });
    expect(p.mensaje).toContain('Mi pregunta: ¿Qué pago primero?');
  });
});
