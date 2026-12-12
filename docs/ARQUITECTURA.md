# FINANZAS OS: arquitectura y propuesta para confirmar

> **Estado:** propuesta en espera de confirmación (paso 1 de "Antes de empezar" del prompt).
> El motor de cálculo, el andamiaje y el simulador de deudas ya están hechos y probados.
> La base de datos y las pantallas de captura se construyen cuando confirmes las secciones 3, 4 y 5.

## 1. Qué ya está hecho

| Pieza | Estado |
|---|---|
| Andamiaje Electron + React 18 + TypeScript + electron-vite, versión web (PWA) que abre sin conexión | Listo |
| Motor financiero en `src/shared/` (funciones puras) | Listo, con 38 pruebas unitarias |
| Pruebas de aceptación 1 a 6 del prompt | Pasan con los números exactos |
| Pantallas: Inicio (etapas), Simulador de deudas, Parámetros | Vista previa sin guardar datos |
| Pruebas de extremo a extremo: escritorio (Electron) y web en iPad (Chromium y WebKit) | Listas |
| GitHub Actions: pruebas en cada push; instaladores con etiqueta `v*`; GitHub Pages opcional | Listo |

## 2. Arquitectura

```
┌──────────────────────── Interfaz (React, src/renderer) ────────────────────────┐
│ Pantallas → hooks → api.invoke('canal', …)          Motor (src/shared) en vivo │
└───────────────┬───────────────────────────────────────────────┬────────────────┘
                │ Escritorio: IPC seguro (preload)               │ Web/iPad: puente local
┌───────────────▼──────────────┐                 ┌──────────────▼───────────────┐
│ Proceso principal (Electron) │                 │ web/bridge.ts                │
│ LocalDB (SQLite, sql.js)     │                 │ LocalDB (SQLite, sql.js)     │
│ archivo .db (escritura       │                 │ persistida en IndexedDB      │
│ atómica: temporal + rename)  │                 │                              │
└──────────────────────────────┘                 └──────────────────────────────┘
```

- **Un solo motor y un solo esquema** para escritorio y web: `src/shared/` contiene la lógica financiera y la capa `LocalDB` (sql.js) con sus migraciones. Escritorio y web solo cambian dónde se guardan los bytes (archivo o IndexedDB). Es el mismo patrón que ya funciona en BODY OS.
- **El motor es puro**: recibe datos y parámetros y devuelve resultados. No lee la base de datos ni la hora del sistema; así cada cálculo se prueba de forma aislada.
- **Lo calculado no se guarda**: indicadores, planes y etapas se recalculan al vuelo. La excepción son las **fotos mensuales** (`fotos_mensuales`): al cerrar cada mes se guarda una foto para la evolución del diagnóstico y para contar los meses seguidos de nivel sano.
- **Privacidad**: sin red. CSP con `connect-src 'self'`, el proceso principal bloquea cualquier petición externa, sin permisos de cámara/micrófono, `sandbox` activado y corrector ortográfico desactivado (descargaba diccionarios de Google). Cuando se agregue la IA opcional, se abrirá solo `https://api.anthropic.com` y únicamente si la activas.
- **Respaldos cifrados**: PBKDF2 + AES-256-GCM con WebCrypto (funciona igual en escritorio y en iPad, así un respaldo del iPad se restaura en la computadora y al revés).
- **Clave de la IA** (fase 3): en escritorio, cifrada con el llavero del sistema (`safeStorage`); en web, cifrada con tu PIN.

### Convenciones de cálculo

- **Montos**: enteros en centavos (`number` entero seguro). Nunca float. Los textos que escribes se leen sin pasar por float (`leerMonto`).
- **Proyecciones** (intereses, rendimientos): enteros `BigInt` en millonésimas de centavo, redondeados a centavos solo al final. Así las pruebas de aceptación dan exactamente $21,069.91, $29,785.96, $8,694.20, $9,786.82 y $409,689.96.
  - Si se redondeara a centavos cada mes (como hace el banco), saldrían $21,069.90 y $29,785.95. La app avisa que el estado de cuenta puede variar por centavos.
