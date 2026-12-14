// Plan de salida de deudas (después del diagnóstico guiado): plan, ajustes, herramientas y recordatorios.
// `leerDescarga(accion)` ejecuta la acción que guarda un archivo y devuelve su contenido (cada plataforma a su modo).
import path from 'node:path';
import { irA } from './recorrido.mjs';
import { verificador } from './datos.mjs';

export async function planSalida(page, { leerDescarga, shots, prefijo }) {
  const { check, fallas } = verificador();
  const shot = (n) => shots && page.screenshot({ path: path.join(shots, `${prefijo}-${n}.png`) });
  const texto = (sel) => page.textContent(sel);

  console.log('▶ Plan de salida de deudas');
  await irA(page, 'deudas');
  await page.waitForSelector('[data-testid=salida-fecha]');
  check((await texto('[data-testid=salida-pago]')) === '$6,500.00', 'Pago al mes: $2,500 de mínimo + $4,000 de sobrante');
  const colchon = page.locator('[data-testid=salida-colchon]');
  check((await colchon.getAttribute('aria-checked')) === 'true', 'Por defecto, el pago extra empieza al juntar el colchón (3 meses)');
  const fechaConColchon = await texto('[data-testid=salida-fecha]');
  await colchon.click();
  await page.waitForFunction((f) => document.querySelector('[data-testid=salida-fecha]')?.textContent !== f, fechaConColchon);
  check(true, `Sin esperar al colchón la fecha cambia (${fechaConColchon} → ${await texto('[data-testid=salida-fecha]')})`);
  await colchon.click();
  await page.waitForFunction((f) => document.querySelector('[data-testid=salida-fecha]')?.textContent === f, fechaConColchon);

  await page.fill('[data-testid=salida-extra]', '10,000');
  await page.locator('[data-testid=salida-extra]').blur();
  await page.waitForFunction(() => document.querySelector('[data-testid=salida-pago]')?.textContent === '$12,500.00');
  check(true, 'Con $10,000 extra el pago sube a $12,500');
  await page.click('[data-testid=usar-sobrante]');
  await page.waitForFunction(() => document.querySelector('[data-testid=salida-pago]')?.textContent === '$6,500.00');
  check(true, '"Usar mi sobrante" regresa a $6,500');
  check((await page.locator('[data-testid=salida-calendario] [role=listitem]').count()) === 1, 'El calendario muestra la tarjeta');
  console.log('▶ Qué hacer con cada deuda');
  check((await texto('[data-testid=foco-deuda]')).includes('Tarjeta'), 'Dice en qué deuda enfocarte');
  check((await texto('[data-testid=foco-pago]')) === '$6,500.00', 'Dice cuánto pagarle: $2,500 de mínimo + $4,000 extra');
  check((await texto('[data-testid=libera]')).includes('dejas de pagar $2,500.00 al mes'), 'Dice cuánto dinero liberas al mes al liquidarla');
  check(await page.isVisible('[data-testid=qh-colchon]'), 'Avisa que primero juntas el colchón y desde cuándo empieza el pago extra');
  check((await texto('[data-testid=qh-cascada]')).includes('quedan libres $6,500.00 al mes'), 'Al terminar, liberas todo el pago mensual');
  check((await texto('[data-testid=total-mes]')).includes('$2,500.00'), 'El calendario del primer mes suma los pagos (mientras juntas el colchón, solo el mínimo)');
  await shot('20-deudas-plan');

  console.log('▶ Tus deudas');
  await page.click('[data-testid=tab-deudas-deudas]');
  await page.waitForSelector('[data-testid^=deuda-card-]');
  check((await texto('[data-testid^=deuda-card-]')).includes('Regla del totalero'), 'La tarjeta que no se paga completa muestra la regla del totalero');
  await page.locator('details[data-testid^=si-pago-mas-] summary').click();
  await page.fill('details[data-testid^=si-pago-mas-] input', '5,000');
  await page.waitForSelector('[data-testid^=si-pago-ahorro-]');
  check(/antes|liquidas/.test(await texto('[data-testid^=si-pago-ahorro-]')), '"¿Y si pago más?" dice cuánto tiempo y dinero se ahorra');
  await shot('21-deudas-tus-deudas');

  console.log('▶ Herramientas');
  await page.click('[data-testid=tab-deudas-herramientas]');
  await page.fill('[data-testid=consolidar-tasa]', '30');
  await page.fill('[data-testid=consolidar-plazo]', '12');
  await page.waitForSelector('[data-testid=consolidar-veredicto]');
  check((await texto('[data-testid=consolidar-veredicto]')).startsWith('Conviene'), 'Consolidar al 30 % a 12 meses conviene frente a la tarjeta al 80 %');
  await page.fill('[data-testid=msi-mensualidad]', '1,000');
  await page.waitForSelector('[data-testid=msi-veredicto]');
  check((await texto('[data-testid=msi-veredicto]')).includes('Mejor no'), 'Otro MSI de $1,000 se desaconseja: los gastos fijos ya están en crítico');
  await shot('22-deudas-herramientas');

  console.log('▶ Recordatorios');
  await page.click('[data-testid=tab-deudas-recordatorios]');
  await page.waitForSelector('[data-testid=sin-recordatorios]');
  check(await page.isDisabled('[data-testid=descargar-ics]'), 'Sin fechas capturadas no hay calendario que descargar');
  await page.click('text=Agregar fechas');
  await page.waitForSelector('[data-testid=deuda-dias-0]');
  await page.fill('[data-testid=deuda-dias-0]', '20');
  await page.fill('[data-testid=deuda-corte-0]', '5');
  await page.click('[data-testid=volver-reporte]');
  await page.waitForSelector('[data-testid=dx-flujo]');
  await irA(page, 'deudas');
  await page.click('[data-testid=tab-deudas-recordatorios]');
  await page.waitForSelector('[data-testid=recordatorios]');
  check((await page.locator('[data-testid=recordatorios] li').count()) >= 2, 'Aparecen los próximos cortes y pagos');
  const ics = await leerDescarga(() => page.click('[data-testid=descargar-ics]'));
  check(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('RRULE:FREQ=MONTHLY;BYMONTHDAY=20'), 'El calendario .ics trae el pago mensual del día 20');
  await shot('23-deudas-recordatorios');
  return fallas();
}
