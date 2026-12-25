# FINANZAS OS: arquitectura y propuesta para confirmar

> **Estado:** arquitectura confirmada; se queda local, sin conexión a bancos ni nube. Ya están hechos y probados el motor
> de cálculo, la base de datos local (escritorio y web), los respaldos cifrados, los parámetros editables y el
> **diagnóstico guiado** con su reporte, el **plan de salida de deudas** y las **fases 1, 2 y 3** completas (día a día,
> fugas e importación, fondo, patrimonio, revisiones, inversiones, metas, simulador con Monte Carlo, IA opcional y PIN).

## 1. Qué ya está hecho

| Pieza | Estado |
|---|---|
| Andamiaje Electron + React 18 + TypeScript + electron-vite, versión web (PWA) que abre sin conexión | Listo |
| Motor financiero en `src/shared/` (funciones puras) | Listo, con 38 pruebas unitarias |
| Pruebas de aceptación 1 a 6 del prompt | Pasan con los números exactos |
| Base de datos local (sql.js): 17 tablas, validación, migraciones aditivas, archivo en escritorio e IndexedDB en web | Lista, con pruebas |
| Respaldos cifrados (PBKDF2 + AES-256-GCM), exportación JSON y borrado total | Listos; prueba de aceptación 8 pasa |
| Pantallas: Inicio (etapas, dinero libre, "¿me alcanza?"), Tu dinero, Tu camino, Diagnóstico (asistente de 6 pasos y reporte), Simulador de deudas, Parámetros, Tus datos | Listas |
| Diagnóstico: flujo, distribución, semáforo, 5 hallazgos, plan con fechas, deudas clasificadas y foto mensual | Listo, con pruebas unitarias y E2E |
| Plan de salida de deudas: estrategia y pago extra guardados, colchón primero, fechas por deuda, nivel sano, espiral, "¿y si pago más?", guion de negociación, Buró, consolidación, "¿acepto otro MSI?", recordatorios y calendario .ics | Listo, con pruebas unitarias y E2E |
| Fase 1: movimientos (captura rápida, transferencias, pagos a deudas, saldos reales), presupuesto base cero, plan de la quincena, análisis de gastos fijos | Listo, con pruebas unitarias y E2E |
| Fase 2: dinero recuperable y plan de recorte con racha, importación CSV con reglas que aprenden y sin duplicados, recurrentes y cobros dobles, fondo de emergencia, patrimonio, revisión semanal, cierre de mes con informe, historial de cambios | Listo, con pruebas unitarias y E2E |
| Fase 3: inversiones (bloqueo, perfil, catálogo, rendimiento real neto, XIRR, rebalanceo, PPR), metas con probabilidad, simulador Monte Carlo, asistente con IA opcional, PIN y exportación CSV | Listo, con pruebas unitarias y E2E (la IA se prueba sin clave: no hay conexión en las pruebas) |
| Pruebas de extremo a extremo: escritorio (Electron) y web en iPad e iPhone (Chromium y WebKit), con verificación de ancho en cada pantalla | Listas |
| GitHub Actions: pruebas en cada push; instaladores con etiqueta `v*` o a mano; GitHub Pages en cada push a `main` | Listo |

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
- **Privacidad**: sin red. CSP con `connect-src 'self'`, el proceso principal bloquea cualquier petición externa, sin permisos de cámara/micrófono y `sandbox` activado. El corrector ortográfico de Chromium descargaba diccionarios de Google aunque estuviera desactivado en la ventana: se desactiva en la sesión, sin idiomas. La prueba de escritorio graba el registro de red de Chromium y falla si aparece cualquier conexión externa. La única excepción es el asistente con IA, apagado por defecto: en escritorio lo llama el proceso principal (la ventana sigue sin red) y en la web la CSP permite solo `https://api.anthropic.com`.
- **Respaldos cifrados**: PBKDF2 + AES-256-GCM con WebCrypto (funciona igual en escritorio y en iPad, así un respaldo del iPad se restaura en la computadora y al revés).
- **Clave de la IA**: en escritorio, cifrada con el llavero del sistema (`safeStorage`; si el sistema no tiene llavero seguro, no se guarda); en web, cifrada con AES-GCM con una llave que el navegador marca como no exportable. Nunca regresa a la interfaz ni va en los respaldos. Antes de cada envío se muestra exactamente lo que sale; por defecto solo cifras agregadas y redondeadas a cientos, sin nombres. Modelo `claude-opus-5-5` con respaldo del servidor si declina (`fallbacks: "default"`).
- **PIN**: solo una huella PBKDF2-SHA256 con sal; bloquea la pantalla al abrir y tras unos minutos sin uso. Si lo olvidas, restauras tu respaldo cifrado (su contraseña prueba que es tuyo) y el PIN se quita.
- **Historial de cambios**: la base anota sola cada alta, cambio (con antes y después) y baja; conserva los últimos 1,500. Restaurar un respaldo reproduce los datos exactos, historial incluido.