- **Comparaciones contra umbrales**: en puntos base enteros (`compararFraccion`), sin división, para que 30.00 % exacto nunca dependa del redondeo.
- **Tasas**: fracciones (`0.72` = 72 %). En la base de datos se guardan como `REAL`; no son montos.
- **Fechas**: texto local `AAAA-MM-DD` y meses `AAAA-MM`; nunca UTC.
- **Clasificación de deudas**: tóxica > 30 %, cara > 15 % y ≤ 30 %, manejable ≤ 15 %. El prompt dice "cara 15 % a 30 %" y "manejable menos de 15 %", y el nivel sano exige "ninguna mayor a 15 %"; para que las tres reglas coincidan, **15 % exacto cuenta como manejable**.
- **Costo real anual** = tasa × (1 + IVA si aplica) + comisiones y seguros anuales / saldo (ESTIMACIÓN).
- **Avalancha** ordena por costo efectivo (tasa × 1.16 si cobra IVA); empate → menor saldo. **Bola de nieve** ordena por saldo actual; empate → mayor costo.

## 3. Esquema de la base de datos (propuesta)

Todas las tablas usan `id TEXT` (UUID), `creado`/`actualizado` en texto local y montos `INTEGER` en centavos. Migraciones numeradas en `meta.version_esquema`.

| Tabla | Columnas principales | Para qué |
|---|---|---|
| `meta` | clave, valor | versión del esquema, fecha del último respaldo |
| `perfil` | estabilidad_ingreso (estable/variable), meses_fondo_objetivo, inicio_plan, desbloqueo_inversion_manual, pin_hash | preferencias del sistema |
| `parametros` | id, valor, fuente, actualizado, confirmado | solo los que cambies; el resto sale de los valores por defecto |
| `ingresos` | nombre, tipo (fijo/variable), monto_mensual, frecuencia (quincenal/mensual/semanal), dias_pago | flujo y plan de la quincena |
| `cuentas` | nombre, tipo (efectivo/débito/crédito/inversión), institución, limite_credito, saldo_inicial, deuda_id | dónde está el dinero |
| `categorias` | nombre, padre_id, tipo (NECESIDAD/DESEO/AHORRO_INVERSION/DEUDA), esencial | gastos esenciales para colchón y fondo |
| `gastos_fijos` | nombre, categoria_fijo, monto_mensual, dia_cargo, cuenta_id, fin_contrato, renovacion, detalle_plan (JSON: GB, velocidad, canales), uso_real (JSON), ultimo_uso | módulo 1 y suscripciones |
| `deudas` | acreedor, tipo, saldo, tasa_anual, cat, cobra_iva, pago_minimo, pago_no_intereses, limite_credito, cargos_anuales, dia_corte, dia_limite, totalero, cuenta_id, liquidada_en | módulo 2 |
| `msi` | cuenta_id, descripcion, mensualidad, mensualidades_restantes, fecha_fin | MSI como pagos fijos con fin |
| `pagos_deuda` | deuda_id, fecha, monto, a_tiempo | atrasos y "solo pago el mínimo" |
| `movimientos` | fecha, monto (con signo), cuenta_id, categoria_id, comercio, nota, origen (manual/importado), huella_importacion, transferencia_id | registro; las transferencias entre tus cuentas se ligan con `transferencia_id` y no cuentan como gasto ni ingreso |
| `reglas_categoria` | patron, categoria_id, prioridad | "si contiene UBER EATS → Comida a domicilio" |
| `mapeos_importacion` | banco, columnas (JSON) | fase 2 |
| `presupuestos` | periodo (`AAAA-MM` o `AAAA-MM-Q1/Q2`), categoria_id, monto | base cero |
| `plan_quincena` | fecha_pago, partidas (JSON: destino, monto, hecho) | casillas de cada día de pago |
| `recortes` | descripcion, monto_mensual, desde, destino (deudas/inversión), activo | plan de recorte y racha |
| `fotos_mensuales` | mes (PK), foto (JSON: `FotoMes` + indicadores) | evolución y nivel sano |
| Fase 3 | `instrumentos`, `portafolio_movimientos`, `metas`, `catalogo_planes` | inversión, metas, catálogo de telecom |

## 4. Pantallas (propuesta)

**Fase 1 (MVP)**

