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
  check((await texto('[data-testid=total-mes]')).includes('$2,500.00'), 'El calendario del mes suma los pagos (mientras juntas el colchón, solo el mínimo)');
  await shot('20-deudas-plan');

  console.log('▶ Marcar un pago como hecho (y deshacerlo)');
  const toast = (t) => page.waitForSelector(`[data-testid=toast]:has-text("${t}")`, { timeout: 8000 }).then(() => true, () => false);
  await page.locator('[data-testid=check-pago]').first().click();
  await page.waitForSelector('[data-testid=confirma-pago]');
  check((await page.inputValue('[data-testid=pago-monto]')) === '2,500', 'Propone el monto del pago');
  await page.click('[data-testid=confirmar-pago]');
  check(await toast('Pago registrado: $2,500.00 salió de'), 'Registra el pago y lo descuenta de la cuenta');
  await page.waitForFunction(() => document.querySelector('[data-testid=total-mes]')?.textContent?.includes('Ya pagaste $2,500.00'));
  check((await page.locator('[data-testid=check-pago][aria-checked=true]').count()) === 1, 'El pago queda marcado y el total dice cuánto ya pagaste');
  await page.locator('[data-testid=check-pago][aria-checked=true]').first().click();
  await page.click('[data-testid=deshacer-pago]');
  check(await toast('Pago deshecho'), 'Deshacer regresa el dinero a la cuenta y el saldo a la deuda');
  await page.waitForFunction(() => !document.querySelector('[data-testid=total-mes]')?.textContent?.includes('Ya pagaste'));
  check((await texto('[data-testid=salida-pago]')) === '$6,500.00', 'El plan vuelve a quedar igual');

  console.log('▶ Tus deudas');
  await page.click('[data-testid=tab-deudas-deudas]');
  await page.waitForSelector('[data-testid^=deuda-card-]');
  check((await texto('[data-testid^=deuda-card-]')).includes('Regla del totalero'), 'La tarjeta que no se paga completa muestra la regla del totalero');
  await page.locator('details[data-testid^=si-pago-mas-] summary').click();
  await page.fill('details[data-testid^=si-pago-mas-] input', '5,000');
  await page.waitForSelector('[data-testid^=si-pago-ahorro-]');
  check(/antes|liquidas/.test(await texto('[data-testid^=si-pago-ahorro-]')), '"¿Y si pago más?" dice cuánto tiempo y dinero se ahorra');
  await shot('21-deudas-tus-deudas');

  console.log('▶ "Ya la liquidé" (y reactivarla)');
  await page.locator('[data-testid^=liquide-]').first().click();
  await page.waitForSelector('[data-testid=form-liquide]');
  await page.click('[data-testid=liquide-confirmar]');
  check(await toast('¡Liquidaste'), 'Marca la deuda como liquidada');
  await page.waitForSelector('[data-testid=liquidadas]');
  check((await texto('[data-testid=liquidadas]')).includes('Tarjeta'), 'Queda en "Ya liquidaste" como logro');
  await page.click('[data-testid=liquidadas] >> text=Fue un error: reactivar');
  check(await toast('vuelve a tu plan'), 'Si fue un error, se reactiva con su saldo');
  await page.waitForSelector('[data-testid=tab-deudas-plan]');
  await page.click('[data-testid=tab-deudas-plan]');
  await page.waitForSelector('[data-testid=salida-pago]');
  check((await texto('[data-testid=salida-pago]')) === '$6,500.00', 'Al reactivarla, el plan queda como estaba');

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
