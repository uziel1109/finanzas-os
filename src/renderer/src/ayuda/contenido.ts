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
  { pagina: 'inversiones', grupo: 'Tu camino', que: 'Para cuando ya no tengas deudas caras.', puntos: ['Tu perfil de riesgo', 'Cetes, fondos y ahorro para el retiro', 'Se abre en la etapa 4'] },
  { pagina: 'movimientos', grupo: 'Día a día', que: 'Lo que entra y sale de tus cuentas.', puntos: ['Registra un gasto en segundos', 'Importa tu estado de cuenta (CSV)', 'Transferencias entre tus cuentas'] },
  { pagina: 'quincena', grupo: 'Día a día', que: 'Qué hacer con cada cobro.', puntos: ['Primero pagos, luego tu prioridad, luego para gastar', 'Marca cada paso cuando lo hagas'] },
  { pagina: 'fijos', grupo: 'Día a día', que: 'Lo que pagas cada mes sin pensar.', puntos: ['Renta, servicios, celular y suscripciones', 'Dónde recortar'] },
  { pagina: 'patrimonio', grupo: 'Tu camino', que: 'Lo que tienes menos lo que debes.', puntos: ['Guarda tu valor neto cada mes', 'La meta: que crezca en positivo'] },
  { pagina: 'datos', grupo: 'Configuración', que: 'Tus datos, respaldos y PIN.', puntos: ['Respaldo cifrado', 'Datos de mercado (Cetes, inflación)', 'Historial de cambios'] },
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
  { termino: 'Interés compuesto', que: 'Ganas intereses sobre tus intereses. Por eso el tiempo pesa más que el monto.' },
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
    id: '2026-12-21',
    fecha: 'Diciembre 2026 · App más simple',
    cosas: [
      { titulo: 'Menos pantallas', texto: 'Quedan solo 9: Inicio, Diagnóstico, Deudas, Inversiones, Patrimonio, Movimientos, Quincena, Gastos fijos y Tus datos.' },
      { titulo: 'Tus datos siguen ahí', texto: 'No se borró nada: lo que capturaste en otras pantallas se queda guardado.' },
      { titulo: 'Guarda tu patrimonio', texto: 'Un botón para guardar cuánto tienes cada mes y ver si sube.', pagina: 'patrimonio', selector: '[data-testid=guardar-mes]' },
      { titulo: 'Datos de mercado', texto: 'Cetes, inflación, IVA e ISR ahora se revisan desde Tus datos.', pagina: 'datos', selector: '[data-testid=ir-parametros]' },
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