1. **Bienvenida y diagnóstico guiado**: ingresos → gastos fijos uno por uno → deudas una por una → dinero disponible. Con montos aproximados si no tienes estados de cuenta.
2. **Inicio**: etapa actual y qué falta, próximo plan de la quincena, fechas límite cercanas, avisos de parámetros.
3. **Diagnóstico**: reporte de una página con flujo, distribución del gasto, semáforo de 8 indicadores, 5 hallazgos ordenados por pesos y plan con fechas. Historial mensual.
4. **Gastos fijos**: lista con semáforo; detalle de telecomunicaciones (plan contra uso real, duplicados, guion de retención) y de renta (opciones, recordatorio de renovación).
5. **Deudas**: lista por clase, señales de espiral, plan de salida con la estrategia elegida, simulador "mínimo contra $X", consolidación, recordatorios de corte y pago.
6. **Movimientos**: captura rápida (menos de 5 s, atajos de frecuentes) y lista con filtros.
7. **Presupuesto**: base cero por quincena o mes; la primera línea depende de la etapa; aviso al 80 %.
8. **Plan de la quincena**: lista de cuánto mandar a cada lugar con casillas.
9. **Parámetros**: editar y confirmar valores con fuente y fecha.
10. **Configuración y datos**: tema, PIN, respaldos cifrados, restaurar, exportar CSV/JSON, borrar todo, recordatorios .ics.

**Fase 2**: detector de fugas, importación CSV con reglas, suscripciones, fondo de emergencia, tablero de patrimonio y revisiones semanal y mensual.
**Fase 3**: inversiones, metas, simulador con Monte Carlo, IA opcional, ajustes finos para iPad.

## 5. Parámetros iniciales (por confirmar)

Desde aquí no puedo consultar Banxico ni INEGI (la red de este entorno no lo permite). Estos son los valores propuestos; los marcados como supuesto necesitan el dato actual.

| Parámetro | Propuesta | Fuente | Qué falta |
|---|---|---|---|
| Inflación anual | 4.0 % | INEGI, INPC | **Supuesto**: dame la última variación anual publicada |
| Tasa objetivo de Banxico | 7.00 % | Banco de México | **Supuesto**: confirma la vigente |
| Cetes a 28 días | 7.00 % | Banxico, subasta semanal | **Supuesto**: confirma la última subasta |
| IVA sobre intereses | 16 % | Ley del IVA, art. 1 | Confirmar |
| Retención de ISR sobre intereses | 0.90 % anual sobre el capital | Ley de Ingresos de la Federación 2026, art. 21 | Verificar en el DOF |
| UMA diaria | $117.31 | INEGI, UMA 2026 | Verificar |

Las reglas del sistema (umbrales del semáforo, nivel sano, clasificación de deudas, fondo de 3 a 6 meses, aviso al 80 %, 60 días) usan los valores del prompt y no caducan; se pueden editar.

## 6. Decisiones que necesito que confirmes

1. Arquitectura (sección 2), esquema (sección 3) y lista de pantallas (sección 4).
2. Valores actuales de inflación, Banxico y Cetes; confirmar IVA, ISR y UMA (sección 5).
3. Convención de redondeo: alta precisión (actual, coincide con las pruebas) o redondeo mensual a centavos como el banco.
4. GitHub Pages: el repositorio es privado; publicar la versión web requiere un plan de pago de GitHub y el sitio queda público (la app no guarda nada en el servidor). Se activa con la variable `PAGES_ENABLED = true`.

## 7. Estructura del código

```
src/shared/       motor puro (sin Electron ni DOM)
  dinero.ts       centavos, lectura y formato, alta precisión, comparación en puntos base
  fechas.ts       meses y días locales
  parametros.ts   valores por defecto con fuente y fecha, avisos de caducidad
  indicadores.ts  resumen de gastos fijos y semáforo de 8 indicadores
  deudas.ts       costo real, clasificación, señales de espiral
  planDeudas.ts   simulación mes a mes: avalancha, bola de nieve, mínimo contra $X
  nivelSano.ts    5 condiciones y meses seguidos
  etapas.ts       etapas 0 a 4, bloqueo de inversión, costo de invertir con deuda
  inversion.ts    valor futuro, rendimiento real (Fisher), rendimiento real neto, XIRR
src/main/         proceso principal de Electron
src/preload/      puente seguro
src/renderer/     interfaz React (pantallas, componentes, service worker)
tests/            Vitest: aceptación y motor
e2e/              Playwright: escritorio y web (iPad)
```
