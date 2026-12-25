// Prueba E2E de la versión web (PWA) emulando un iPad.
// Uso: npm run test:web       (BROWSER=webkit para usar el motor de Safari)
// PARTES=pro,mini,iphone,se,linea,mover,pago,guia,version,offline corre solo esas (sirve para repartirlas en paralelo).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { irA, recorrido } from './recorrido.mjs';
import { borrarTodo, parametrosYRespaldo, persistio } from './datos.mjs';
import { diagnosticoGuiado, diagnosticoPersistio } from './diagnostico.mjs';
import { planSalida } from './deudas.mjs';
import { diaADia, visitarSecciones } from './diaadia.mjs';

const require = createRequire(import.meta.url);
const pw = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist-web');
const shots = path.join(root, 'e2e', 'screens');
fs.mkdirSync(shots, { recursive: true });
const PARTES = process.env.PARTES?.split(',');
const toca = (parte) => !PARTES || PARTES.includes(parte);
const browserName = process.env.BROWSER ?? 'chromium';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.json': 'application/json' };
// Se sirve bajo /finanzas-os/ como en GitHub Pages.
// Para probar las actualizaciones: con `publicacion` distinta, el service worker cambia como en una publicación nueva.
let publicacion = '';
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/finanzas-os/, ''));
  let f = path.join(dist, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dist) || !fs.existsSync(f)) f = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  if (publicacion && f.endsWith('sw.js')) return res.end(fs.readFileSync(f, 'utf8').replace(/const VERSION = "([^"]*)";/, `const VERSION = "$1${publicacion}";`));
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}/finanzas-os/`;

const browser = await pw[browserName].launch();
// Las pruebas ven todas las secciones abiertas (en uso normal, cada sección recuerda si la cerraste).
const nuevoContexto = browser.newContext.bind(browser);
browser.newContext = async (opciones) => {
  const c = await nuevoContexto(opciones);
  await c.addInitScript(() => { localStorage.setItem('finanzasos-detalle', 'abierto'); localStorage.setItem('finanzasos-novedades', '9999'); });
  return c;
};
let failures = 0;
const check = (c, m) => {
  console.log(`  ${c ? '✔' : '✘'} ${m}`);
  if (!c) failures++;
};
try {
  for (const [parte, nombre] of [['pro', 'iPad Pro 11 landscape'], ['mini', 'iPad Mini'], ['iphone', 'iPhone 13'], ['se', 'iPhone SE']]) {
    if (!toca(parte)) continue;
    const device = pw.devices[nombre];
    const context = await browser.newContext({ ...device, serviceWorkers: 'allow' });
    const page = await context.newPage();
    console.log(`\n▶▶ Versión web en ${browserName}, ${nombre} (${device.viewport.width}×${device.viewport.height})`);
    await page.goto(base);
    const chico = nombre === 'iPhone SE';
    if (!chico) failures += await recorrido(page, { shots, prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}` });
    else await page.waitForSelector('[data-testid=inicio]', { timeout: 20000 });
    // El diagnóstico se recorre en todos los tamaños (en iPad Mini y iPhone, con la barra inferior y "Más").
    failures += await diagnosticoGuiado(page, { shots, prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}` });
    if (!chico) failures += await planSalida(page, {
      shots,
      prefijo: `web-${nombre.replace(/\s+/g, '-').toLowerCase()}`,
      leerDescarga: async (accion) => {
        const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
        return fs.readFileSync(await d.path(), 'utf8');
      },
    });
    const prefijo = `web-${nombre.replace(/\s+/g, '-').toLowerCase()}`;
    if (nombre === 'iPad Pro 11 landscape') {
      failures += await diaADia(page, {
        shots,
        prefijo,
        abrirCsv: async (contenido, accion) => {
          const [fc] = await Promise.all([page.waitForEvent('filechooser'), accion()]);
          await fc.setFiles({ name: 'estado.csv', mimeType: 'text/csv', buffer: Buffer.from(contenido) });
        },
        leerDescarga: async (accion) => {
          const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
          return fs.readFileSync(await d.path(), 'utf8');
        },
      });
    } else {
      failures += await visitarSecciones(page, { shots, prefijo });
    }
    if (nombre === 'iPad Pro 11 landscape') {
      const ruta = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'finanzasos-web-')), 'respaldo.finanzasos');
      const io = {
        guardar: async (accion) => {
          const [d] = await Promise.all([page.waitForEvent('download'), accion()]);
          await d.saveAs(ruta);
        },
        abrir: async (accion) => {
          const [fc] = await Promise.all([page.waitForEvent('filechooser'), accion()]);
          await fc.setFiles(ruta);
        },
      };
      failures += await parametrosYRespaldo(page, io);
      console.log('▶ Recargar la página');
      await page.reload();
      failures += await persistio(page);
      failures += await diagnosticoPersistio(page, '$4,150.00'); // el celular bajó de $450 a $300 en el recorrido de gastos fijos
      console.log('▶ Una segunda pestaña no puede abrir los mismos datos');
      const otra = await context.newPage();
      await otra.goto(base);
      const msg = await otra.waitForSelector('text=ya está abierta en otra pestaña', { timeout: 15000 }).then(() => true, () => false);
      check(msg, 'La segunda pestaña avisa que la app ya está abierta');
      await otra.close();
      failures += await borrarTodo(page);
    }
    await context.close();
  }

  if (toca('linea')) {
    console.log('\n▶ Línea de crédito con varios créditos (iPhone)');
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(base);
    await p.waitForSelector('[data-testid=inicio]');
    // Datos inventados: un sueldo y una deuda de app con varios créditos adentro.
    await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      await g('ingresos', { nombre: 'Sueldo', monto: 1500000, frecuencia: 'quincenal', diasPago: [15, 30] });
      await g('deudas', { acreedor: 'App de préstamos', tipo: 'appPrestamos', saldo: 1000000, tasaAnual: 0.9, cobraIva: true, pagoMinimo: 100000, periodicidad: 'mensual', diasPago: [1], interesesFijos: true });
      await g('perfil', { id: 'perfil', diagnosticoCompleto: true });
    });
    await p.reload();
    await p.waitForSelector('[data-testid=inicio]');
    await irA(p, 'deudas');
    await p.click('[data-testid=tab-deudas-deudas]');
    await p.locator('[data-testid^=linea-importar-] summary').click();
    await p.fill('[data-testid=linea-texto]', 'nombre,solicitado,mensualidad,siguiente,total\nCompra uno,2026-01-10,50.00,11,12\nPréstamo dos,2026-08-01,400.00,5,12\nServicio tres,2026-10-06,300.00,3,12\nPréstamo cuatro,2026-11-20,100.00,1,12\n');
    await p.click('[data-testid=linea-guardar]');
    const ok = await p.waitForSelector('[data-testid=linea-analisis]', { timeout: 10000 }).then(() => true, () => false);
    check(ok, 'Importa los créditos de la línea y muestra el análisis');
    if (ok) {
      check((await p.textContent('[data-testid=linea-analisis]')).includes('4 créditos'), 'Cuenta los 4 créditos');
      check(/\d{4}/.test(await p.textContent('[data-testid=linea-fin]')), 'Dice en qué mes sales de la línea');
      check((await p.textContent('[data-testid=linea-tasa]')).includes('el CAT de esta deuda'), 'Usa el CAT de la deuda para estimar el descuento');
      check(await p.isVisible('[data-testid=linea-grafica] .recharts-surface'), 'Grafica el pago de cada mes de la línea');
      check(/\d+ %/.test(await p.textContent('[data-testid=linea-avance]')), 'Muestra cuánto llevas pagado de la línea');
      await irA(p, 'deudas');
      await p.click('[data-testid=tab-deudas-plan]');
      check(await p.waitForSelector('[data-testid=grafica-salida] .recharts-surface', { timeout: 8000 }).then(() => true, () => false), 'Grafica cómo baja lo que debes');
      await p.click('[data-testid=salida-ver-tabla]');
      check((await p.textContent('[data-testid=salida-tabla]')).includes('Hoy'), 'La gráfica de deudas tiene vista de tabla');
      await p.click('[data-testid=tab-deudas-deudas]');
      await p.locator('[data-testid=linea-lista] summary').click();
      await p.locator('[data-testid=sub-liquidar]').nth(1).click();
      await p.fill('[data-testid=sub-monto]', '2,800');
      await p.click('[data-testid=sub-confirmar]');
      check(await p.waitForSelector('[data-testid=toast]:has-text("te ahorraste")', { timeout: 8000 }).then(() => true, () => false), 'Al liquidar con descuento dice cuánto te ahorraste');
      await p.waitForFunction(() => document.querySelector('[data-testid=linea-tasa]')?.textContent?.includes('aprendida de 1 liquidación'));
      check(true, 'Aprende la tasa real de descuento de esa liquidación');
      const w = await p.evaluate(() => { const m = document.querySelector('.main'); return m.scrollWidth - m.clientWidth; });
      check(w <= 1, 'La línea cabe en el ancho del iPhone');
    }
    check(errores.length === 0, `Sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
    await ctx.close();
  }

  if (toca('mover')) {
    console.log('\n▶ Créditos capturados en la deuda equivocada: moverlos regresa la otra deuda a como estaba (iPhone)');
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(base);
    await p.waitForSelector('[data-testid=inicio]');
    // Datos inventados. Como en una versión anterior: los créditos se guardaron en la deuda que no era y le cambiaron
    // saldo y pago (sin la foto de "cómo estaba"; solo queda el historial).
    const ids = await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      await g('ingresos', { nombre: 'Sueldo', monto: 1500000, frecuencia: 'quincenal', diasPago: [15, 30] });
      const nomina = await g('deudas', { acreedor: 'Nómina inventada', tipo: 'nomina', saldo: 2000000, fechaSaldo: '2026-11-01', tasaAnual: 0.3, pagoMinimo: 300000, periodicidad: 'quincenal', diasPago: [15, 30] });
      const personal = await g('deudas', { acreedor: 'Préstamo inventado', tipo: 'appPrestamos', saldo: 700000, tasaAnual: 0.9, pagoMinimo: 80000, periodicidad: 'mensual', diasPago: [1], interesesFijos: true });
      for (const [nombre, mensualidad, siguiente, total] of [['Uno', 50000, 3, 12], ['Dos', 20000, 10, 12], ['Tres', 10000, 6, 6]]) {
        await g('subcreditos', { deudaId: nomina.id, nombre, mensualidad, siguiente, total, faltaPagar: mensualidad * (total - siguiente + 1) });
      }
      await g('deudas', { id: nomina.id, saldo: 570000, pagoMinimo: 80000, periodicidad: 'mensual', interesesFijos: true, fechaSaldo: '2026-12-14' });
      await g('perfil', { id: 'perfil', diagnosticoCompleto: true });
      return { nomina: nomina.id, personal: personal.id };
    });
    await p.reload();
    await p.waitForSelector('[data-testid=inicio]');
    await irA(p, 'deudas');
    await p.click('[data-testid=tab-deudas-deudas]');
    await p.locator(`[data-testid=linea-importar-${ids.personal}] summary`).click();
    check((await p.textContent('[data-testid=linea-aviso]')).includes('se reemplazan por la suma'), 'Antes de importar avisa que el saldo y el pago se reemplazan');
    await p.locator(`[data-testid=linea-corregir-${ids.nomina}] summary`).click();
    await p.selectOption('[data-testid=linea-destino]', ids.personal);
    const vista = await p.textContent('[data-testid=linea-mover-vista]');
    check(vista.includes('$5,700.00') && vista.includes('$20,000.00') && vista.includes('$3,000.00 a la quincena'), `Muestra cómo queda cada deuda antes de mover (${vista})`);
    await p.click('[data-testid=linea-mover]');
    check(await p.waitForSelector('[data-testid=toast]:has-text("regresó a como estaba")', { timeout: 8000 }).then(() => true, () => false), 'Mueve los créditos y avisa que la otra deuda regresó');
    const d = await p.evaluate(async (ids) => {
      const l = await window.finanzasos.invoke('db:listar', 'deudas');
      const subs = await window.finanzasos.invoke('db:listar', 'subcreditos');
      return { n: l.find((x) => x.id === ids.nomina), p: l.find((x) => x.id === ids.personal), subs: subs.map((s) => s.deudaId) };
    }, ids);
    check(d.n.saldo === 2000000 && d.n.pagoMinimo === 300000 && d.n.periodicidad === 'quincenal' && d.n.interesesFijos === false && d.n.fechaSaldo === '2026-11-01', 'La deuda equivocada regresa exactamente a como estaba');
    check(d.p.saldo === 570000 && d.p.pagoMinimo === 80000 && d.subs.every((x) => x === ids.personal), 'La deuda correcta toma los créditos y su suma');
    await p.waitForSelector(`[data-testid=linea-${ids.personal}]`);
    await p.locator(`[data-testid=linea-corregir-${ids.personal}] summary`).click();
    await p.click('[data-testid=linea-quitar]');
    await p.click('[data-testid=linea-quitar-si]');
    check(await p.waitForSelector('[data-testid=toast]:has-text("Quité los 3 créditos")', { timeout: 8000 }).then(() => true, () => false), 'Quitar los créditos funciona');
    const q = await p.evaluate(async (id) => (await window.finanzasos.invoke('db:listar', 'deudas')).find((x) => x.id === id), ids.personal);
    check(q.saldo === 700000 && q.pagoMinimo === 80000 && !q.antesDeLinea, 'Al quitarlos, la deuda regresa a lo que tenía antes de recibirlos');
    // Otro camino: los créditos de la deuda equivocada se marcaron como liquidados uno por uno y la deuda salió del plan.
    const otra = await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      const d = await g('deudas', { acreedor: 'Crédito inventado', tipo: 'prestamoPersonal', saldo: 1500000, fechaSaldo: '2026-10-01', tasaAnual: 0.4, pagoMinimo: 120000, periodicidad: 'quincenal', diasPago: [15, 30] });
      const a = await g('subcreditos', { deudaId: d.id, nombre: 'Uno', mensualidad: 30000, siguiente: 1, total: 4, faltaPagar: 120000 });
      const b = await g('subcreditos', { deudaId: d.id, nombre: 'Dos', mensualidad: 10000, siguiente: 2, total: 3, faltaPagar: 20000 });
      await g('deudas', { id: d.id, saldo: 140000, pagoMinimo: 40000, periodicidad: 'mensual', interesesFijos: true });
      for (const s of [a, b]) {
        await g('subcreditos', { id: s.id, liquidado: '2026-12-14' });
        await g('pagosDeuda', { deudaId: d.id, fecha: '2026-12-14', monto: s.faltaPagar, aTiempo: true, periodo: '2026-12', tipoLinea: 'liquidacion', subcreditos: [s.id] });
      }
      await g('deudas', { id: d.id, saldo: 0, pagoMinimo: 0, liquidada: '2026-12-14' });
      return d.id;
    });
    await p.reload();
    await p.waitForSelector('[data-testid=inicio]');
    await irA(p, 'deudas');
    await p.click(`[data-testid=regresar-${otra}]`);
    const txt = await p.textContent('[data-testid=regresar-vista]');
    check(txt.includes('$15,000.00') && txt.includes('$1,200.00 a la quincena'), `Una línea liquidada por error muestra a qué regresa (${txt})`);
    await p.click('[data-testid=regresar-si]');
    check(await p.waitForSelector('[data-testid=toast]:has-text("volvió a tu plan")', { timeout: 8000 }).then(() => true, () => false), 'La regresa a tu plan');
    const r = await p.evaluate(async (id) => ({
      d: (await window.finanzasos.invoke('db:listar', 'deudas')).find((x) => x.id === id),
      subs: (await window.finanzasos.invoke('db:listar', 'subcreditos')).filter((x) => x.deudaId === id).length,
      pagos: (await window.finanzasos.invoke('db:listar', 'pagosDeuda')).filter((x) => x.deudaId === id).length,
    }), otra);
    check(r.d.saldo === 1500000 && r.d.pagoMinimo === 120000 && r.d.periodicidad === 'quincenal' && !r.d.liquidada && r.subs === 0 && r.pagos === 0, 'Queda como antes de los créditos, sin créditos ni pagos de mentira');
    const w = await p.evaluate(() => { const m = document.querySelector('.main'); return m.scrollWidth - m.clientWidth; });
    check(w <= 1, 'Cabe en el ancho del iPhone');
    check(errores.length === 0, `Sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
    await ctx.close();
  }

  if (toca('pago')) {
    console.log('\n▶ Te depositaron antes del día de cobro: "Ya me pagaron" (iPhone)');
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(base);
    await p.waitForSelector('[data-testid=inicio]');
    // Datos inventados: cobras en 2 días; la renta se cobra 10 días después de hoy (después de ese cobro).
    await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getDate(); };
      const hoy = new Date(); const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
      await g('ingresos', { nombre: 'Sueldo', monto: 3000000, frecuencia: 'mensual', diasPago: [dia(2)] });
      await g('cuentas', { nombre: 'Débito', tipo: 'debito', saldoInicial: 2000000, fechaSaldoInicial: iso, saldoCapturado: `${iso} ${hoy.toTimeString().slice(0, 8)}` });
      await g('gastosFijos', { nombre: 'Renta inventada', categoria: 'vivienda', monto: 500000, diaCargo: dia(10) });
      await g('cuentas', { nombre: 'Vales', tipo: 'debito', restringida: true, saldoInicial: 700000, fechaSaldoInicial: iso, saldoCapturado: `${iso} ${hoy.toTimeString().slice(0, 8)}` });
      await g('perfil', { id: 'perfil', diagnosticoCompleto: true });
    });
    await p.reload();
    await p.waitForSelector('[data-testid=calendario]');
    await p.click('[data-testid=inicio-tienes]');
    await p.waitForSelector('[data-testid=dinero-libre]');
    const monto = async () => Number((await p.textContent('[data-testid=libre-monto]')).replace(/[^\d.]/g, ''));
    const antes = await monto();
    check(await p.isVisible('[data-testid=libre-barra]'), 'Tu dinero muestra en una barra a dónde va');
    check((await p.textContent('[data-testid=libre-vales]')).includes('$7,000.00'), 'Muestra los vales aparte de lo que puedes gastar');
    check(await p.isVisible('[data-testid=ya-me-pagaron]'), 'Cerca del día de cobro pregunta si ya te depositaron');
    await p.click('[data-testid=ya-me-pagaron]');
    await p.selectOption('[data-testid=cobro-cuenta]', '');
    await p.click('[data-testid=cobro-confirmar]');
    await p.waitForSelector('[data-testid=cobro-adelantado]');
    const despues = await monto();
    check(antes - despues === 5000, `Ya pagado, cuenta hasta el cobro que sigue y descuenta la renta (${antes} → ${despues})`);
    await irA(p, 'quincena');
    check(await p.isVisible('[data-testid=cobro-adelantado]'), 'El plan de la quincena también toma la quincena ya depositada');
    check(await p.isVisible('[data-testid=quincena-barra]'), 'La quincena muestra en una barra cómo se reparte');
    await irA(p, 'dinero');
    await p.click('[data-testid=cobro-adelantado] button');
    await p.waitForSelector('[data-testid=ya-me-pagaron]');
    check((await monto()) === antes, '"Aún no me pagan" lo regresa');
    await p.click('[data-testid=apartar-colchon]');
    await p.fill('[data-testid=colchon-monto]', '3,000');
    await p.click('[data-testid=colchon-guardar]');
    await p.waitForSelector('[data-testid=colchon-resumen]:has-text("$3,000.00")');
    check(antes - (await monto()) === 3000, 'Apartar el colchón lo quita del dinero para gastar');
    await p.click('[data-testid=sacar-colchon]');
    await p.fill('[data-testid=colchon-sacar-monto]', '1,000');
    await p.click('[data-testid=colchon-sacar-guardar]');
    await p.waitForSelector('[data-testid=colchon-resumen]:has-text("$2,000.00")');
    check(antes - (await monto()) === 2000, 'Sacar del colchón lo regresa a la cuenta y vuelve a contar para gastar');
    await p.click('[data-testid=sacar-colchon]');
    await p.click('[data-testid=colchon-sacar-todo]');
    await p.click('[data-testid=colchon-sacar-guardar]');
    await p.waitForSelector('[data-testid=colchon-resumen]:has-text("Sin colchón")');
    const fin = await monto();
    check(fin === antes, `Sacar todo deja el colchón en cero (${antes} → ${fin})`);
    // Calendario de Inicio: un gasto fijo que se paga hoy se marca como pagado y se puede deshacer.
    await p.evaluate(() => window.finanzasos.invoke('db:guardar', 'gastosFijos', { nombre: 'Luz inventada', categoria: 'servicios', monto: 54000, diaCargo: new Date().getDate() }));
    await p.reload();
    await p.waitForSelector('[data-testid=calendario]');
    const total = async () => Number((await p.textContent('[data-testid=inicio-total]')).replace(/[^\d.]/g, ''));
    const tenias = await total();
    await p.click(`[data-testid=cal-${new Date().getDate()}]`);
    const dia = await p.textContent('[data-testid=cal-dia]');
    check(dia.includes('hoy') && dia.includes('Luz inventada') && dia.includes('$540.00'), 'Al tocar un día, el calendario dice qué pagas y cuánto');
    await p.click('[data-testid=cal-pagar]');
    await p.click('[data-testid=cal-confirmar]');
    await p.waitForSelector('[data-testid=cal-deshacer]');
    check(tenias - (await total()) === 540, '"Ya lo pagué" lo descuenta de tu cuenta');
    await p.click('[data-testid=cal-deshacer]');
    await p.waitForSelector('[data-testid=cal-pagar]');
    check((await total()) === tenias, 'Deshacerlo regresa el dinero');
    check(errores.length === 0, `Sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
    await ctx.close();
  }

  if (toca('saldo')) {
    console.log('\n▶ Pagaste todo pero el depósito no se había sumado: el saldo se corrige y no acusa pagos pendientes (iPhone)');
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'block' });
    const p = await ctx.newPage();
    // Reloj detenido: todo pasa en el mismo segundo, y aun así un pago anterior al saldo no se resta dos veces.
    await p.clock.setFixedTime(new Date());
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(base);
    await p.waitForSelector('[data-testid=inicio]');
    // Datos inventados: un sueldo en 4 días (ya marcado como pagado), un ingreso chico en 5 y un pago en 17.
    const ingreso = await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      const f = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
      const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const s = await g('ingresos', { nombre: 'Sueldo', monto: 900000, frecuencia: 'mensual', diasPago: [f(4).getDate()] });
      await g('ingresos', { nombre: 'Apoyo', monto: 60000, frecuencia: 'mensual', diasPago: [f(5).getDate()] });
      const c = await g('cuentas', { nombre: 'Débito', tipo: 'debito', saldoInicial: 100000, fechaSaldoInicial: iso(f(-3)), saldoCapturado: `${iso(f(-3))} 08:00:00` });
      await g('movimientos', { fecha: iso(f(0)), monto: -950000, cuentaId: c.id, comercio: 'Pagos inventados', clase: 'pagoDeuda', origen: 'manual', ambito: 'personal' });
      await g('gastosFijos', { nombre: 'Internet inventado', categoria: 'telecom', monto: 45000, diaCargo: f(17).getDate() });
      await g('perfil', { id: 'perfil', diagnosticoCompleto: true, cobroAdelantado: iso(f(4)) });
      return { dia: f(4).getDate(), otroMes: f(4).getMonth() !== f(0).getMonth() };
    });
    await p.reload();
    await p.waitForSelector('[data-testid=calendario]');
    const tienes = await p.textContent('[data-testid=inicio-tienes]');
    check(tienes.includes('No cuadra con tu banco') && !tienes.includes('Te faltan'), 'Con una cuenta en negativo pide corregir el saldo en vez de decir que faltan pagos');
    await p.click('[data-testid=inicio-tienes]');
    await p.waitForSelector('[data-testid=saldos]');
    check((await p.inputValue('[data-testid="saldo-hoy-Débito"]')) === '', 'El saldo en negativo se deja en blanco para escribir el del banco');
    await p.click('[data-testid=saldos-guardar]');
    check(await p.waitForSelector('[data-testid=toast]:has-text("Escribe cuánto tienes")', { timeout: 5000 }).then(() => true, () => false), 'No guarda un saldo vacío');
    await p.fill('[data-testid="saldo-hoy-Débito"]', '2,000');
    await p.click('[data-testid=saldos-guardar]');
    await p.waitForSelector('[data-testid=libre-monto]');
    check((await p.textContent('[data-testid=libre-monto]')).includes('$1,550.00'), 'Aparta solo el pago que falta: cuenta hasta el siguiente sueldo, no hasta el ingreso chico');
    await irA(p, 'inicio');
    const total = async () => Number((await p.textContent('[data-testid=inicio-total]')).replace(/[^\d.]/g, ''));
    check((await total()) === 2000 && (await p.isVisible('[data-testid=inicio-puedes]')), 'Inicio muestra el saldo corregido y cuánto puedes gastar');
    const abrirDia = async () => {
      if (ingreso.otroMes && (await p.isEnabled('[data-testid=cal-mes-siguiente]')) && !(await p.locator('[data-testid=cal-dia]').textContent()).includes('Sueldo')) await p.click('[data-testid=cal-mes-siguiente]');
      await p.click(`[data-testid=cal-${ingreso.dia}]`);
    };
    await abrirDia();
    await p.click('[data-testid=cal-cobro-deshacer]');
    await p.click('[data-testid=cal-cobrado]');
    check((await p.inputValue('[data-testid=cobro-monto]')) === '9,000', 'Propone el monto de tu sueldo');
    await p.fill('[data-testid=cobro-monto]', '9,100.50');
    await p.click('[data-testid=cobro-confirmar]');
    await p.waitForSelector('[data-testid=cal-cobro-deshacer]');
    const conSueldo = await p.evaluate(async () => (await window.finanzasos.invoke('db:listar', 'movimientos')).find((m) => m.clase === 'ingreso'));
    check((await total()) === 11101 || (await total()) === 11100, `"Ya me pagaron" suma el depósito a tu cuenta (${await total()})`);
    check(conSueldo?.monto === 910050 && conSueldo.comercio === 'Sueldo', 'El depósito queda en tus movimientos');
    const w = await p.evaluate(() => { const m = document.querySelector('.main'); return m.scrollWidth - m.clientWidth; });
    check(w <= 1, 'Cabe en el ancho del iPhone');
    await p.click('[data-testid=cal-cobro-deshacer]');
    await p.waitForSelector('[data-testid=cal-cobrado]');
    check((await total()) === 2000, 'Deshacerlo quita el depósito');
    check(errores.length === 0, `Sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
    await ctx.close();
  }

  if (toca('guia')) {
    console.log('\n▶ Guía: se abre sola con novedades, se abre desde "Más" y "Ver" lleva a lo nuevo (iPhone)');
    const ctx = await nuevoContexto({ ...pw.devices['iPhone 13'], serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(base);
    check(await p.waitForSelector('[data-testid=guia]', { timeout: 15000 }).then(() => true, () => false), 'La primera vez se abre la guía sola');
    check(await p.isVisible('[data-testid=guia-movimientos]'), 'Explica para qué sirve cada pantalla');
    await p.click('[data-testid=guia-cerrar]');
    // Datos inventados y un diagnóstico completo, como alguien que ya usaba la app y acaba de actualizar.
    await p.evaluate(async () => {
      const g = (t, f) => window.finanzasos.invoke('db:guardar', t, f);
      await g('ingresos', { nombre: 'Sueldo', monto: 1500000, frecuencia: 'quincenal', diasPago: [15, 30] });
      await g('perfil', { id: 'perfil', diagnosticoCompleto: true });
      localStorage.setItem('finanzasos-novedades', '2000-01-01');
    });
    await p.reload();
    check(await p.waitForSelector('[data-testid=guia-tab-novedades][aria-selected=true]', { timeout: 15000 }).then(() => true, () => false), 'Al actualizar se abre sola en Novedades');
    await p.locator('[data-testid=novedad-ver]').first().click();
    check(await p.waitForSelector('[data-testid=inicio-tienes].resaltado', { timeout: 8000 }).then(() => true, () => false), '"Ver" lleva a lo nuevo (Inicio) y lo resalta');
    await p.reload();
    await p.waitForSelector('[data-testid=calendario]');
    check(!(await p.isVisible('[data-testid=guia]')), 'Ya vista, no se vuelve a abrir sola');
    await irA(p, 'mas');
    await p.click('[data-testid=abrir-guia-movil]');
    await p.click('[data-testid=guia-tab-conceptos]');
    check((await p.textContent('[data-testid=guia]')).includes('Colchón'), 'Desde "Más" se abre cuando quieras, con los conceptos');
    const w = await p.evaluate(() => { const g = document.querySelector('[data-testid=guia]'); return g.scrollWidth - g.clientWidth; });
    check(w <= 1, 'La guía cabe en el ancho del iPhone');
    check(errores.length === 0, `Sin errores en la consola${errores.length ? `: ${errores.join(' | ')}` : ''}`);
    await ctx.close();
  }

  if (toca('version')) {
    console.log('\n▶ La app instalada se actualiza cuando hay una publicación nueva');
    const ctx = await browser.newContext({ ...pw.devices['iPhone 13'], serviceWorkers: 'allow' });
    const p = await ctx.newPage();
    await p.goto(base);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForSelector('[data-testid=inicio]');
    check(await p.evaluate(() => !!navigator.serviceWorker.controller), 'El service worker controla la app instalada');
    publicacion = ' · nueva';
    await irA(p, 'datos');
    await p.click('[data-testid=buscar-actualizacion]');
    const aviso = await p.waitForSelector('[data-testid=aviso-version]', { timeout: 30000 }).then(() => true, () => false);
    check(aviso, 'Detecta la versión nueva y ofrece "Actualizar"');
    if (aviso) {
      await p.click('[data-testid=actualizar-app]');
      await p.waitForSelector('[data-testid=inicio]', { timeout: 20000 });
      await irA(p, 'datos');
      const v = await p.evaluate(() => new Promise((r) => {
        navigator.serviceWorker.addEventListener('message', (e) => e.data?.tipo === 'version' && r(e.data.version));
        navigator.serviceWorker.controller?.postMessage('version');
        setTimeout(() => r(null), 3000);
      }));
      check(typeof v === 'string' && v.endsWith(' · nueva'), `Después de actualizar corre la versión nueva (${v})`);
    }
    publicacion = '';
    await ctx.close();
  }

  if (toca('offline')) {
    console.log('\n▶ Funciona sin conexión (service worker)');
    const context = await browser.newContext({ ...pw.devices['iPad Pro 11 landscape'], serviceWorkers: 'allow' });
    const page = await context.newPage();
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto(base); // ya controlada por el service worker: guarda la página y sus archivos
    await page.waitForSelector('[data-testid=inicio]');
    await page.close(); // libera el candado de pestaña única
    // Corte real: se apaga el servidor. La simulación de red de Playwright en WebKit también
    // bloquea lo que responde el service worker, así que no sirve para esta prueba.
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    const off = await context.newPage();
    let err = '';
    const ok = await off
      .goto(base)
      .then(() => off.waitForSelector('[data-testid=inicio]', { timeout: 15000 }))
      .then(() => true)
      .catch((e) => ((err = e.message.split('\n')[0]), false));
    check(ok, `La app abre sin conexión${err ? `: ${err}` : ''}`);
    await context.close();
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await browser.close();
  if (server.listening) server.close();
}
console.log(failures ? `\n✘ ${failures} verificación(es) fallaron` : '\n✔ Prueba web completa');
process.exit(failures ? 1 : 0);
