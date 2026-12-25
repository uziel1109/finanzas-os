// Diagnóstico guiado de punta a punta: llena el asistente con los números de la prueba de aceptación 1
// (más vales de despensa) y verifica el reporte, el Inicio con dinero libre y la edición.
import path from 'node:path';
import { irA } from './recorrido.mjs';
import { verificador } from './datos.mjs';

export async function diagnosticoGuiado(page, { shots, prefijo }) {
  const { check, fallas } = verificador();
  const shot = (n) => shots && page.screenshot({ path: path.join(shots, `${prefijo}-${n}.png`) });
  const sig = () => page.click('[data-testid=paso-siguiente]');

  console.log('▶ Diagnóstico guiado');
  await irA(page, 'diagnostico');
  await page.waitForSelector('[data-testid=paso-bienvenida][aria-current=step]');
  await shot('10-dx-bienvenida');
  await sig();

  // Ingresos: sueldo quincenal de $10,000 (días 15 y 30) y vales de $1,300 al mes.
  await page.waitForSelector('[data-testid=ingreso-monto-0]');
  await page.fill('[data-testid=ingreso-monto-0]', '10,000');
  await page.click('[data-testid=agregar-ingreso-prestacion]');
  await page.fill('[data-testid=ingreso-monto-1]', '1,300');
  check((await page.textContent('[data-testid=total-ingresos]')) === '$20,000.00', 'Ingresos: $20,000 al mes en efectivo (quincenal × 2)');
  await shot('11-dx-ingresos');
  await sig();

  // Gastos fijos (orden del catálogo): renta, luz bimestral, celular, internet, streaming, transporte.
  await page.waitForSelector('[data-testid=fijo-switch-0]');
  for (const [i, monto] of [[0, '7,000'], [2, '1,600'], [5, '450'], [6, '550'], [8, '300'], [9, '1,500']]) {
    await page.click(`[data-testid=fijo-switch-${i}]`);
    await page.fill(`[data-testid=fijo-monto-${i}]`, monto);
  }
  check((await page.textContent('[data-testid=total-fijos]')) === '$10,600.00', 'Gastos fijos: $10,600 al mes (la luz bimestral cuenta la mitad)');
  await shot('12-dx-fijos');
  await sig();

  // Variables: súper $3,000 (necesario) y comida fuera $1,200 (gusto).
  await page.waitForSelector('[data-testid=variable-monto-0]');
  await page.fill('[data-testid=variable-monto-0]', '3,000');
  await page.fill('[data-testid=variable-monto-3]', '1,200');
  check((await page.textContent('[data-testid=total-gustos]')) === '$1,200.00', 'Gustos: $1,200 al mes');
  await sig();

  // Deudas: tarjeta de $30,000 al 80 % sin IVA, mínimo $2,500, límite $40,000.
  await page.waitForSelector('[data-testid=agregar-deuda-tarjeta]');
  await page.click('[data-testid=agregar-deuda-tarjeta]');
  await page.fill('[data-testid=deuda-saldo-0]', '30,000');
  await page.fill('[data-testid=deuda-tasa-0]', '80');
  await page.fill('[data-testid=deuda-pago-0]', '2,500');
  await page.fill('[data-testid=deuda-limite-0]', '40,000');
  await page.locator('[data-testid=deuda-dx-0]').getByRole('switch', { name: 'Cobra IVA sobre intereses' }).click();
  check((await page.locator('[data-testid=deuda-dx-0] .chip').first().textContent()).includes('Tóxica'), 'La tarjeta al 80 % se marca como tóxica');
  await shot('13-dx-deudas');
  await sig();

  // Dinero: $4,000 en débito y $1,300 en vales.
  await page.waitForSelector('[data-testid=cuenta-saldo-0]');
  await page.fill('[data-testid=cuenta-saldo-0]', '4,000');
  const filasCuentas = await page.locator('[data-testid^=cuenta-saldo-]').count();
  await page.fill(`[data-testid=cuenta-saldo-${filasCuentas - 1}]`, '1,300');
  check((await page.textContent('[data-testid=total-dinero]')) === '$4,000.00', 'Dinero disponible sin contar los vales: $4,000');
  await page.click('[data-testid=ver-diagnostico]');

  // Reporte
  await page.waitForSelector('[data-testid=dx-flujo]', { timeout: 15000 });
  check((await page.textContent('[data-testid=dx-flujo]')) === 'Te sobran $4,000.00', 'Flujo: te sobran $4,000 (20,000 + 1,300 de vales − 17,300)');
  check((await page.textContent('[data-testid=dx-gastos]')) === '$17,300.00', 'Gastos y pagos: $17,300');
  const ind = async (id) => page.textContent(`[data-testid=ind-${id}]`);
  check((await ind('vivienda')).includes('35.0 %') && (await ind('vivienda')).includes('Alerta'), 'Vivienda 35.0 %: alerta');
  check((await ind('telecom')).includes('6.5 %') && (await ind('telecom')).includes('Alerta'), 'Telecomunicaciones 6.5 %: alerta');
  check((await ind('gastosFijos')).includes('65.5 %') && (await ind('gastosFijos')).includes('Crítico'), 'Gastos fijos 65.5 %: crítico');
  check((await ind('deudaConsumo')).includes('12.5 %') && (await ind('deudaConsumo')).includes('Sano'), 'Pagos de deuda 12.5 %: sano');
  check((await page.locator('[data-testid=hallazgos] li').first().getAttribute('data-testid')) === 'hallazgo-deuda-toxica', 'El hallazgo de más impacto es la deuda tóxica');
  check((await page.locator('[data-testid=hallazgos] li').count()) === 5, 'Muestra 5 hallazgos');
  check((await page.textContent('[data-testid=plan-accion]')).includes('Libre de deudas tóxicas'), 'El plan incluye la fecha para quedar libre de deudas tóxicas');
  check((await page.textContent('[data-testid=dx-etapa]')).includes('Etapa 1'), 'Pasas a la etapa 1: Estabilizar');
  await shot('14-dx-reporte');

  console.log('▶ Inicio con el diagnóstico');
  await irA(page, 'inicio');
  await page.waitForSelector('[data-testid=calendario]');
  const debes = await page.textContent('[data-testid=inicio-debes]');
  check(/Debes\$[\d,]+Pagas \$6,500 al mes/.test(debes), `Inicio dice cuánto debes y cuánto pagas al mes (${debes})`);
  check(/Tienes\$[\d,]+/.test(await page.textContent('[data-testid=inicio-tienes]')), 'Inicio dice cuánto tienes');
  check((await page.locator('[data-testid=calendario] .pago, [data-testid=calendario] .cobro').count()) > 0, 'El calendario marca pagos y cobros');
  check(await page.isVisible('[data-testid=progreso]'), 'Inicio muestra tu progreso');
  await shot('15-inicio-diagnostico');
  await irA(page, 'camino');
  check((await page.locator('[aria-current=step]').textContent()).includes('Estabilizar'), 'La escalera marca la etapa Estabilizar');
  await irA(page, 'inicio');
  await page.click('[data-testid=inicio-tienes]');
  await page.waitForSelector('[data-testid=dinero-libre]');
  check((await page.textContent('[data-testid=inicio-flujo]')) === '$4,000.00', 'Al tocar "Tienes" aparece tu dinero, con lo que te sobra al mes');
  await page.fill('[data-testid=me-alcanza]', '1');
  check(/^(Sí|No)\./.test(await page.textContent('[data-testid=me-alcanza-respuesta]')), '"¿Me alcanza?" responde');
  await page.fill('[data-testid=me-alcanza]', '9,999,999');
  check((await page.textContent('[data-testid=me-alcanza-respuesta]')).startsWith('No.'), '"¿Me alcanza para $9,999,999?" responde que no');

  console.log('▶ Editar respuestas');
  await irA(page, 'diagnostico');
  await page.click('[data-testid=editar-diagnostico]');
  await page.waitForSelector('[data-testid=ingreso-monto-0]');
  const editado = await page.inputValue('[data-testid=ingreso-monto-0]');
  check(editado === '10,000', `Las respuestas guardadas se pueden editar${editado === '10,000' ? '' : ` (se leyó "${editado}")`}`);
  await page.click('[data-testid=volver-reporte]');
  await page.waitForSelector('[data-testid=dx-flujo]');
  return fallas();
}

/** Tras reabrir: el diagnóstico sigue ahí. */
export async function diagnosticoPersistio(page, sobrante = '$4,000.00') {
  const { check, fallas } = verificador();
  await irA(page, 'diagnostico');
  await page.waitForSelector('[data-testid=dx-flujo]', { timeout: 15000 });
  check((await page.textContent('[data-testid=dx-flujo]')) === `Te sobran ${sobrante}`, `Al reabrir, el diagnóstico sigue guardado (te sobran ${sobrante})`);
  return fallas();
}
