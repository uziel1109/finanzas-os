// Recorrido común para escritorio y web: inicio, simulador de deudas y parámetros.
import path from 'node:path';

/** Va a una sección: con el menú (arriba o, en el teléfono, abajo) o, si no está ahí, desde "Más". */
export async function irA(page, id) {
  for (const t of [`nav-${id}`, `tab-${id}`]) {
    const boton = page.locator(`[data-testid=${t}]`);
    if (await boton.isVisible()) return boton.click();
  }
  await irA(page, 'mas');
  await page.click(`[data-testid=mas-${id}]`);
}

export async function recorrido(page, { shots, prefijo }) {
  let failures = 0;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const check = (cond, msg) => {
    console.log(`  ${cond ? '✔' : '✘'} ${msg}`);
    if (!cond) failures++;
  };
  const shot = (name) => page.screenshot({ path: path.join(shots, `${prefijo}-${name}.png`) });

  console.log('▶ Inicio');
  await page.waitForSelector('[data-testid=inicio]', { timeout: 20000 });
  check((await page.textContent('[data-testid=ir-diagnostico]')).includes('Comenzar mi diagnóstico'), 'Invita a comenzar el diagnóstico');
  await shot('01-inicio');

  console.log('▶ Tu camino');
  await irA(page, 'camino');
  await page.waitForSelector('[data-testid=escalera]');
  check((await page.locator('[aria-current=step]').textContent()).replace(/\u00ad/g, '').includes('Diagnóstico'), 'La etapa actual es Diagnóstico');
  check((await page.textContent('[data-testid=requisitos]')).includes('Completar el diagnóstico'), 'Muestra qué falta para pasar de etapa');
  check((await page.locator('[aria-label=Bloqueada]').count()) === 1, 'La etapa Invertir aparece bloqueada');
  check((await page.textContent('[data-testid=avisos-parametros]')).startsWith('7 '), 'Siete valores de mercado y fiscales por revisar');
  await page.click('[data-testid=volver]');
  check(await page.waitForSelector('[data-testid=mas]', { timeout: 5000 }).then(() => true, () => false), 'El regreso lleva a "Más"');
  await irA(page, 'inicio');

  console.log('▶ Simulador de deudas (prueba de aceptación 3)');
  await page.click('[data-testid=ir-simulador]');
  await page.waitForSelector('[data-testid=plan-avalancha]');
  check((await page.textContent('[data-testid=costo-avalancha]')) === '$8,694.20', 'Avalancha: $8,694.20 de intereses');
  check((await page.textContent('[data-testid=costo-bolaDeNieve]')) === '$9,786.82', 'Bola de nieve: $9,786.82 de intereses');
  check((await page.textContent('[data-testid=meses-avalancha]')) === '10 meses', 'Avalancha: 10 meses');
  check((await page.textContent('[data-testid=diferencia]')).includes('$1,092.62'), 'Muestra la diferencia de $1,092.62');
  await page.waitForSelector('.recharts-line-curve');
  check((await page.locator('.recharts-line-curve').count()) === 2, 'La gráfica dibuja las dos estrategias');
  await shot('02-simulador');

  console.log('▶ Cambiar el presupuesto recalcula');
  await page.locator('[data-testid=presupuesto-slider]').fill('700000'); // en centavos
  check((await page.inputValue('[data-testid=presupuesto]')) === '7,000', 'El deslizador cambia el dinero mensual');
  await page.fill('[data-testid=presupuesto]', '6000');
  await page.waitForFunction(() => document.querySelector('[data-testid=costo-avalancha]')?.textContent !== '$8,694.20');
  const meses = Number((await page.textContent('[data-testid=meses-avalancha]')).split(' ')[0]);
  check(meses < 10, `Con $6,000 al mes se liquida antes (${meses} meses)`);
  await page.fill('[data-testid=presupuesto]', '1000');
  await page.waitForSelector('[role=alert]');
  check((await page.textContent('[role=alert]')).includes('no alcanza para los mínimos'), 'Avisa si el dinero no alcanza para los mínimos');

  console.log('▶ Vista de tabla');
  await page.fill('[data-testid=presupuesto]', '4000');
  await page.click('text=Ver tabla');
  check((await page.locator('[data-testid=tabla-saldos] tbody tr').count()) === 11, 'La tabla muestra hoy + 10 meses');

  console.log('▶ Parámetros');
  await irA(page, 'parametros');
  await page.waitForSelector('[data-testid=param-mercado]');
  check((await page.locator('.status', { hasText: 'Por confirmar' }).count()) === 7, 'Siete datos de mercado y fiscales por confirmar');
  await shot('03-parametros');

  check(errors.length === 0, `Sin errores en la consola${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  return failures;
}
