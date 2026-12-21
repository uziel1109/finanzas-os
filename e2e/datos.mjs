// Flujo de datos común (escritorio y web): parámetros que se guardan, respaldo cifrado, restauración y borrado.
// `io.guardar` e `io.abrir` envuelven la acción que dispara el diálogo de archivo de cada plataforma.
import { irA } from './recorrido.mjs';

export function verificador() {
  let failures = 0;
  const check = (cond, msg) => {
    console.log(`  ${cond ? '✔' : '✘'} ${msg}`);
    if (!cond) failures++;
  };
  return { check, fallas: () => failures };
}

const valor = (page, id) => page.textContent(`[data-testid=valor-${id}]`);
const esperarValor = (page, id, texto) => page.waitForFunction(([i, t]) => document.querySelector(`[data-testid=valor-${i}]`)?.textContent === t, [id, texto], { timeout: 10000 });

async function editarParametro(page, id, texto) {
  await page.click(`[data-testid=editar-${id}]`);
  await page.fill(`[data-testid=input-${id}]`, texto);
  await page.click(`[data-testid=guardar-${id}]`);
}

export async function parametrosYRespaldo(page, io) {
  const { check, fallas } = verificador();
  const CLAVE = 'prueba-e2e-2026';

  console.log('▶ Confirmar y editar parámetros');
  await irA(page, 'parametros');
  await page.click('[data-testid=confirmar-iva_intereses]');
  await page.waitForSelector('[data-testid=fila-iva_intereses] .status:has-text("Al día")');
  check(true, 'Confirmar el IVA lo marca al día');
  await editarParametro(page, 'tasa_cetes_28', '7.25');
  await esperarValor(page, 'tasa_cetes_28', '7.25 %');
  check(true, 'La tasa de Cetes editada se muestra: 7.25 %');
  await irA(page, 'datos');
  check((await page.textContent('[data-testid=avisos-parametros]')).startsWith('5 '), 'Tus datos: quedan 5 valores por revisar');

  console.log('▶ Respaldo cifrado');
  await irA(page, 'datos');
  check((await page.textContent('[data-testid=ultimo-respaldo]')).includes('nunca'), 'Sin respaldos todavía');
  await page.fill('[data-testid=respaldo-c1]', CLAVE);
  await page.fill('[data-testid=respaldo-c2]', CLAVE);
  await io.guardar(() => page.click('[data-testid=crear-respaldo]'));
  await page.waitForSelector('[data-testid=toast]:has-text("Respaldo guardado")', { timeout: 20000 });
  check(!(await page.textContent('[data-testid=ultimo-respaldo]')).includes('nunca'), 'Se registra la fecha del último respaldo');

  console.log('▶ Cambiar un dato y restaurar el respaldo');
  await irA(page, 'parametros');
  await editarParametro(page, 'tasa_cetes_28', '9');
  await esperarValor(page, 'tasa_cetes_28', '9 %');
  await irA(page, 'datos');
  await io.abrir(() => page.click('[data-testid=elegir-respaldo]'));
  await page.fill('[data-testid=restaurar-c]', 'contraseña-equivocada');
  await page.click('[data-testid=abrir-respaldo]');
  await page.waitForSelector('[data-testid=error-restaurar]:has-text("Contraseña incorrecta")', { timeout: 20000 });
  check(true, 'Con otra contraseña no abre');
  await page.fill('[data-testid=restaurar-c]', CLAVE);
  await page.click('[data-testid=abrir-respaldo]');
  await page.click('[data-testid=confirmar-restaurar]', { timeout: 20000 });
  await page.waitForSelector('[data-testid=toast]:has-text("Respaldo restaurado")');
  await irA(page, 'parametros');
  await esperarValor(page, 'tasa_cetes_28', '7.25 %');
  check(true, 'Restaurar devuelve exactamente los datos del respaldo (Cetes 7.25 %)');
  return fallas();
}

export async function persistio(page) {
  const { check, fallas } = verificador();
  await page.waitForSelector('[data-testid=escalera]', { timeout: 20000 });
  await irA(page, 'parametros');
  check((await valor(page, 'tasa_cetes_28')) === '7.25 %', 'Al reabrir, la tasa de Cetes sigue en 7.25 %');
  check(await page.locator('[data-testid=fila-iva_intereses] .status:has-text("Al día")').count() === 1, 'Al reabrir, el IVA sigue confirmado');
  return fallas();
}

export async function borrarTodo(page) {
  const { check, fallas } = verificador();
  console.log('▶ Borrar todos los datos');
  await irA(page, 'datos');
  check(await page.isDisabled('[data-testid=borrar-todo]'), 'El botón está desactivado hasta escribir BORRAR');
  await page.fill('[data-testid=borrar-texto]', 'BORRAR');
  await page.click('[data-testid=borrar-todo]');
  await page.waitForSelector('[data-testid=toast]:has-text("Se borraron")');
  await irA(page, 'parametros');
  await esperarValor(page, 'tasa_cetes_28', '7 %');
  check((await page.locator('.status', { hasText: 'Por confirmar' }).count()) === 7, 'Todo vuelve a los valores iniciales');
  await irA(page, 'diagnostico');
  check(await page.locator('[data-testid=paso-bienvenida][aria-current=step]').count() === 1, 'El diagnóstico vuelve a empezar desde cero');
  return fallas();
}
