// Recorrido de las fases 1 a 3 sobre los datos del diagnóstico guiado (cifras inventadas):
// movimientos y transferencias, importación CSV con reglas, quincena, gastos fijos, patrimonio, inversiones,
// PIN e historial.
import path from 'node:path';
import { irA } from './recorrido.mjs';

const dd = (n) => String(n).padStart(2, '0');
const hoyDMY = () => {
  const d = new Date();
  return `${dd(d.getDate())}/${dd(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/**
 * @param io.abrirCsv (contenido, accion) => entrega el archivo al selector de archivos.
 * @param io.leerDescarga (accion) => texto del archivo que guarda la app.
 */
export async function diaADia(page, { shots, prefijo, abrirCsv, leerDescarga }) {
  let failures = 0;
  const errors = [];
  const onError = (e) => errors.push(e.message ?? e.text());
  page.on('pageerror', onError);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const check = (cond, msg) => {
    console.log(`  ${cond ? '✔' : '✘'} ${msg}`);
    if (!cond) failures++;
  };
  const shot = (name) => page.screenshot({ path: path.join(shots, `${prefijo}-${name}.png`) });
  const toast = async (texto) => page.waitForSelector(`[data-testid=toast]:has-text("${texto}")`, { timeout: 8000 }).then(() => true, () => false);
  const texto = async (sel) => ((await page.textContent(sel)) ?? '').trim();

  console.log('▶ Movimientos: registro rápido');
  await irA(page, 'movimientos');
  await page.waitForSelector('[data-testid=mov-monto]');
  check((await page.locator('.cuenta-saldo').first().textContent()).includes('$4,000.00'), 'El saldo de la cuenta de débito es el capturado: $4,000');
  await page.fill('[data-testid=mov-monto]', '250');
  await page.click('[data-testid="cat-Supermercado"]');
  await page.fill('[data-testid=mov-comercio]', 'OXXO CENTRO');
  await page.press('[data-testid=mov-comercio]', 'Enter');
  check(await toast('Gasto de $250.00 registrado'), 'Registra un gasto con monto, categoría y Enter');
  const espera = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  check(await espera(() => document.querySelector('.cuenta-saldo')?.textContent?.includes('$3,750.00')), 'El saldo baja a $3,750');
  check(await espera(() => document.querySelector('[data-testid=mes-gastos]')?.textContent === '$250.00'), 'Gastos del mes: $250');

  console.log('▶ Transferencia entre tus cuentas (prueba de aceptación 7)');
  await page.click('[data-testid=agregar-cuenta]');
  await page.fill('[data-testid=cuenta-nombre]', 'Ahorro E2E');
  await page.fill('[data-testid=cuenta-saldo]', '0');
  await page.click('[data-testid=cuenta-guardar]');
  await page.waitForSelector('[data-testid="saldo-Ahorro E2E"]');
  await page.click('[data-testid=modo-transferencia]');
  await page.fill('[data-testid=mov-monto]', '1,000');
  await page.selectOption('[data-testid=mov-destino]', { label: 'Ahorro E2E' });
  await page.click('[data-testid=mov-guardar]');
  check(await toast('Transferiste $1,000.00'), 'Registra la transferencia');
  check(await espera(() => document.querySelector('[data-testid="saldo-Ahorro E2E"]')?.textContent?.includes('$1,000.00')), 'La cuenta destino sube $1,000');
  check((await texto('[data-testid=mes-gastos]')) === '$250.00' && (await texto('[data-testid=mes-ingresos]')) === '$0.00', 'La transferencia no cuenta como gasto ni como ingreso');

  console.log('▶ Corregir una categoría enseña una regla');
  const fila = page.locator('[data-testid=movimiento]', { hasText: 'OXXO CENTRO' });
  await fila.locator('[data-testid=mov-recategorizar]').selectOption({ label: 'Café y antojos' });
  check(await toast('Aprendí'), 'Al corregir la categoría, la app aprende el comercio');
  await page.click('[data-testid=tab-mov-reglas]');
  await page.waitForSelector('[data-testid=reglas]', { timeout: 8000 }).catch(() => {});
  check((await texto('[data-testid=reglas]')).includes('oxxo'), 'La regla "oxxo" aparece en tus reglas');
  await shot('05-movimientos');

  console.log('▶ Importar un estado de cuenta en CSV');
  await page.click('[data-testid=tab-mov-importar]');
  const csv = `Fecha,Descripción,Cargo,Abono\n${hoyDMY()},OXXO NORTE 4411,45.00,\n${hoyDMY()},NOMINA EMPRESA,,9000.00\n`;
  await abrirCsv(csv, () => page.click('[data-testid=imp-abrir]'));
  await page.waitForSelector('[data-testid=imp-vista]');
  check((await texto('[data-testid=imp-vista]')).includes('Café y antojos'), 'La regla aprendida categoriza el renglón importado');
  await page.click('[data-testid=imp-confirmar]');
  check(await toast('Importaste 2 movimientos'), 'Importa 2 movimientos');
  await abrirCsv(csv, () => page.click('[data-testid=imp-abrir]'));
  await page.waitForSelector('[data-testid=imp-vista]');
  check((await page.locator('[data-testid=imp-vista] .chip', { hasText: 'Ya importado' }).count()) === 2 && (await page.isDisabled('[data-testid=imp-confirmar]')), 'Al reimportar el mismo archivo no se duplica nada');
  await page.click('text=Cancelar');
  await page.click('[data-testid=tab-mov-registrar]');
  const exportado = await leerDescarga(() => page.click('[data-testid=exportar-csv]'));
  check(exportado.startsWith('﻿Fecha,Cuenta') && exportado.includes('OXXO CENTRO'), 'Exporta tus movimientos a CSV');

  console.log('▶ Plan de la quincena');
  await irA(page, 'quincena');
  await page.waitForSelector('[data-testid=para-gastar]');
  const pasos = await page.locator('[data-testid=partida-check]').count();
  check(pasos >= 1, `El plan tiene ${pasos} pasos por marcar`);
  await page.locator('[data-testid=partida-check]').first().click();
  await page.waitForFunction(() => document.querySelector('[data-testid=avance-quincena]')?.textContent?.startsWith('1 de'));
  check(true, 'Marcar un paso se guarda');
  await shot('07-quincena');

  console.log('▶ Gastos fijos');
  await irA(page, 'fijos');
  await page.waitForSelector('[data-testid=ahorro-fijos]');
  check((await texto('[data-testid=semaforo-telecom]')).includes('Alerta'), 'Telecomunicaciones en alerta');
  await page.click('[data-testid="fijo-Celular"] summary');
  await page.fill('[data-testid="gb-plan-Celular"]', '30');
  await page.fill('[data-testid="gb-uso-Celular"]', '5');
  await page.click('[data-testid=ahorro-fijos]');
  await page.waitForSelector('[data-testid^="sug-gb-"]');
  check(true, 'Con los GB que usas sugiere un plan más chico');
  await page.click('[data-testid^="hecho-gb-"]');
  await page.fill('[data-testid^="nuevo-gb-"]', '300');
  await page.click('[data-testid^="confirmar-gb-"]');
  check(await toast('Liberaste $150.00 al mes'), 'Marcar como hecho actualiza el gasto y anota el recorte');
  await shot('08-fijos');

  console.log('▶ Patrimonio');
  await irA(page, 'patrimonio');
  await page.waitForSelector('[data-testid=patrimonio-neto]');
  check((await texto('[data-testid=patrimonio-neto]')).includes('$'), 'Muestra tu patrimonio neto');
  await page.click('[data-testid=guardar-mes]');
  check(await toast('Guardaste tu patrimonio'), 'Guarda el patrimonio del mes');
  check(await page.waitForSelector('[data-testid=guardar-mes]:has-text("Actualizar este mes")', { timeout: 8000 }).then(() => true, () => false), 'Ya guardado, ofrece actualizarlo');

  console.log('▶ Inversiones');
  await irA(page, 'inversiones');
  await page.waitForSelector('[data-testid=inversion-bloqueada]');
  check(await page.isVisible('[data-testid=costo-invertir]'), 'Bloqueadas en la etapa 1, con lo que cuesta invertir debiendo');
  await page.click('text=Quiero desbloquear bajo mi responsabilidad');
  await page.check('[data-testid=entiendo]');
  await page.click('[data-testid=desbloquear]');
  await page.waitForSelector('[data-testid=desbloqueo-manual]');
  for (const [p, o] of [[0, 3], [1, 2], [2, 1], [3, 2], [4, 2]]) await page.click(`[data-testid=p${p}-${o}]`);
  check((await texto('[data-testid=resultado-perfil]')).includes('Moderado'), 'El cuestionario da un perfil moderado');
  await page.click('[data-testid=guardar-perfil]');
  await page.click('[data-testid=tab-inv-portafolio]');
  await page.selectOption('[data-testid=inv-instrumento]', { label: 'Cetes' });
  await page.fill('[data-testid=inv-monto]', '5,000');
  await page.click('[data-testid=inv-agregar]');
  await page.waitForSelector('[data-testid=posicion]');
  check((await texto('[data-testid=total-invertido]')) === '$5,000.00', 'Registra una inversión de $5,000');
  await page.click('[data-testid=tab-inv-comparador]');
  await page.waitForSelector('[data-testid=comparador] tbody tr');
  check((await page.locator('[data-testid=comparador] tbody tr').count()) >= 10, 'El comparador muestra el catálogo de instrumentos');
  await page.click('[data-testid=tab-inv-ppr]');
  await page.fill('[data-testid=ppr-aporte]', '10,000');
  check((await texto('[data-testid=ppr-devolucion]')) === '$2,136.00', 'PPR: $10,000 deducibles × 21.36 % ≈ $2,136 de devolución');
  await shot('09-inversiones');

  console.log('▶ PIN e historial de cambios');
  await irA(page, 'datos');
  check(await page.waitForSelector('[data-testid=historial] li', { timeout: 8000 }).then(() => true, () => false), 'El historial de cambios registra lo que hiciste');
  await page.fill('[data-testid=pin-nuevo]', '2468');
  await page.fill('[data-testid=pin-repite]', '2468');
  await page.click('[data-testid=pin-guardar]');
  check(await toast('PIN activado'), 'Activa el PIN');
  await page.reload();
  await page.waitForSelector('[data-testid=bloqueo]', { timeout: 20000 });
  await page.fill('[data-testid=pin-entrada]', '1111');
  await page.click('[data-testid=pin-entrar]');
  check(await page.waitForSelector('text=PIN incorrecto', { timeout: 10000 }).then(() => true, () => false), 'Un PIN incorrecto no abre la app');
  await page.fill('[data-testid=pin-entrada]', '2468');
  await page.click('[data-testid=pin-entrar]');
  await page.waitForSelector('[data-testid=escalera]');
  check(true, 'Con el PIN correcto se abre');
  await irA(page, 'datos');
  await page.fill('[data-testid=pin-actual]', '2468');
  await page.click('text=Quitar PIN');
  check(await toast('PIN quitado'), 'Quita el PIN');
  await irA(page, 'inicio');

  page.off('pageerror', onError);
  check(errors.length === 0, `Sin errores en la consola${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  return failures;
}

/** Visita cada sección nueva (en iPad vertical, desde la hoja "Más") y verifica que abre sin errores. */
export async function visitarSecciones(page, { shots, prefijo }) {
  let failures = 0;
  const errors = [];
  const onError = (e) => errors.push(e.message);
  page.on('pageerror', onError);
  const secciones = ['movimientos', 'quincena', 'fijos', 'patrimonio', 'inversiones'];
  console.log('▶ Cada sección abre desde la navegación');
  const anchas = [];
  for (const s of [...secciones, 'inicio', 'diagnostico', 'deudas', 'parametros', 'datos']) {
    await irA(page, s);
    const ok = await page.waitForSelector('.page-head h1, [data-testid=escalera]', { timeout: 8000 }).then(() => true, () => false);
    if (!ok) {
      console.log(`  ✘ ${s} no abrió`);
      failures++;
    }
    await page.waitForTimeout(150);
    // Nada debe salirse del ancho de la pantalla (lo que se desliza a propósito vive en contenedores con scroll).
    const w = await page.evaluate(() => {
      const m = document.querySelector('.main');
      return { main: m.scrollWidth - m.clientWidth, doc: document.documentElement.scrollWidth - window.innerWidth };
    });
    if (w.main > 1 || w.doc > 1) anchas.push(`${s} (+${Math.max(w.main, w.doc)} px)`);
  }
  console.log(`  ${failures ? '✘' : '✔'} ${secciones.length + 5} secciones abren`);
  console.log(`  ${anchas.length ? '✘' : '✔'} Ninguna pantalla se sale del ancho${anchas.length ? `: ${anchas.join(', ')}` : ''}`);
  if (anchas.length) failures++;
  await irA(page, 'movimientos');
  await page.screenshot({ path: path.join(shots, `${prefijo}-05-movimientos.png`) });
  await page.click('[data-testid=tab-mas]');
  await page.waitForSelector('[data-testid=mas-patrimonio]');
  await page.waitForTimeout(500); // termina la animación de la hoja
  await page.screenshot({ path: path.join(shots, `${prefijo}-06-mas.png`) });
  await page.keyboard.press('Escape');
  await irA(page, 'inicio');
  page.off('pageerror', onError);
  const ok = errors.length === 0;
  console.log(`  ${ok ? '✔' : '✘'} Sin errores en la consola${ok ? '' : `: ${errors.join(' | ')}`}`);
  return failures + (ok ? 0 : 1);
}
