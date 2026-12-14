// Contenido de la Guía: para qué sirve cada pantalla, los conceptos en una línea y las novedades de cada versión.
// Para anunciar algo nuevo: agrega una entrada al principio de NOVEDADES con un id mayor (fecha). Al actualizar, la
// app abre la Guía en "Novedades" y marca como nuevo lo que no habías visto.
import type { Pagina } from '../App';

export interface EntradaGuia {
  pagina: Pagina;
  grupo: 'Tu camino' | 'Día a día' | 'Herramientas' | 'Configuración';
  /** Para qué sirve, en una línea. */
  que: string;
  /** Lo que puedes hacer ahí (2 o 3 puntos cortos). */
  puntos: string[];
}

export const GUIA: EntradaGuia[] = [
  { pagina: 'inicio', grupo: 'Tu camino', que: 'Tu resumen del día.', puntos: ['Cuánto puedes gastar hasta tu cobro', 'Tu próximo pago, lo que debes y tu colchón', 'Qué pagar a tus deudas este mes'] },
  { pagina: 'diagnostico', grupo: 'Tu camino', que: 'Tu radiografía: ingresos, gastos, deudas y dinero.', puntos: ['Captura o corrige tus datos en "Editar respuestas"', 'Cuánto te sobra al mes y tu semáforo', 'De aquí salen todos los cálculos'] },
  { pagina: 'deudas', grupo: 'Tu camino', que: 'Tu plan para salir de deudas.', puntos: ['Cuánto llevas pagado y cuándo terminas', 'Qué pagarle a cada deuda y marcar lo que pagas', 'Créditos de Mercado Pago: cuáles liquidar primero'] },
  { pagina: 'fondo', grupo: 'Tu camino', que: 'Tu dinero para imprevistos.', puntos: ['Meta: de 3 a 6 meses de gastos', 'Apartar o sacar del colchón', 'Dónde guardarlo y cuándo usarlo'] },
  { pagina: 'inversiones', grupo: 'Tu camino', que: 'Para cuando ya no tengas deudas caras.', puntos: ['Tu perfil de riesgo', 'Cetes, fondos y ahorro para el retiro', 'Se abre en la etapa 4'] },
  { pagina: 'libertad', grupo: 'Tu camino', que: 'Tu dinero trabajando, paso a paso: del primer café a vivir de tus inversiones.', puntos: ['Tu escalera de micro-hitos', 'Cuándo bajas a 30 % de deuda para empezar', 'Tabla de interés compuesto y tu constancia'] },
  { pagina: 'metas', grupo: 'Tu camino', que: 'Ahorros con fecha: viaje, enganche, retiro.', puntos: ['Cuánto apartar al mes', 'Cuánto llevas de cada una'] },
  { pagina: 'movimientos', grupo: 'Día a día', que: 'Lo que entra y sale de tus cuentas.', puntos: ['Registra un gasto en segundos', 'Importa tu estado de cuenta (CSV)', 'Transferencias entre tus cuentas'] },
  { pagina: 'presupuesto', grupo: 'Día a día', que: 'Cada peso con un trabajo, antes de que empiece el mes.', puntos: ['Propuesta desde tu diagnóstico', 'Avisa cuando te acercas al límite'] },
  { pagina: 'quincena', grupo: 'Día a día', que: 'Qué hacer con cada cobro.', puntos: ['Primero pagos, luego tu prioridad, luego para gastar', 'Marca cada paso cuando lo hagas'] },
  { pagina: 'fijos', grupo: 'Día a día', que: 'Lo que pagas cada mes sin pensar.', puntos: ['Renta, servicios, celular y suscripciones', 'Dónde recortar'] },
  { pagina: 'fugas', grupo: 'Día a día', que: 'Dinero que se te va sin notarlo.', puntos: ['Gastos hormiga y cargos repetidos', 'Cuánto podrías recuperar al mes'] },
  { pagina: 'revision', grupo: 'Día a día', que: '5 minutos a la semana y el cierre de mes.', puntos: ['Lista de la semana', 'Informe de cada mes'] },
  { pagina: 'patrimonio', grupo: 'Herramientas', que: 'Lo que tienes menos lo que debes.', puntos: ['Tu valor neto mes a mes', 'La meta: que crezca en positivo'] },
  { pagina: 'simulador', grupo: 'Herramientas', que: 'Prueba números de deudas sin guardar nada.', puntos: ['Compara avalancha y bola de nieve'] },
  { pagina: 'simInversion', grupo: 'Herramientas', que: 'Cuánto podría crecer tu dinero.', puntos: ['Rango probable, no una promesa'] },
  { pagina: 'asistente', grupo: 'Herramientas', que: 'Pregúntale a una IA sobre tus números (opcional).', puntos: ['Necesita tu propia clave'] },
  { pagina: 'parametros', grupo: 'Configuración', que: 'Datos del mercado: inflación, Cetes, IVA, ISR.', puntos: ['Confírmalos cada cierto tiempo'] },
  { pagina: 'datos', grupo: 'Configuración', que: 'Tus datos, respaldos y PIN.', puntos: ['Respaldo cifrado', 'Versión y actualizaciones', 'Historial de cambios'] },
];