### Reglas del diagnóstico

- **Ingreso**: solo el personal en efectivo. El dinero del negocio no cuenta (registra lo que te llevas). Los vales y monederos son prestaciones; los que sirven para súper cubren gastos necesarios hasta su monto.
- **Pagos de deuda**: el pago por periodo convertido a mensual (quincenal × 2). La hipoteca cuenta como vivienda y deuda total, no como deuda de consumo. Una tarjeta que se paga completa no es un pago de deuda (sus compras ya están en tus gastos). Los MSI cuentan mientras tienen mensualidades pendientes.
- **Gastos esenciales**: fijos esenciales + variables necesarios + pagos de deuda. Con ellos se miden el colchón y el fondo.
- **Hallazgos**: se eligen los 5 más graves (crítico, serio, leve) y se muestran ordenados por su impacto en pesos al año; los que no se miden en pesos van al final.
- **Plan**: colchón de 1 mes con el sobrante → avalancha a las deudas caras y tóxicas (sobrante + sus mínimos; las manejables se pagan puntual) → fondo de emergencia de 3 o 6 meses → invertir. Empieza el mes siguiente.
- **Dinero libre**: solo descuenta los pagos con día capturado y avisa cuáles no lo tienen.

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

## 3. Esquema de la base de datos

Definido en `src/shared/db/esquema.ts`: de ahí salen el SQL, la validación y los tipos de TypeScript. Todas las tablas tienen `id TEXT` (UUID), `creado`/`actualizado` en hora local y montos `INTEGER` en centavos. Los nombres de columnas van en camelCase, igual que en el motor (`tasaAnual`, `pagoMinimo`).

- **Cambios aditivos** (tabla o columna nueva): se aplican solos al abrir. **Cambios de datos** (renombrar, mover): migraciones numeradas en `MIGRACIONES` (`src/shared/db/localdb.ts`); la versión vive en `meta.version_esquema`. Una base creada por una versión más nueva no se abre (para no dañarla).
- **Validación en cada escritura**: centavos enteros (nunca float), opciones permitidas, rangos, fechas `AAAA-MM-DD`, meses `AAAA-MM` y referencias existentes. No se puede borrar una fila que otras usan (por ejemplo, una cuenta con movimientos).
- **Persistencia**: cada cambio guarda la base completa. En escritorio, en `datos/finanzas.db` con escritura atómica (temporal + rename) y una copia `finanzas.anterior.db` al abrir; una sola instancia de la app a la vez. En web, en IndexedDB; una sola pestaña a la vez (Web Locks) y petición de almacenamiento persistente.
- **Datos iniciales**: 23 categorías editables, el perfil y 6 sobres. Cada grupo se siembra una sola vez, también en bases creadas antes de que existiera; si lo borras, no vuelve.
- **Columnas obligatorias nuevas** llevan siempre un valor por defecto, y al abrir una base vieja se rellenan las filas existentes con él.

Ajustes frente a la propuesta: gastos fijos e ingresos guardan `monto` + `frecuencia` (la luz de CFE es bimestral) y el motor los convierte a mensual (`mensualizar`); los MSI guardan `primerMes` y `totalMensualidades` (lo que falta se calcula); el perfil guarda la fecha del último respaldo; las cuentas marcan `esColchon` para saber qué dinero es colchón o fondo.

