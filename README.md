# FINANZAS OS

Primero ordenar y salir de deudas; después invertir.

FINANZAS OS es una app de finanzas personales para México, de escritorio (Windows, macOS, Linux) y web instalable en iPhone y iPad. Funciona sin conexión y tus datos se quedan en tu equipo. Te guía por cinco etapas, en orden:

0. **Diagnóstico**: ingresos, gastos, gastos fijos y deudas.
1. **Estabilizar**: cerrar el déficit, dejar de generar deuda y juntar un colchón de 1 mes.
2. **Saldar deudas**: liquidar las tóxicas y caras hasta el nivel sano de deuda.
3. **Fondo de emergencia**: de 3 a 6 meses de gastos esenciales.
4. **Invertir**: retiro, metas y largo plazo. Bloqueado hasta terminar la etapa 3.

> No es asesoría financiera regulada. La app calcula y propone; tú decides y ejecutas. No se conecta a bancos ni mueve dinero.

## Estado

Versión 0.1.0, **vista previa**. Ya incluye:

- **Diagnóstico guiado** en 6 pasos y su reporte: cuánto te sobra o falta al mes, en qué se va tu dinero, semáforo de 8 indicadores, tus 5 hallazgos más importantes y un plan con fechas.
- **Plan de salida de deudas** con tus deudas reales: fechas, estrategia, pago extra, nivel sano, señales de espiral, guion para negociar, consolidación, "¿acepto otro MSI?" y recordatorios para tu calendario.
- El motor de cálculo probado y el simulador de deudas (avalancha y bola de nieve).
- La base de datos local (SQLite) en escritorio y en iPad, con validación de cada dato.
- Parámetros editables con fuente y fecha, y avisos cuando un dato de mercado envejece.
- Respaldos cifrados con contraseña, restauración, exportación JSON y borrado total.
- Motor de "dinero intocable": lo que de verdad puedes gastar hasta tu próximo cobro y "¿me alcanza?".

**Día a día (fase 1)**

- **Movimientos**: registro rápido (monto, categoría y Enter), transferencias entre tus cuentas que no cuentan como gasto ni ingreso, pagos a deudas que bajan su saldo, saldos reales por cuenta, lista del mes con filtros y exportación a CSV.
- **Presupuesto base cero**: propuesta desde tu diagnóstico, la primera línea es la prioridad de tu etapa, "por asignar" hasta llegar a cero y semáforo por categoría con aviso al 80 %.
- **Plan de la quincena**: el día que cobras, en orden: pagos con fecha, tu prioridad y lo que te queda para gastar hasta el siguiente cobro, con casillas que se guardan.
- **Gastos fijos**: semáforo de vivienda y telecomunicaciones, TV + streaming, plataformas de más, planes de datos sobrados, membresías sin uso, renovación de renta, guion para retención y "marcar como hecho" (actualiza el gasto y anota lo que liberaste).

**Fase 2**

- **Dinero recuperable**: gastos hormiga, gustos, intereses y comisiones, suscripciones y cobros dobles; plan de recorte con las 3 fugas que más liberan y racha de semanas cumpliéndolo.
- **Importación de estados de cuenta en CSV** (coma, punto y coma o tabulador; fechas y montos de bancos mexicanos), columnas recordadas por banco, sin duplicados (huella por renglón) y **reglas de categoría que aprenden** de tus correcciones. Excel: guárdalo como CSV.
- **Cargos recurrentes** detectados (frecuencia, monto y próxima fecha), para pasarlos a tus gastos fijos.
- **Fondo de emergencia**: meta de 3 a 6 meses, avance, fecha estimada, dónde guardarlo y cuándo usarlo.
- **Patrimonio**: neto, evolución con tus cierres de mes, intereses que pagas contra los que ganas, dinero que trabaja para ti y proyección.
- **Revisión semanal y cierre de mes** con informe (imprimible) e **historial de cambios**.

**Fase 3**

- **Inversiones**: bloqueadas hasta la etapa 4 (o desbloqueo bajo tu responsabilidad mostrando lo que cuesta invertir debiendo), perfil de inversionista, catálogo editable (Cetes, BONDDIA, BONDES F, BONOS M, UDIBONOS, pagarés, SOFIPOs, PPR, Afore, ETF) con rendimiento real neto, portafolio con tu rendimiento real (XIRR) contra Cetes e inflación, rebalanceo y deducción estimada del PPR.
- **Metas** con aportación mensual necesaria y probabilidad de llegar.
- **Simulador de inversión** de 6 meses a 20 años con Monte Carlo (rango probable p10–p90) y tres escenarios.
- **Asistente con IA opcional** (apagado por defecto) con tu propia clave de Anthropic, vista previa obligatoria de lo que se envía y solo cifras agregadas por defecto.
- **PIN opcional** para bloquear la pantalla.