export const CONCEPTOS: { termino: string; que: string }[] = [
  { termino: 'Para gastar', que: 'Lo que hay en tus cuentas menos los pagos con fecha y el súper, hasta tu próximo cobro.' },
  { termino: 'Colchón', que: '1 mes de gastos esenciales, aparte, para imprevistos. No es para gastar.' },
  { termino: 'Fondo de emergencia', que: 'De 3 a 6 meses de gastos. Se junta después de pagar las deudas caras.' },
  { termino: 'Etapas', que: '1 Estabilizar · 2 Saldar deudas · 3 Fondo de emergencia · 4 Invertir.' },
  { termino: 'Deuda tóxica, cara o manejable', que: 'Según lo que te cuesta al año: rojo, naranja o verde.' },
  { termino: 'Avalancha y bola de nieve', que: 'El dinero extra va a la deuda más cara (ahorras más) o a la más chica (terminas una antes).' },
  { termino: 'Pago extra', que: 'Lo que te sobra al mes y va a una deuda, además de los mínimos.' },
  { termino: 'Línea de créditos', que: 'Una deuda con muchos créditos adentro, como Mercado Pago.' },
  { termino: 'CAT', que: 'Lo que de verdad te cuesta un crédito al año, con comisiones.' },
  { termino: 'Vales', que: 'Solo sirven para el súper; no cuentan como efectivo.' },
  { termino: 'Totalero', que: 'Pagas la tarjeta completa cada mes y no pagas intereses.' },
  { termino: 'Número de libertad', que: 'Lo que necesitas invertido para vivir de ello: lo que quieres al mes × 12 ÷ 4 %.' },
  { termino: 'Interés compuesto', que: 'Ganas intereses sobre tus intereses. Por eso el tiempo pesa más que el monto.' },
  { termino: 'Lo que gana vs. lo que puedes gastar', que: 'Tu dinero gana su rendimiento, pero para que dure solo gastas la parte que no se come la inflación (≈ 4 %).' },
  { termino: 'Rendimiento real', que: 'Lo que ganas ya sin inflación, comisiones ni impuestos. Es el que importa.' },
  { termino: 'Patrimonio', que: 'Todo lo que tienes menos todo lo que debes.' },
  { termino: 'Dato · Cálculo · Estimación · Recomendación', que: 'De dónde sale cada número. Toca la etiqueta para ver la fórmula.' },
];

export interface Novedad {
  titulo: string;
  texto: string;
  pagina?: Pagina;
  /** Sección que hay que abrir para verla (su id). */
  seccion?: string;
  /** Lo que se resalta al llegar. */
  selector?: string;
}

/** De la más nueva a la más vieja. El id es la fecha de la versión (se compara como texto). */
export const NOVEDADES: { id: string; fecha: string; cosas: Novedad[] }[] = [
  {
    id: '2026-12-14c',
    fecha: 'Diciembre 2026 · Libertad financiera',
    cosas: [
      { titulo: 'Tu escalera', texto: 'Lo que gana tu dinero al mes, paso a paso: un café, una comida, un recibo… hasta tu sueldo y $100 mil.', pagina: 'libertad', seccion: 'lib-escalera', selector: '[data-testid=lib-escalera]' },
      { titulo: 'De deudas a inversión', texto: 'En qué mes tus pagos de deuda bajan a 30 % de tu ingreso para empezar a invertir.', pagina: 'libertad', seccion: 'lib-partida', selector: '[data-seccion=lib-partida]' },
      { titulo: 'Cuánto necesitas', texto: 'Capital para cada escalón a 8, 10 y 12 %, y para vivir de ello sin que se acabe.', pagina: 'libertad', seccion: 'lib-metas', selector: '[data-seccion=lib-metas]' },
      { titulo: 'Tu constancia', texto: 'Tu racha de meses seguidos aportando y cuánto ha ganado tu dinero.', pagina: 'libertad', seccion: 'lib-constancia', selector: '[data-seccion=lib-constancia]' },
      { titulo: 'Tabla de interés compuesto', texto: 'Cuánto juntas aportando de $1,000 a $20,000 al mes, de 5 a 25 años.', pagina: 'libertad', seccion: 'lib-interes', selector: '[data-seccion=lib-interes]' },
    ],
  },

  {
    id: '2026-12-14',
    fecha: 'Diciembre 2026',
    cosas: [
      { titulo: 'Guía de la app', texto: 'Toca ? cuando quieras para recordar qué es cada cosa.' },
      { titulo: 'Inicio como tablero', texto: 'Para gastar, próximo pago, lo que debes y tu colchón.', pagina: 'inicio', selector: '[data-testid=tablero]' },
      { titulo: 'Cifras grandes en Deudas', texto: 'Cuánto llevas pagado, lo que debes y cuándo terminas.', pagina: 'deudas', selector: '[data-testid=cifras-deudas]' },
      { titulo: 'Secciones que se abren', texto: 'Cerradas muestran solo su dato clave. Tócalas para ver el detalle.', pagina: 'deudas', selector: '[data-seccion=qh-pagos]' },
      { titulo: 'Marca tus pagos', texto: 'Lo que marcas como pagado ya no se resta de "Para gastar".', pagina: 'deudas', seccion: 'qh-pagos', selector: '[data-seccion=qh-pagos]' },
      { titulo: '¿Ya te pagaron?', texto: 'Si te depositan antes, cuenta hasta tu siguiente cobro.', pagina: 'inicio', seccion: 'dinero', selector: '[data-seccion=dinero]' },
      { titulo: 'Apartar y sacar del colchón', texto: 'Separa tu colchón o regrésalo a tu cuenta.', pagina: 'inicio', seccion: 'dinero', selector: '[data-testid=colchon-resumen]' },
      { titulo: 'Tus vales a la vista', texto: 'Aparecen junto a "Para gastar", sin sumarse al efectivo.', pagina: 'inicio', selector: '[data-testid=libre-vales]' },
      { titulo: 'Así baja lo que debes', texto: 'Gráfica mes a mes hasta llegar a cero.', pagina: 'deudas', seccion: 'grafica-salida', selector: '[data-seccion=grafica-salida]' },
      { titulo: 'Estilo oscuro', texto: 'Nuevo diseño con un solo color de acento.' },
    ],
  },
];

export const ULTIMA_NOVEDAD = NOVEDADES[0].id;