| Tabla | Columnas principales | Para qué |
|---|---|---|
| `meta` | clave, valor | versión del esquema, fecha del último respaldo |
| `perfil` | estabilidadIngreso, mesesFondoObjetivo, inicioPlan, diagnosticoCompleto, desbloqueoInversionManual, ultimoRespaldo | preferencias del sistema (una sola fila) |
| `parametros` | id, valor, fuente, fechaDato, confirmado | solo los que cambies; el resto sale de los valores por defecto |
| `ingresos` | nombre, tipo (fijo/variable), categoria (sueldo, negocio, ventas, comisiones, rendimientos, extraordinario, prestación, otro), ambito (personal/negocio), monto, frecuencia, diasPago, cuentaId, restringido, usoPermitido, activo | flujo y plan de la quincena; los vales no son efectivo |
| `cuentas` | nombre, tipo (efectivo/débito/crédito/inversión), institucion, limiteCredito, saldoInicial, fechaSaldoInicial, deudaId, esColchon, restringida, ambito, archivada | dónde está el dinero |
| `categorias` | nombre, padreId, tipo (NECESIDAD/DESEO/AHORRO_INVERSION/DEUDA/INGRESO), esencial, orden, archivada | gastos esenciales para colchón y fondo |
| `gastosFijos` | nombre, categoria, monto, frecuencia, esencial, diaCargo, cuentaId, finContrato, renovacion, detallePlan (JSON), usoReal (JSON), ultimoUso, notas, ambito, activo | módulo 1 y suscripciones |
| `deudas` | acreedor, tipo, saldo, fechaSaldo, tasaAnual, cat, cobraIva, pagoMinimo (por periodo), periodicidad (semanal/quincenal/mensual), diasPago, interesesFijos, plazoRestantePagos, ambito, pagoNoIntereses, limiteCredito, cargosAnuales, diaCorte, diaLimitePago, totalero, cuentaId, liquidada, notas | módulo 2 |
| `msi` | descripcion, deudaId, mensualidad, totalMensualidades, primerMes | MSI como pagos fijos con fin |
| `pagosDeuda` | deudaId, fecha, monto, aTiempo, movimientoId | atrasos y "solo pago el mínimo" |
| `movimientos` | fecha, monto (con signo), cuentaId, categoriaId, comercio, nota, origen (manual/importado), clase (gasto, ingreso, transferencia, pago de deuda, inversión, retiro, devolución, comisión), tipoGasto, metodoPago, ambito, huella, transferenciaId, deudaId | registro; las dos patas de una transferencia comparten `transferenciaId` y no cuentan como gasto ni ingreso |
| `reglasCategoria` | patron, categoriaId, prioridad | "si contiene UBER EATS → Comida a domicilio" |
| `mapeosImportacion` | banco, columnas (JSON) | fase 2 |
| `presupuestos` | periodo (`AAAA-MM` o `AAAA-MM-Q1/Q2`), categoriaId, concepto, monto | base cero |
| `planQuincena` | fechaPago, partidas (JSON: destino, monto, hecho) | casillas de cada día de pago |
| `recortes` | descripcion, montoMensual, desde, destino (deudas/fondo/inversión), activo | plan de recorte y racha |
| `estimaciones` | nombre, tipo (necesario/deseo), montoMensual, categoriaId, orden | gastos variables aproximados del diagnóstico |
| `sobres` | nombre, tipo (esenciales, obligaciones, deudas, emergencias, inversión, libre), monto, intocable, cuentaId, orden | dinero intocable: lo apartado no cuenta para gastar |
| `objetivos` | nombre, tipo, montoObjetivo, fechaObjetivo, prioridad, aportado, activo | metas con prioridad |
| `fotosMensuales` | id = mes, foto (JSON: `FotoMes` + indicadores) | evolución y nivel sano |
| `cierresMes` | id = mes, informe (JSON) | informe del cierre de mes y evolución del patrimonio |
| `instrumentos` | nombre, tipo, clase, tasaAnual, comisionAnual, isr (retención, exento, 10 % de ganancia, diferido), volatilidad, riesgo, liquidez, protección, fiscal, fuente, fechaDato, confirmado | catálogo editable de inversiones (10 iniciales, por confirmar) |
| `inversiones` | nombre, instrumentoId, clase, valorActual, fechaValor, deducible, activo | tu portafolio |
| `aportaciones` | inversionId, fecha, monto (+ aportación, − retiro) | XIRR de cada inversión y del portafolio |
| `historial` | tabla, filaId, accion (alta, cambio, baja), resumen | historial de cambios (lo escribe la base) |

Columnas agregadas en estas fases: `cuentas.saldoCapturado` (momento del saldo: los movimientos de ese día registrados después sí cuentan), `recortes.categoriaId/limiteMensual/origen` (plan de recorte), `objetivos.aportacionMensual/tasaAnual/volatilidad`, y en `perfil`: `perfilInversionista`, `respuestasPerfil`, `pinHash`, `pinSal`, `pinMinutos`, `iaActiva`, `ultimaRevisionSemanal`.