**Pruébala:** versión web para iPhone y iPad en https://uziel1109.github.io/finanzas-os/ (Safari → Compartir → Agregar a pantalla de inicio). Los instaladores de escritorio se generan en GitHub Actions. Detalles en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Instalar y usar

Requisitos: Node.js 22.

```bash
npm install
npm run dev          # app de escritorio en modo desarrollo
npm run build:web    # versión web en dist-web/
npm run preview:web  # sirve la versión web en local
```

Instaladores (se generan en `dist/`):

```bash
npm run dist:win     # Windows (instalador y portable)
npm run dist:mac     # macOS (.dmg)
npm run dist:linux   # Linux (AppImage y .deb)
```

En GitHub, los instaladores se generan al publicar una etiqueta `v*` (por ejemplo `v0.1.0`) o a mano desde Actions.

### En el iPhone o el iPad

Abre la versión web en Safari y elige **Compartir → Agregar a pantalla de inicio**. Después abre sin conexión, a pantalla completa. En el iPhone la navegación va abajo (Inicio, Movimientos, Quincena, Deudas y "Más"), los campos no hacen zoom al escribir y respeta el notch y la isla dinámica. Cada dispositivo guarda sus propios datos: para pasarlos de uno a otro usa un respaldo cifrado.

## Pruebas

```bash
npm run typecheck    # tipos
npm test             # pruebas unitarias y de aceptación (Vitest)
npm run test:e2e     # app de escritorio real con Playwright (en Linux sin pantalla: xvfb-run -a npm run test:e2e)
npm run test:web     # versión web emulando iPad y iPhone (BROWSER=webkit para el motor de Safari)
```

Las pruebas de aceptación del prompt (`tests/aceptacion.test.ts`) verifican, entre otros:

- Deuda de $30,000 al 80 % pagando $3,000: 18 meses y $21,069.91 de intereses sin IVA; 20 meses y $29,785.96 con IVA.
- Avalancha contra bola de nieve con tres deudas y $4,000 al mes: $8,694.20 contra $9,786.82.
- $2,000 al mes al 10 % durante 10 años: $409,689.96.
- Rendimiento real de 10 % con 4 % de inflación: 5.77 % (Fisher).
- El módulo de inversión bloqueado mientras exista deuda revolvente cara.
- Los datos persisten al cerrar y reabrir, y restaurar un respaldo reproduce exactamente el mismo diagnóstico.
- Una transferencia entre tus cuentas no cuenta como gasto ni como ingreso (prueba de aceptación 7, también en la prueba de escritorio).

## Privacidad

- Sin telemetría y sin conexiones: la app de escritorio bloquea cualquier petición externa y la versión web solo carga sus propios archivos.
- Única excepción, y solo si la activas: el asistente con IA envía tu pregunta y un resumen (que ves antes de enviar) a `api.anthropic.com` con tu clave. En escritorio la llamada sale del proceso principal y la clave se cifra con el llavero del sistema; en la web, con una llave no exportable del navegador. La clave no va en los respaldos.
- El PIN bloquea la pantalla; no cifra los datos (para eso están los respaldos cifrados).
- Montos en centavos enteros; cálculos explicables (cada número dice si es DATO, CÁLCULO, ESTIMACIÓN o RECOMENDACIÓN).
- Respaldos cifrados con contraseña (PBKDF2 con 600,000 iteraciones + AES-256-GCM). Un respaldo del iPad se restaura en la computadora y al revés.
- Dónde están tus datos: en escritorio, en la carpeta de la app (`datos/finanzas.db`, con una copia de la versión anterior); en el iPad, en el almacenamiento del navegador. En iPad, agrégala a la pantalla de inicio para que Safari no borre los datos.

## Documentación

- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): decisiones técnicas, convenciones de cálculo, esquema de la base de datos y pantallas.
- [docs/IDEAS-FORTUNA.md](docs/IDEAS-FORTUNA.md): ideas tomadas de la especificación FORTUNA y decisiones pendientes.
