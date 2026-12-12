// Pruebas de la base de datos local (sql.js en Node).
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { LocalDB, VERSION_ESQUEMA } from '@shared/db/localdb';
import { CATEGORIAS_INICIALES } from '@shared/db/esquema';
import { pesos } from '@shared/dinero';
import { aplicarGuardados, validarParametro } from '@shared/parametros';
import { mensualizar } from '@shared/frecuencias';

const require = createRequire(import.meta.url);
let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs({ wasmBinary: fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm')) as unknown as ArrayBuffer });
});

function nueva(inicial: Uint8Array | null = null) {
  const guardados: Uint8Array[] = [];
  const db = new LocalDB(SQL, inicial, (b) => void guardados.push(b));
  return { db, guardados };
}

describe('esquema y datos iniciales', () => {
  it('crea las tablas, el perfil, las categorías y los sobres iniciales', () => {
    const { db } = nueva();
    expect(db.versionEsquema()).toBe(VERSION_ESQUEMA);
    expect(db.listar('categorias')).toHaveLength(CATEGORIAS_INICIALES.length);
    expect(db.listar('sobres', { orden: 'orden' }).map((s) => s.tipo)).toEqual(['esenciales', 'obligaciones', 'deudas', 'emergencias', 'inversion', 'libre']);
    expect(db.listar('sobres', { donde: { intocable: false } }).map((s) => s.nombre)).toEqual(['Dinero libre']);
    expect(db.obtener('perfil', 'perfil')).toMatchObject({ estabilidadIngreso: 'estable', mesesFondoObjetivo: 3, diagnosticoCompleto: false });
  });

  it('agrega columnas nuevas a una base vieja sin perder datos', () => {
    const vieja = new SQL.Database();
    vieja.run('CREATE TABLE meta (clave TEXT PRIMARY KEY, valor TEXT)');
    vieja.run("INSERT INTO meta VALUES ('version_esquema', '1'), ('sembrada', '1')");
    vieja.run('CREATE TABLE deudas (id TEXT PRIMARY KEY, creado TEXT NOT NULL, actualizado TEXT NOT NULL, acreedor TEXT, tipo TEXT, saldo INTEGER, tasaAnual REAL, cobraIva INTEGER, pagoMinimo INTEGER, totalero INTEGER)');
    vieja.run("INSERT INTO deudas VALUES ('d1', '2026-01-01 00:00:00', '2026-01-01 00:00:00', 'Banco', 'tarjeta', 1000000, 0.6, 1, 50000, 0)");
    const { db } = nueva(vieja.export());
    const d = db.obtener('deudas', 'd1')!;
    expect(d.acreedor).toBe('Banco');
    expect(d.cobraIva).toBe(true);
    expect(d.diaCorte).toBeNull();
    // Columnas obligatorias nuevas: las filas viejas reciben el valor por defecto.
    expect(d.periodicidad).toBe('mensual');
    expect(d.interesesFijos).toBe(false);
    expect(d.ambito).toBe('personal');
    // Datos iniciales que no existían en esa versión (sobres) se agregan una vez.
    expect(db.listar('sobres')).toHaveLength(6);
    db.guardar('deudas', { id: 'd1', diaCorte: 15 });
    expect(db.obtener('deudas', 'd1')!.diaCorte).toBe(15);
  });

  it('rechaza datos de una versión más nueva', () => {
    const futura = new SQL.Database();
    futura.run('CREATE TABLE meta (clave TEXT PRIMARY KEY, valor TEXT)');
    futura.run(`INSERT INTO meta VALUES ('version_esquema', '${VERSION_ESQUEMA + 1}')`);
    expect(() => nueva(futura.export())).toThrow(/versión más nueva/);
  });
});