## 4. Pantallas

**Fase 1 (MVP)**

1. **Diagnóstico guiado** (hecho): ingresos (con días de pago y vales) → gastos fijos (catálogo con frecuencia y día de cobro) → gastos variables (necesarios o gustos) → deudas (tarjetas con límite, corte y MSI; préstamos con intereses fijos; pagos quincenales; atrasos) → dinero de hoy y estabilidad del ingreso. Guarda al avanzar y se puede editar.
2. **Inicio**: cuatro cuadros y nada más: cuánto tienes (y cuánto puedes gastar hasta el próximo cobro), cuánto debes, cuándo pagas (calendario del mes) y tu progreso. El detalle de lo que puedes gastar y "¿me alcanza?" viven en **Tu dinero**; las etapas y lo que falta para la siguiente, en **Tu camino**.
3. **Reporte del diagnóstico** (hecho): flujo mensual, distribución del gasto, semáforo de 8 indicadores, 5 hallazgos (los más graves, ordenados por pesos), plan con fechas y deudas de la más cara a la más barata. Cada mes se guarda una foto para la evolución y el nivel sano de deuda.
4. **Gastos fijos** (hecho): semáforo; detalle de telecomunicaciones (plan contra uso real, duplicados, guion de retención) y de renta (cuánto debería costar, recordatorio de renovación); "marcar como hecho" con su recorte; cuánto antes sales de deudas con lo que liberas.
5. **Plan de salida de deudas** (hecho), en cuatro pestañas:
   - **Tu plan:** fecha para quedar sin deudas caras, estrategia, pago extra (por defecto tu sobrante), opción de juntar primero el colchón, calendario por deuda y las 5 condiciones del nivel sano.
   - **Tus deudas:** de la más cara a la más barata, con señales de espiral, regla del totalero, "¿y si pago más?" y guion para negociar con el banco, más una tabla de cómo afecta cada opción al Buró.
   - **Herramientas:** consolidación o transferencia de saldo (conviene solo si el costo total baja) y "¿acepto otra compra a meses?".
   - **Recordatorios:** próximos cortes y pagos con el monto para no generar intereses, y un archivo de calendario .ics con avisos mensuales.
6. **Movimientos** (hecho): captura rápida (monto, categoría de los atajos frecuentes y Enter), transferencias, pagos a deudas, cuentas con saldo real, lista con filtros, importación CSV, reglas y exportación CSV.
7. **Presupuesto** (hecho): base cero por mes; la primera línea depende de la etapa; aviso al 80 %; "por asignar".
8. **Plan de la quincena** (hecho): cuánto mandar a cada lugar, en orden, con casillas y recordatorio de automatizar la transferencia.
9. **Parámetros**: editar y confirmar valores con fuente y fecha.
10. **Configuración y datos** (hecho): tema, PIN, historial de cambios, respaldos cifrados, restaurar, exportar JSON, borrar todo (también la clave de la IA).

**Fase 2** (hecha): dinero recuperable con plan de recorte y racha, importación CSV con reglas que aprenden y sin duplicados (Excel: guardar como CSV; PDF queda pendiente), cargos recurrentes y cobros dobles, fondo de emergencia, patrimonio, revisión semanal, cierre de mes con informe imprimible e historial de cambios.
**Fase 3** (hecha): inversiones (bloqueo hasta la etapa 4 o desbloqueo bajo tu responsabilidad, perfil, catálogo con BONDDIA, BONDES F, BONOS M y UDIBONOS, rendimiento real neto, XIRR contra Cetes e inflación, rebalanceo con umbral de 5 puntos, PPR), patrimonio que trabaja para ti, hitos, metas con probabilidad, simulador de 6 meses a 20 años con Monte Carlo, IA opcional y PIN.
**Libertad financiera** (hecha): escalera de micro-hitos con lo que gana tu dinero al mes (un café, una comida, un recibo, $1,000, el súper, una renta, hito 1 = tu sueldo, hito 2 = $100 mil), con el siguiente escalón como cifra principal; tu número para vivir de ello (ingreso × 12 ÷ retiro de 3, 4 o 5 %) separado de lo que gana tu dinero; plan con aportación inicial pequeña, empezar hoy o al bajar a 30 % de tu ingreso en pagos de deuda (calculado mes a mes con tu plan de salida), sumar lo que pagabas de deudas al terminarlas y aumento anual; capital por escalón a 8, 10 y 12 %; tabla de interés compuesto ($1 mil a $20 mil al mes, 4 a 12 %, 5 a 25 años); de deudas a inversión (colchón, 30 %, empezar, sin deudas); constancia (racha de meses seguidos aportando, últimos 12 meses, lo que pusiste y lo que ganó, con las aportaciones de Inversiones); reglas del sistema y lo que debes saber (rendimientos que varían, inflación, ISR y comisiones, liquidez, instituciones reguladas). Todo en pesos de hoy.


