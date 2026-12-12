// Respaldos cifrados y prueba de aceptación 8: restaurar reproduce exactamente el mismo diagnóstico.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { LocalDB } from '@shared/db/localdb';
import { cifrarRespaldo, descifrarRespaldo, esRespaldo, ITERACIONES } from '@shared/respaldo';
import { pesos } from '@shared/dinero';
import { calcularIndicadores, resumirGastosFijos } from '@shared/indicadores';
import { mensualizar } from '@shared/frecuencias';
import { aplicarGuardados, valores } from '@shared/parametros';
import { compararEstrategias } from '@shared/planDeudas';

const require = createRequire(import.meta.url);
let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs({ wasmBinary: fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm')) as unknown as ArrayBuffer });
});
const ITER_PRUEBA = 100_000; // más rápido en pruebas; la app usa 600,000

function conDatos() {
  let guardado: Uint8Array | null = null;
  const db = new LocalDB(SQL, null, (b) => void (guardado = b));
  db.guardar('ingresos', { nombre: 'Sueldo', monto: pesos(10000), frecuencia: 'quincenal' });
  for (const [nombre, categoria, monto, frecuencia] of [
    ['Renta', 'vivienda', 7000, 'mensual'],
    ['Celular', 'telecom', 450, 'mensual'],
    ['Internet', 'telecom', 550, 'mensual'],
    ['Luz', 'servicios', 900, 'bimestral'],
  ] as const) db.guardar('gastosFijos', { nombre, categoria, monto: pesos(monto), frecuencia });
  db.guardar('deudas', { acreedor: 'Tarjeta A', tipo: 'tarjeta', saldo: pesos(18000), tasaAnual: 0.72, cobraIva: true, pagoMinimo: pesos(900) });
  db.guardar('deudas', { acreedor: 'App', tipo: 'appPrestamos', saldo: pesos(6000), tasaAnual: 0.95, cobraIva: true, pagoMinimo: pesos(600) });
  db.guardar('parametros', { id: 'iva_intereses', valor: 0.16, fechaDato: '2026-12-12', confirmado: true });
  return { db, bytes: () => guardado! };
}

/** Un "diagnóstico" calculado solo a partir de la base. */
function diagnostico(db: LocalDB) {
  const v = valores(aplicarGuardados(db.listar('parametros')));
  const ingreso = db.listar('ingresos').reduce((a, i) => a + mensualizar(i.monto, i.frecuencia), 0);
  const fijos = resumirGastosFijos(db.listar('gastosFijos').map((g) => ({ nombre: g.nombre, categoria: g.categoria, mensual: mensualizar(g.monto, g.frecuencia) })));
  const deudas = db.listar('deudas').map((d) => ({ id: d.id, nombre: d.acreedor, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: d.pagoMinimo }));
  const pagos = deudas.reduce((a, d) => a + d.pagoMinimo, 0);
  return {
    indicadores: calcularIndicadores({ ingresoNeto: ingreso, vivienda: fijos.vivienda, gastosFijosTotales: fijos.total + pagos, pagosDeudaConsumo: pagos, pagosDeudaTotal: pagos, telecom: fijos.telecom }, v),
    plan: compararEstrategias(deudas, pesos(4000), { ivaIntereses: v.iva_intereses }),
  };
}

describe('respaldo cifrado', () => {
  it('usa 600,000 iteraciones por defecto', () => {
    expect(ITERACIONES).toBe(600_000);
  });

  it('cifra y descifra con la contraseña correcta', async () => {
    const { db } = conDatos();
    const bytes = await cifrarRespaldo(db.volcar(), 'mi contraseña segura', ITER_PRUEBA);
    expect(esRespaldo(bytes)).toBe(true);
    expect(new TextDecoder().decode(bytes)).not.toContain('Tarjeta A'); // nada legible
    const v = await descifrarRespaldo(bytes, 'mi contraseña segura');
    expect(v.tablas.deudas).toHaveLength(2);
  });

  it('rechaza contraseña incorrecta, archivos alterados y contraseñas cortas', async () => {
    const { db } = conDatos();
    const bytes = await cifrarRespaldo(db.volcar(), 'contraseña-1', ITER_PRUEBA);
    await expect(descifrarRespaldo(bytes, 'contraseña-2')).rejects.toThrow(/Contraseña incorrecta/);
    const alterado = bytes.slice();
    alterado[alterado.length - 5] ^= 1;
    await expect(descifrarRespaldo(alterado, 'contraseña-1')).rejects.toThrow(/Contraseña incorrecta o archivo dañado/);
    const cabecera = bytes.slice();
    cabecera[10] ^= 1; // cambia las iteraciones: la cabecera está autenticada
    await expect(descifrarRespaldo(cabecera, 'contraseña-1')).rejects.toThrow();
    await expect(descifrarRespaldo(new TextEncoder().encode('{"hola":1}'), 'x')).rejects.toThrow(/no es un respaldo/);
    await expect(cifrarRespaldo(db.volcar(), 'corta')).rejects.toThrow(/al menos 8/);
  });
});

describe('8. Persistencia y restauración', () => {
  it('los datos persisten al cerrar y reabrir', async () => {
    const { db, bytes } = conDatos();
    await db.esperarGuardado();
    const antes = diagnostico(db);
    db.cerrar();
    const reabierta = new LocalDB(SQL, bytes(), () => {});
    expect(diagnostico(reabierta)).toEqual(antes);
  });

  it('restaurar un respaldo reproduce exactamente el mismo diagnóstico', async () => {
    const { db } = conDatos();
    const antes = diagnostico(db);
    const archivo = await cifrarRespaldo(db.volcar(), 'respaldo-2026', ITER_PRUEBA);
    // Otra instalación (o la misma después de borrar todo) con datos distintos.
    const otra = new LocalDB(SQL, null, () => {});
    otra.guardar('deudas', { acreedor: 'Otra', tipo: 'tarjeta', saldo: pesos(1), tasaAnual: 0.1, pagoMinimo: 0 });
    otra.restaurar(await descifrarRespaldo(archivo, 'respaldo-2026'));
    expect(otra.volcar().tablas).toEqual(db.volcar().tablas);
    expect(diagnostico(otra)).toEqual(antes);
    expect(antes.indicadores.find((i) => i.id === 'vivienda')!.estado).toBe('alerta');
  });
});
