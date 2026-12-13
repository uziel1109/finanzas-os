# FINANZAS OS

Primero ordenar y salir de deudas; después invertir.

FINANZAS OS es una app de finanzas personales para México, de escritorio (Windows, macOS, Linux) y web instalable en iPad. Funciona sin conexión y tus datos se quedan en tu equipo. Te guía por cinco etapas, en orden:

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

Lo siguiente de la fase 1: análisis de gastos fijos, movimientos, presupuesto y plan de la quincena.

**Pruébala:** versión web para iPad en https://uziel1109.github.io/finanzas-os/ (Safari → Compartir → Agregar a pantalla de inicio). Los instaladores de escritorio se generan en GitHub Actions. Detalles en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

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

### En el iPad

Abre la versión web en Safari y elige **Compartir → Agregar a pantalla de inicio**. Después abre sin conexión.

## Pruebas

```bash
npm run typecheck    # tipos
npm test             # pruebas unitarias y de aceptación (Vitest)
npm run test:e2e     # app de escritorio real con Playwright (en Linux sin pantalla: xvfb-run -a npm run test:e2e)
npm run test:web     # versión web emulando iPad (BROWSER=webkit para el motor de Safari)
```

Las pruebas de aceptación del prompt (`tests/aceptacion.test.ts`) verifican, entre otros:

- Deuda de $30,000 al 80 % pagando $3,000: 18 meses y $21,069.91 de intereses sin IVA; 20 meses y $29,785.96 con IVA.
- Avalancha contra bola de nieve con tres deudas y $4,000 al mes: $8,694.20 contra $9,786.82.
- $2,000 al mes al 10 % durante 10 años: $409,689.96.
- Rendimiento real de 10 % con 4 % de inflación: 5.77 % (Fisher).
- El módulo de inversión bloqueado mientras exista deuda revolvente cara.
- Los datos persisten al cerrar y reabrir, y restaurar un respaldo reproduce exactamente el mismo diagnóstico.

## Privacidad

- Sin telemetría y sin conexiones: la app de escritorio bloquea cualquier petición externa y la versión web solo carga sus propios archivos.
- Montos en centavos enteros; cálculos explicables (cada número dice si es DATO, CÁLCULO, ESTIMACIÓN o RECOMENDACIÓN).
- Respaldos cifrados con contraseña (PBKDF2 con 600,000 iteraciones + AES-256-GCM). Un respaldo del iPad se restaura en la computadora y al revés.
- Dónde están tus datos: en escritorio, en la carpeta de la app (`datos/finanzas.db`, con una copia de la versión anterior); en el iPad, en el almacenamiento del navegador. En iPad, agrégala a la pantalla de inicio para que Safari no borre los datos.

## Documentación

- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): decisiones técnicas, convenciones de cálculo, esquema de la base de datos y pantallas.
- [docs/IDEAS-FORTUNA.md](docs/IDEAS-FORTUNA.md): ideas tomadas de la especificación FORTUNA y decisiones pendientes.