**Versión simple** (diciembre 2026): se quitaron de la app Fondo de emergencia, Libertad financiera, Metas, Presupuesto, Dinero recuperable, Revisión y cierre, los simuladores y el asistente con IA. Sus motores siguen en `src/shared` con sus pruebas, las tablas y los datos guardados se conservan, y las pantallas están en el historial de Git (commit a9ab301).

**Saldos y cobros**: "Ya me pagaron" guarda el depósito como movimiento y lo anota en `ingresos.cobros` (fecha → movimiento), igual que `gastosFijos.pagos`. La quincena termina en el siguiente cobro principal (`diasDeCobro`: un ingreso menor al 25 % del más grande no cuenta). Si una cuenta de débito o efectivo queda en negativo, `motivoFaltante` da 'saldo' y la app pide los saldos de hoy (`components/Saldos.tsx`) en vez de hablar de pagos pendientes.

**Navegación**: cuatro lugares (Inicio, Movimientos, Deudas y Más), arriba en iPad y escritorio y abajo en el teléfono. "Más" lista las demás pantallas por grupo (Cada quincena, Para crecer, Tu información), con una línea que dice para qué sirve cada una (sale de `GUIA`).

Las ideas tomadas de FORTUNA, y las que necesitan tu decisión (sincronización bancaria, nube), están en [IDEAS-FORTUNA.md](IDEAS-FORTUNA.md).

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

## 6. Decisiones pendientes

1. ~~Arquitectura, esquema y pantallas~~: confirmado.
2. Valores actuales de inflación, Banxico y Cetes; confirmar IVA, ISR y UMA (sección 5). Se pueden confirmar o editar en la pantalla Parámetros.
3. Convención de redondeo: alta precisión (actual, coincide con las pruebas) o redondeo mensual a centavos como el banco.
4. ~~GitHub Pages~~: activo en https://uziel1109.github.io/finanzas-os/ (cada push a `main` lo publica; el sitio solo sirve la app, no guarda datos).
5. Importar estados de cuenta en PDF (hoy: CSV; Excel se guarda como CSV).

## 7. Diseño de la interfaz

Estilo **Bento simple** (elegido por quien usa la app: "lo único que quiero ver es cuánto dinero tengo, cuánto debo, cuándo lo tengo que pagar y mi progreso"). Cuadros sin borde ni sombra, una idea por cuadro. La escalera de cinco etapas vive en "Tu camino".

- **Color**: cada color significa algo. Amarillo (`--brand`) = tu dinero, el día de hoy y la etapa actual; blanco (`--papel`) = lo que debes y el botón principal; verde (`--avance`) = lo que te pagan y lo que ya avanzaste; grafito (`--surface`) para lo demás, sobre fondo casi negro (`--bg`). Sin degradados. Naranja y rojo solo para alertas reales.
- **Tipografía**: una sola familia, Archivo (variable en peso y ancho), con números tabulares en las cifras. Texto de 14 px o más. La fuente va dentro de la app (sin internet).
- **Tema**: siempre oscuro (no hay selector de tema).
- **Navegación adaptable**: menú superior desde 700 px de ancho, con "Registrar gasto" y la Guía; por debajo, barra inferior de cuatro botones. En las pantallas que no están en el menú, un botón regresa a la pantalla de donde vienes.
- **Inicio bento**: un cuadro por pregunta. Amarillo = tu dinero (y el día de hoy); blanco = lo que debes; verde = lo que te pagan y lo que ya avanzaste. El calendario (`src/shared/calendario.ts`) junta gastos fijos, deudas, MSI y días de cobro; al tocar un día se marca "Ya lo pagué" (deudas y gastos fijos, con deshacer): sale de la cuenta que elijas y deja de restarse de lo que puedes gastar. La barra de progreso marca dónde terminas cada deuda (`hitosEnBarra`). En Deudas, un calendario de meses dice cuándo termina cada una. Las explicaciones largas quedan detrás del botón ⓘ del encabezado.
- **iPhone** (hasta 600 px): una columna, tarjetas compactas, pestañas en una fila que se desliza, segmentados en cuadrícula, campos de 16 px (Safari no hace zoom), márgenes del notch y la isla dinámica, y barras más bajas en horizontal. Las pruebas web corren en iPhone 13 y iPhone SE (320 px) y fallan si alguna pantalla se sale del ancho.
- **Componentes**: tarjetas, chips de estado, campos con `$` y `%`, interruptores, deslizador, control segmentado, avisos flotantes, anillo de progreso e ilustraciones vectoriales propias.
- **Gráficas**: énfasis: lo importante en amarillo y el contexto en grises (avalancha en amarillo, bola de nieve en blanco; en las barras por partes, lo libre en amarillo), con leyenda, montos dentro de los bloques cuando caben, información al pasar el cursor y vista de tabla.
- **Guía**: botón ? del menú superior, en "Más" y en Tus datos, con "Qué es cada cosa", "Conceptos" y "Novedades". Se abre sola la primera vez y cada vez que hay novedades sin ver; "Ver" lleva a lo nuevo y lo resalta. Para anunciar algo nuevo, agrega una entrada al principio de `NOVEDADES` en `src/renderer/src/ayuda/contenido.ts`.
- **Movimiento**: entradas suaves y un pulso en "Estás aquí"; se apagan con "reducir movimiento" del sistema.

