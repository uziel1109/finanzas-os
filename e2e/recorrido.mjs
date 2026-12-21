// Recorrido común para escritorio y web: inicio y parámetros.
import path from 'node:path';

/** Va a una sección con la barra lateral o, en pantallas angostas, con la barra inferior. */
export async function irA(page, id) {
  // Los datos de mercado viven dentro de "Tus datos".
  if (id === 'parametros') {
    await irA(page, 'datos');
    return page.click('[data-testid=ir-parametros]');
  }
  const lateral = page.locator(`[data-testid=nav-${id}]`);
  if (await lateral.isVisible()) return lateral.click();
  const tab = page.locator(`[data-testid=tab-${id}]`);
  if (await tab.isVisible()) return tab.click();
  // En iPad vertical, lo que no está en la barra inferior vive en "Más".
  await page.click('[data-testid=tab-mas]');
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
  await page.waitForSelector('[data-testid=escalera]', { timeout: 20000 });
  check((await page.locator('[aria-current=step]').textContent()).replace(/\u00ad/g, '').includes('Diagnóstico'), 'La etapa actual es Diagnóstico');
  check((await page.textContent('[data-testid=requisitos]')).includes('Completar el diagnóstico'), 'Muestra qué falta para pasar de etapa');
  check((await page.locator('[aria-label=Bloqueada]').count()) === 1, 'La etapa Invertir aparece bloqueada');
  check((await page.textContent('[data-testid=ir-diagnostico]')).includes('Comenzar mi diagnóstico'), 'Invita a comenzar el diagnóstico');
  check((await page.locator('[data-testid=ir-simulador]').count()) === 0, 'Ya no hay simulador de deudas');
  await shot('01-inicio');

  console.log('▶ Parámetros (desde Tus datos)');
  await irA(page, 'datos');
  check((await page.textContent('[data-testid=avisos-parametros]')).startsWith('7 '), 'Siete valores de mercado y fiscales por revisar');
  await irA(page, 'parametros');
  await page.waitForSelector('[data-testid=param-mercado]');
  check((await page.locator('.status', { hasText: 'Por confirmar' }).count()) === 7, 'Siete datos de mercado y fiscales por confirmar');
  await shot('03-parametros');

  check(errors.length === 0, `Sin errores en la consola${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  return failures;
}
