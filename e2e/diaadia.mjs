// Recorrido de las fases 1 a 3 sobre los datos del diagnóstico guiado (cifras inventadas):
// movimientos y transferencias, importación CSV con reglas, presupuesto, quincena, gastos fijos, fugas, revisión,
// fondo, patrimonio, inversiones, metas, simulador de inversión, asistente con IA (sin clave), PIN e historial.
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

  console.log('▶ Presupuesto base cero');
  await irA(page, 'presupuesto');
  await page.click('[data-testid=proponer-presupuesto]');
  await page.waitForSelector('[data-testid=linea-prioridad]');
  check((await texto('[data-testid=linea-prioridad]')).includes('Colchón'), 'La primera línea es la prioridad de la etapa 1: tu colchón');
  check((await texto('[data-testid=por-asignar]')) === '$0.00', 'La propuesta asigna cada peso: $0 por asignar');
  const monto = page.locator('[data-testid=linea-Supermercado] [data-testid=monto-linea]');
  await monto.fill('2,500');
  await monto.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-testid=por-asignar]')?.textContent === '$500.00');
  check(true, 'Al bajar una línea, quedan $500 por asignar');
  await page.click('[data-testid=asignar-resto]');
  await page.waitForFunction(() => document.querySelector('[data-testid=por-asignar]')?.textContent === '$0.00');
  check(true, 'Lo que sobra se manda a la prioridad');
  check(await page.isVisible('text=Gastaste en categorías sin presupuesto'), 'Avisa de gastos en categorías sin presupuesto');
  await shot('06-presupuesto');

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

  console.log('▶ Dinero recuperable');
  await irA(page, 'fugas');
  await page.waitForSelector('[data-testid=recuperable]');
  check((await texto('[data-testid=recuperable]')).includes('$59.00'), 'Recorte sugerido en café y antojos: $59 al mes');
  await page.locator('[data-testid^="aceptar-gusto-"]').first().click();
  await page.waitForSelector('[data-testid=racha]');
  check(true, 'Aceptar un recorte arranca su racha semanal');

  console.log('▶ Revisión y cierre de mes');
  await irA(page, 'revision');
  await page.waitForSelector('[data-testid=revision-semanal]');
  await page.click('[data-testid=revision-hecha]');
  check(await toast('Revisión semanal hecha'), 'Marca la revisión semanal');
  await page.click('[data-testid=tab-rev-cierre]');
  await page.click('[data-testid=cerrar-mes]');
  check(await toast('Cerraste'), 'Cierra el mes y guarda el informe');
  await page.click('[data-testid=tab-rev-informes]');
  check(await page.waitForSelector('[data-testid=informe]', { timeout: 8000 }).then(() => true, () => false), 'El informe cerrado aparece en Informes');

  console.log('▶ Fondo de emergencia y patrimonio');
  await irA(page, 'fondo');
  await page.waitForSelector('[data-testid=fondo-meses]');
  const falta3 = await texto('[data-testid=fondo-falta]');
  await page.click('[data-testid=fondo-6]');
  await page.waitForFunction((f) => document.querySelector('[data-testid=fondo-falta]')?.textContent !== f, falta3);
  check(true, 'Cambiar a 6 meses recalcula lo que falta');
  await irA(page, 'patrimonio');
  await page.waitForSelector('[data-testid=patrimonio-neto]');
  check((await texto('[data-testid=patrimonio-neto]')).includes('$'), 'Muestra tu patrimonio neto');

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

  console.log('▶ Metas y simulador de inversión');
  await irA(page, 'metas');
  await page.click('[data-testid=nueva-meta]');
  await page.fill('[data-testid=meta-nombre]', 'Viaje');
  await page.fill('[data-testid=meta-monto]', '12,000');
  await page.click('[data-testid=meta-guardar]');
  await page.waitForSelector('[data-testid="meta-Viaje"] [data-testid=meta-probabilidad]');
  check((await texto('[data-testid="meta-Viaje"] [data-testid=meta-necesaria]')).startsWith('$'), 'Calcula la aportación mensual y la probabilidad de llegar');
  await irA(page, 'simInversion');
  await page.waitForSelector('[data-testid=si-grafica] .recharts-area-area');
  const m60 = await texto('[data-testid=si-mediana]');
  await page.click('[data-testid=si-plazo-120]');
  await page.waitForFunction((m) => document.querySelector('[data-testid=si-mediana]')?.textContent !== m, m60);
  await page.fill('[data-testid=si-meta]', '100,000');
  check((await texto('[data-testid=si-probabilidad]')).endsWith('%'), 'Monte Carlo: rango probable y probabilidad de llegar a la meta');
  await shot('10-simulador-inversion');

  console.log('▶ Asistente con IA (sin clave: no se conecta a nada)');
  await irA(page, 'asistente');
  await page.waitForSelector('[data-testid=ia-configurar]');
  check(await page.isDisabled('[data-testid=ia-guardar-clave]'), 'Pide tu clave y tu aceptación antes de activarse');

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
  const secciones = ['movimientos', 'presupuesto', 'quincena', 'fijos', 'fugas', 'revision', 'fondo', 'patrimonio', 'inversiones', 'libertad', 'metas', 'simInversion', 'asistente'];
  console.log('▶ Cada sección abre desde la navegación');
  const anchas = [];
  for (const s of [...secciones, 'inicio', 'diagnostico', 'deudas', 'simulador', 'parametros', 'datos']) {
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
  console.log(`  ${failures ? '✘' : '✔'} ${secciones.length + 6} secciones abren`);
  console.log(`  ${anchas.length ? '✘' : '✔'} Ninguna pantalla se sale del ancho${anchas.length ? `: ${anchas.join(', ')}` : ''}`);
  if (anchas.length) failures++;
  await irA(page, 'movimientos');
  await page.screenshot({ path: path.join(shots, `${prefijo}-05-movimientos.png`) });
  await page.click('[data-testid=tab-mas]');
  await page.waitForSelector('[data-testid=mas-presupuesto]');
  await page.waitForTimeout(500); // termina la animación de la hoja
  await page.screenshot({ path: path.join(shots, `${prefijo}-06-mas.png`) });
  await page.keyboard.press('Escape');
  await irA(page, 'inicio');
  page.off('pageerror', onError);
  const ok = errors.length === 0;
  console.log(`  ${ok ? '✔' : '✘'} Sin errores en la consola${ok ? '' : `: ${errors.join(' | ')}`}`);
  return failures + (ok ? 0 : 1);
}