Los tokens y componentes viven en `src/renderer/src/styles.css`.

## 8. Estructura del código

```
src/shared/       motor puro (sin Electron ni DOM)
  dinero.ts       centavos, lectura y formato, alta precisión, comparación en puntos base
  fechas.ts       meses y días locales
  parametros.ts   valores por defecto con fuente y fecha, avisos de caducidad
  indicadores.ts  resumen de gastos fijos y semáforo de 8 indicadores
  deudas.ts       costo real, clasificación, señales de espiral
  planDeudas.ts   simulación mes a mes: avalancha, bola de nieve, mínimo contra $X
  nivelSano.ts    5 condiciones y meses seguidos
  disponible.ts   dinero libre para gastar (dinero intocable) y "¿me alcanza?"
  diagnostico.ts  radiografía del mes: flujo, distribución, semáforo, hallazgos, plan con fechas, etapa
  salida.ts       plan de salida con tus deudas reales (estrategia, pago extra, colchón primero)
  consolidacion.ts ¿conviene consolidar o transferir el saldo?
  recordatorios.ts fechas de corte y pago, y archivo de calendario .ics
  etapas.ts       etapas 0 a 4, bloqueo de inversión, costo de invertir con deuda
  inversion.ts    valor futuro, rendimiento real, XIRR, proyección de patrimonio, patrimonio que trabaja, hitos
  frecuencias.ts  montos semanales, quincenales, bimestrales… a mensual
  respaldo.ts     respaldos cifrados con contraseña (WebCrypto)
  movimientos.ts  saldo real por cuenta, resumen del periodo, transferencias
  presupuesto.ts  base cero: propuesta, por asignar, semáforo
  quincena.ts     plan de cada día de pago
  fijos.ts        análisis de gastos fijos y guion de retención
  comercios.ts    normalizar descripciones bancarias y clave del comercio
  importacion.ts  CSV, fechas y montos mexicanos, huella, reglas que aprenden
  recurrentes.ts  cargos que se repiten y cobros dobles
  fugas.ts        dinero recuperable, plan de recorte y racha
  fondo.ts        fondo de emergencia
  patrimonio.ts   patrimonio neto e intereses pagados contra ganados
  revision.ts     revisión semanal e informe mensual
  libertad.ts     escalones, número de libertad, acumulación (espera, aumento anual, lo que liberas), umbral de deuda, racha
  portafolio.ts   perfil de inversionista, rendimiento real neto, XIRR, rebalanceo, PPR
  montecarlo.ts   simulación con semilla, probabilidad de meta, aportación necesaria
  exportar.ts     movimientos a CSV
  pin.ts          PIN (PBKDF2)
  ia/             resumen que se envía (agregado) y cliente de la API de Anthropic
  db/             esquema, LocalDB (sql.js) y canales comunes de datos
src/main/         proceso principal de Electron (archivo de la base, diálogos de archivo)
src/preload/      puente seguro
src/renderer/     interfaz React (pantallas, componentes, service worker, puente web con IndexedDB)
tests/            Vitest: aceptación y motor
e2e/              Playwright: escritorio y web (iPad)
```