describe('validación al guardar', () => {
  it('guarda y lee con los tipos correctos', () => {
    const { db } = nueva();
    const c = db.guardar('cuentas', { nombre: 'Nómina', tipo: 'debito' });
    expect(c.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(c.saldoInicial).toBe(0);
    expect(c.esColchon).toBe(false);
    const d = db.guardar('deudas', { acreedor: 'Tarjeta oro', tipo: 'tarjeta', saldo: pesos(18000), tasaAnual: 0.72, pagoMinimo: pesos(900), cuentaId: c.id });
    expect(d).toMatchObject({ saldo: 1_800_000, tasaAnual: 0.72, cobraIva: true, totalero: false, cuentaId: c.id });
  });

  it('nunca acepta montos con decimales (centavos enteros)', () => {
    const { db } = nueva();
    expect(() => db.guardar('deudas', { acreedor: 'X', tipo: 'tarjeta', saldo: 100.5, tasaAnual: 0.5, pagoMinimo: 0 })).toThrow(/entero en centavos/);
  });

  it('valida opciones, obligatorios, rangos, fechas y referencias', () => {
    const { db } = nueva();
    expect(() => db.guardar('cuentas', { nombre: 'X', tipo: 'bitcoin' as never })).toThrow(/no permitido/);
    expect(() => db.guardar('cuentas', { tipo: 'debito' })).toThrow(/nombre: es obligatorio/);
    expect(() => db.guardar('deudas', { acreedor: 'X', tipo: 'tarjeta', saldo: 0, tasaAnual: 0.5, pagoMinimo: 0, diaCorte: 32 })).toThrow(/como máximo 31/);
    expect(() => db.guardar('movimientos', { fecha: '2026-02-30', monto: -100, cuentaId: 'x' })).toThrow(/fecha inválida/);
    expect(() => db.guardar('movimientos', { fecha: '2026-02-03', monto: -100, cuentaId: 'no-existe' })).toThrow(/no existe en cuentas/);
    expect(() => db.guardar('presupuestos', { periodo: '2026-13', monto: 0 })).toThrow(/periodo/);
    expect(() => db.guardar('cuentas', { nombre: 'X', tipo: 'debito', inventada: 1 } as never)).toThrow(/Columna desconocida/);
    expect(() => db.guardar('parametros', { id: 'no_existe', valor: 1 })).toThrow(/id inválido/);
    expect(() => db.guardar('fotosMensuales', { id: '2026-13', foto: {} })).toThrow(/id inválido/);
  });

  it('actualizar combina con lo existente y conserva la fecha de creación', () => {
    let t = 0;
    const db = new LocalDB(SQL, null, () => {}, () => `2026-12-12 10:00:0${t++ % 10}`);
    const g = db.guardar('gastosFijos', { nombre: 'Luz', categoria: 'servicios', monto: pesos(900), frecuencia: 'bimestral' });
    const g2 = db.guardar('gastosFijos', { id: g.id, monto: pesos(1000) });
    expect(g2).toMatchObject({ nombre: 'Luz', monto: 100_000, frecuencia: 'bimestral', creado: g.creado });
    expect(g2.actualizado).not.toBe(g.actualizado);
  });

  it('conserva el orden de captura aunque se guarden en el mismo instante', () => {
    const db = new LocalDB(SQL, null, () => {}, () => '2026-12-12 10:00:00');
    const nombres = ['Sueldo', 'Vales', 'Negocio', 'Comisiones', 'Ventas', 'Otro'];
    db.guardarVarios('ingresos', nombres.map((nombre) => ({ nombre, monto: 100 })));
    expect(db.listar('ingresos').map((i) => i.nombre)).toEqual(nombres);
    const reabierta = new LocalDB(SQL, db.exportar(), () => {});
    expect(reabierta.listar('ingresos').map((i) => i.nombre)).toEqual(nombres);
    const otra = new LocalDB(SQL, null, () => {});
    otra.restaurar(db.volcar());
    expect(otra.listar('ingresos').map((i) => i.nombre)).toEqual(nombres);
  });

  it('guardarVarios es todo o nada', () => {
    const { db } = nueva();
    expect(() => db.guardarVarios('cuentas', [{ nombre: 'A', tipo: 'debito' }, { nombre: '', tipo: 'debito' }])).toThrow();
    expect(db.contar('cuentas')).toBe(0);
  });

  it('no deja borrar algo que otros registros usan', () => {
    const { db } = nueva();
    const c = db.guardar('cuentas', { nombre: 'Nómina', tipo: 'debito' });
    const m = db.guardar('movimientos', { fecha: '2026-12-01', monto: -pesos(250), cuentaId: c.id });
    expect(() => db.borrar('cuentas', c.id)).toThrow(/1 registro\(s\) de movimientos/);
    db.borrar('movimientos', m.id);
    db.borrar('cuentas', c.id);
    expect(db.contar('cuentas')).toBe(0);
  });
});

describe('consultas', () => {
  it('filtra, ordena y limita', () => {
    const { db } = nueva();
    const c = db.guardar('cuentas', { nombre: 'Nómina', tipo: 'debito' });
    for (const [fecha, monto] of [['2026-11-28', -100], ['2026-12-02', -200], ['2026-12-15', 5000], ['2027-01-03', -300]] as const) db.guardar('movimientos', { fecha, monto, cuentaId: c.id });
    const dic = db.listar('movimientos', { rango: { columna: 'fecha', desde: '2026-12-01', hasta: '2026-12-31' }, orden: 'fecha', desc: true });
    expect(dic.map((m) => m.monto)).toEqual([5000, -200]);
    expect(db.listar('movimientos', { orden: 'monto', limite: 1 })[0].monto).toBe(-300);
    expect(db.listar('categorias', { donde: { tipo: 'INGRESO' } })).toHaveLength(3);
    expect(db.listar('categorias', { donde: { esencial: true } }).length).toBeGreaterThan(5);
    expect(() => db.listar('movimientos', { orden: 'monto; DROP TABLE cuentas' })).toThrow(/Columna desconocida/);
  });
});

describe('persistencia', () => {
  it('cada cambio se guarda y al reabrir los datos son los mismos', async () => {
    const { db, guardados } = nueva();
    db.guardar('ingresos', { nombre: 'Sueldo', monto: pesos(15000), frecuencia: 'quincenal', diasPago: [15, 30] });
    await db.esperarGuardado();
    const reabierta = nueva(guardados.at(-1)!).db;
    expect(reabierta.listar('ingresos')).toEqual(db.listar('ingresos'));
    expect(reabierta.listar('ingresos')[0].diasPago).toEqual([15, 30]);
  });

  it('informa si no se pudo guardar', async () => {
    const db = new LocalDB(SQL, null, () => {
      throw new Error('disco lleno');
    });
    db.guardar('cuentas', { nombre: 'A', tipo: 'efectivo' });
    await expect(db.esperarGuardado()).rejects.toThrow(/disco lleno/);
  });
});

describe('volcado, restauración y borrado', () => {
  it('restaurar reproduce exactamente los mismos datos', () => {
    const { db } = nueva();
    const c = db.guardar('cuentas', { nombre: 'Tarjeta', tipo: 'credito', limiteCredito: pesos(40000) });
    const d = db.guardar('deudas', { acreedor: 'Banco', tipo: 'tarjeta', saldo: pesos(12000), tasaAnual: 0.65, pagoMinimo: pesos(600), cuentaId: c.id });
    db.guardar('cuentas', { id: c.id, deudaId: d.id });
    db.guardar('parametros', { id: 'tasa_cetes_28', valor: 0.071, fechaDato: '2026-12-10', fuente: 'Banxico' });
    const v = db.volcar();
    const otra = nueva().db;
    otra.restaurar(JSON.parse(JSON.stringify(v)));
    expect(otra.volcar().tablas).toEqual(v.tablas);
  });

  it('un respaldo con referencias rotas no cambia nada', () => {
    const { db } = nueva();
    db.guardar('cuentas', { nombre: 'Previa', tipo: 'debito' });
    const malo = db.volcar();
    malo.tablas.movimientos = [{ id: 'm1', creado: '2026-01-01 00:00:00', actualizado: '2026-01-01 00:00:00', fecha: '2026-01-01', monto: -1, cuentaId: 'fantasma' }];
    expect(() => db.restaurar(malo)).toThrow(/incompleto/);
    expect(db.listar('cuentas')[0].nombre).toBe('Previa');
  });

  it('rechaza archivos que no son respaldos o traen tablas desconocidas', () => {
    const { db } = nueva();
    expect(() => db.restaurar({ formato: 'otro' } as never)).toThrow(/no es un respaldo/);
    expect(() => db.restaurar({ formato: 'finanzasos-datos', versionEsquema: 1, creado: '', tablas: { hackeo: [] } as never })).toThrow(/desconocida/);
  });

  it('los sobres borrados no vuelven solos al reabrir', async () => {
    const { db, guardados } = nueva();
    for (const s of db.listar('sobres')) db.borrar('sobres', s.id);
    await db.esperarGuardado();
    expect(nueva(guardados.at(-1)!).db.contar('sobres')).toBe(0);
  });

  it('valida prestaciones, deudas quincenales y objetivos', () => {
    const { db } = nueva();
    const i = db.guardar('ingresos', { nombre: 'Vales de despensa', categoria: 'prestacion', monto: pesos(1300), frecuencia: 'mensual', restringido: true, usoPermitido: 'esenciales' });
    expect(i).toMatchObject({ restringido: true, ambito: 'personal', tipo: 'fijo' });
    const d = db.guardar('deudas', { acreedor: 'Préstamo', tipo: 'prestamoPersonal', saldo: pesos(48000), tasaAnual: 0.4, pagoMinimo: pesos(1300), periodicidad: 'quincenal', diasPago: [15, 30], interesesFijos: true });
    expect(d).toMatchObject({ periodicidad: 'quincenal', diasPago: [15, 30], interesesFijos: true });
    expect(() => db.guardar('objetivos', { nombre: 'Auto', montoObjetivo: 0 })).toThrow(/al menos 1/);
    expect(db.guardar('objetivos', { nombre: 'Primeros $10,000 invertidos', tipo: 'inversion', montoObjetivo: pesos(10000) })).toMatchObject({ prioridad: 3, aportado: 0 });
    expect(() => db.guardar('movimientos', { fecha: '2026-12-01', monto: -1, cuentaId: db.guardar('cuentas', { nombre: 'X', tipo: 'debito' }).id, clase: 'regalo' as never })).toThrow(/no permitido/);
  });

  it('borrar todo deja la app como nueva', () => {
    const { db } = nueva();
    db.guardar('cuentas', { nombre: 'A', tipo: 'debito' });
    db.guardar('perfil', { id: 'perfil', diagnosticoCompleto: true });
    db.borrarTodo();
    expect(db.contar('cuentas')).toBe(0);
    expect(db.obtener('perfil', 'perfil')!.diagnosticoCompleto).toBe(false);
    expect(db.contar('categorias')).toBe(CATEGORIAS_INICIALES.length);
    expect(db.contar('sobres')).toBe(6);
  });
});

describe('parámetros guardados', () => {
  it('se combinan con los valores por defecto', () => {
    const p = aplicarGuardados([
      { id: 'tasa_cetes_28', valor: 0.071, fuente: 'Banxico, subasta 49', fechaDato: '2026-12-10', confirmado: true },
      { id: 'desconocido', valor: 1, fuente: null, fechaDato: null, confirmado: true },
    ]);
    expect(p.tasa_cetes_28).toMatchObject({ valor: 0.071, fuente: 'Banxico, subasta 49', actualizado: '2026-12-10', confirmado: true });
    expect(p.iva_intereses.confirmado).toBe(false);
  });
  it('se validan según su tipo', () => {
    expect(validarParametro('iva_intereses', 0.16)).toBeNull();
    expect(validarParametro('iva_intereses', -1)).not.toBeNull();
    expect(validarParametro('uma_diaria', 117.31)).not.toBeNull();
    expect(validarParametro('uma_diaria', 11731)).toBeNull();
  });
});

describe('frecuencias', () => {
  it('convierte a monto mensual', () => {
    expect(mensualizar(pesos(900), 'bimestral')).toBe(pesos(450));
    expect(mensualizar(pesos(7500), 'quincenal')).toBe(pesos(15000));
    expect(mensualizar(pesos(1000), 'semanal')).toBe(433333);
    expect(mensualizar(pesos(12000), 'anual')).toBe(pesos(1000));
  });
});
