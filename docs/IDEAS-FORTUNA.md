# Ideas tomadas de FORTUNA

FORTUNA es otra especificación de app de finanzas personales (de una conversación con ChatGPT). Se parece mucho a FINANZAS OS. Aquí está qué se adoptó, dónde entra y qué choca con los principios de FINANZAS OS.

Leyenda: **Hecho** = ya está en el código y probado · **Fase N** = se construye en esa fase · **Decisión** = necesita que elijas · **No** = choca con un principio.

## Adoptadas

| Idea de FORTUNA | En FINANZAS OS | Estado |
|---|---|---|
| **Dinero intocable**: nunca confundir el dinero que tienes con el que puedes gastar | `dineroLibre()`: del efectivo personal resta lo comprometido hasta el próximo cobro, los sobres intocables y una reserva para lo esencial. Deja fuera el colchón, los vales y el dinero del negocio | Hecho |
| "¿Puedo gastar $1,000 hoy?" | `meAlcanza()`: responde con lo libre hasta el próximo cobro, sin IA | Hecho |
| Sobres digitales (esenciales, obligaciones, deudas, emergencias, inversión, libre) | Tabla `sobres`, con 6 sobres iniciales; los intocables no cuentan como dinero para gastar | Hecho (base); el plan de la quincena dice cuánto apartar |
| Separar dinero personal y del negocio | Campo `ambito` (personal/negocio) en ingresos, cuentas, gastos fijos, deudas y movimientos; categorías "Ingresos del negocio" y "Gastos del negocio" | Hecho (base) |
| Prestaciones restringidas (vales de despensa, monedero de una tienda): no son efectivo | `ingresos.restringido` + `usoPermitido`, `cuentas.restringida`; los vales pueden cubrir la reserva de supermercado | Hecho (base y motor) |
| Pagos quincenales de deudas | `deudas.periodicidad` (semanal, quincenal o mensual) y `diasPago`; el plan usa el equivalente mensual | Hecho (base y motor) |
| "No asumir que pagar antes reduce intereses en todos los contratos" | `deudas.interesesFijos`: el saldo ya incluye intereses; en avalancha queda al final porque adelantarle no ahorra | Hecho (base y motor) |
| Plazo restante de cada crédito | `deudas.plazoRestantePagos` | Hecho (base) |
| Clasificar cada movimiento (gasto, ingreso, transferencia propia, pago de deuda, inversión, retiro, devolución, comisión) | `movimientos.clase`, `tipoGasto` (fijo, variable o extraordinario) y `metodoPago` | Hecho |
| Salud financiera explicable, sin calificación inventada | `resumenSalud()`: cuántos indicadores del semáforo están sanos, en alerta o críticos | Hecho (en el reporte del diagnóstico) |
| Objetivos (deudas, fondo, inversión, independencia, auto, vivienda) con prioridad | Tabla `objetivos`, pantalla Metas con probabilidad de llegar | Hecho |
| Proyección a 6 meses, 1, 3, 5, 10 y 20 años; aportaciones semanales, quincenales o mensuales; separar lo aportado de lo que rinde; valor real | `proyectarPatrimonio()` y `HORIZONTES_MESES` | Hecho (simulador de inversión y patrimonio) |
| **Patrimonio que trabaja para ti**: cuánto está invertido y cuánto produce al mes | `patrimonioQueTrabaja()` | Hecho (Patrimonio e Inversiones) |
| Hitos: primeros $10,000, $50,000 y $100,000 invertidos | Parámetros `hito_inversion_1..3` (editables) y `siguienteHito()` | Hecho |
| Fechas DD/MM/AAAA | `formatoFecha()`, ya usado en la interfaz | Hecho |
| Centro de decisiones: recomendaciones justificadas con tus datos ("gastaste $850 más en comida") | Hallazgos del diagnóstico, sugerencias de gastos fijos y plan de recorte, cada una con "marcar como hecho" o aceptar | Hecho |
| Dinero que estás perdiendo / Dinero recuperable: frecuencia, mensual, anual, ahorro potencial, prioridad y justificación | Pantalla Dinero recuperable | Hecho |
| Gastos atípicos, cargos duplicados, aprender de las correcciones | Importación CSV, cobros dobles y reglas que aprenden | Hecho |
| Importar estados de cuenta en PDF | Lectura local del PDF, sin enviarlo a nadie | Pendiente (hoy: CSV) |
| Informe mensual: patrimonio inicial y final, ingresos, gastos, ahorro, deudas liquidadas, intereses pagados, rendimientos | Cierre de mes con informe | Hecho |
| Más instrumentos: BONDDIA, BONDES F, BONOS M, UDIBONOS | Catálogo editable de inversiones, con fuente y fecha del dato | Hecho |
| Distinguir rendimiento garantizado, histórico, variable y proyectado | Etiquetas DATO / CÁLCULO / ESTIMACIÓN y "por confirmar" en el catálogo | Hecho |
| Respuestas de la IA con diagnóstico, evidencia, acción, impacto, riesgo, supuestos y fecha | Asistente con IA opcional: responde con el resumen del motor y marca cada número | Hecho |
| Registro de modificaciones | Historial local de cambios | Hecho |

## Requieren tu decisión

| Idea de FORTUNA | Por qué choca | Opciones |
|---|---|---|
| **Sincronización bancaria automática** (Belvo, Finerio Connect) | FINANZAS OS promete "sin conexión directa a bancos". Además, esos servicios piden contrato, tienen costo y necesitan un servidor que guarde las llaves del proveedor | A) Seguir sin bancos: importar CSV, Excel o PDF (recomendado para empezar). B) Agregar después un conector opcional y apagado por defecto |
| **Servidor en la nube** (Next.js, Supabase/PostgreSQL, Vercel, inicio de sesión) | FINANZAS OS es local y sin conexión: tus datos no salen de tu equipo | A) Seguir local (actual). B) Nube opcional, con costo mensual y tus datos en un servidor |
| Mismos datos en el iPad y en la computadora | Hoy se pasan con un respaldo cifrado | A) Seguir con respaldos. B) Archivo cifrado en una carpeta de iCloud Drive u OneDrive, sin servidor propio |

## No se adoptan

| Idea | Motivo |
|---|---|
| Paleta violeta y turquesa | FINANZAS OS ya tiene su identidad (azul petróleo y rosa) |
| Cifras personales de referencia incluidas en el prompt | No se copian al código: el diagnóstico guiado te las pedirá y se guardan solo en tu equipo |
