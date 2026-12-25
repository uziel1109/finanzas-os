// Contenido de la Guía: para qué sirve cada pantalla, los conceptos en una línea y las novedades de cada versión.
// Para anunciar algo nuevo: agrega una entrada al principio de NOVEDADES con un id mayor (fecha). Al actualizar, la
// app abre la Guía en "Novedades" y marca como nuevo lo que no habías visto.
import type { Pagina } from '../App';

/** Grupos de pantallas (los usa "Más" y la Guía), en orden. */
export const GRUPOS = ['Lo principal', 'Cada quincena', 'Para crecer', 'Tu información'] as const;

export interface EntradaGuia {
  pagina: Pagina;
  grupo: (typeof GRUPOS)[number];
  /** Para qué sirve, en una línea. */
  que: string;
  /** Lo que puedes hacer ahí (2 o 3 puntos cortos). */
  puntos: string[];
}

export const GUIA: EntradaGuia[] = [
  { pagina: 'inicio', grupo: 'Lo principal', que: 'Cuánto tienes, cuánto debes, cuándo pagas y tu progreso.', puntos: ['Toca un día del calendario para ver qué pagas', 'Marca "Ya lo pagué" ahí mismo', 'Toca "Tienes" para ver de dónde sale lo que puedes gastar'] },
  { pagina: 'movimientos', grupo: 'Lo principal', que: 'Lo que entra y sale de tus cuentas.', puntos: ['Registra un gasto en segundos', 'Importa tu estado de cuenta (CSV)', 'Transferencias entre tus cuentas'] },
  { pagina: 'deudas', grupo: 'Lo principal', que: 'Tu plan para salir de deudas.', puntos: ['Cuándo terminas cada una', 'Qué pagarle a cada deuda este mes', 'Créditos de Mercado Pago: cuáles liquidar primero'] },
  { pagina: 'mas', grupo: 'Lo principal', que: 'Todo lo demás, explicado en una línea.', puntos: ['Úsalo cuando lo necesites'] },
  { pagina: 'dinero', grupo: 'Cada quincena', que: 'De dónde sale lo que puedes gastar.', puntos: ['¿Me alcanza para…?', 'Pon tus saldos de hoy', 'Aparta o saca dinero de tu colchón'] },
  { pagina: 'quincena', grupo: 'Cada quincena', que: 'Qué hacer con cada cobro.', puntos: ['Primero pagos, luego tu prioridad, luego para gastar', 'Marca cada paso cuando lo hagas'] },
  { pagina: 'fijos', grupo: 'Cada quincena', que: 'Renta, servicios, celular y suscripciones.', puntos: ['Lo que pagas cada mes sin pensar', 'Dónde recortar'] },
  { pagina: 'camino', grupo: 'Para crecer', que: 'En qué etapa vas y qué te falta para la siguiente.', puntos: ['Cinco etapas: de ordenar a invertir'] },
  { pagina: 'inversiones', grupo: 'Para crecer', que: 'Para cuando ya no tengas deudas caras.', puntos: ['Tu perfil de riesgo', 'Cetes, fondos y ahorro para el retiro', 'Se abre en la etapa 4'] },
  { pagina: 'patrimonio', grupo: 'Para crecer', que: 'Lo que tienes menos lo que debes.', puntos: ['Guarda tu valor neto cada mes', 'La meta: que crezca en positivo'] },
  { pagina: 'diagnostico', grupo: 'Tu información', que: 'Corrige lo que ganas, gastas, debes y tienes.', puntos: ['De aquí salen todos los cálculos', 'Cuánto te sobra al mes y tu semáforo'] },
  { pagina: 'datos', grupo: 'Tu información', que: 'Respaldo, PIN, datos de mercado y versión.', puntos: ['Respaldo cifrado', 'Datos de mercado (Cetes, inflación)', 'Versión y actualizaciones'] },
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
    id: '2026-12-25b',
    fecha: 'Diciembre 2026: tus saldos cuadran',
    cosas: [
      { titulo: 'Avisa si tu saldo no cuadra', texto: 'Si una cuenta sale en negativo, te pide lo que tienes hoy en vez de decir que te faltan pagos.', pagina: 'inicio', selector: '[data-testid=inicio-tienes]' },
      { titulo: '"Ya me pagaron" suma tu depósito', texto: 'Toca tu día de cobro en el calendario, confirma el monto y entra a tu cuenta.', pagina: 'inicio', selector: '[data-testid=calendario]' },
      { titulo: 'Cuenta hasta tu siguiente sueldo', texto: 'Un ingreso chico ya no corta la quincena, así que aparta todos los pagos que siguen.', pagina: 'dinero', selector: '[data-testid=cifras-dinero]' },
    ],
  },
  {
    id: '2026-12-25',
    fecha: 'Diciembre 2026: la app, más simple',
    cosas: [
      { titulo: 'Inicio con cuatro cuadros', texto: 'Cuánto tienes, cuánto debes, cuándo pagas y tu progreso.', pagina: 'inicio', selector: '[data-testid=inicio-tienes]' },
      { titulo: 'Tu calendario de pagos', texto: 'El monto de cada pago, en su día. Tócalo para marcar "Ya lo pagué"; en verde, cuando te pagan.', pagina: 'inicio', selector: '[data-testid=calendario]' },
      { titulo: 'Cuándo terminas cada deuda', texto: 'Un calendario de meses: en verde, el mes en que liquidas cada una.', pagina: 'deudas', selector: '[data-testid=meses-deuda]' },
      { titulo: 'Todo lo demás está en "Más"', texto: 'Plan de la quincena, Gastos fijos, Patrimonio y las demás, explicadas en una línea.', pagina: 'mas', selector: '[data-testid=mas-quincena]' },
      { titulo: 'De dónde sale "Puedes gastar"', texto: 'Toca el cuadro amarillo: ahí están también tu colchón, "¿me alcanza?" y "ya me pagaron".', pagina: 'dinero', selector: '[data-testid=cifras-dinero]' },
    ],
  },
  {
    id: '2026-12-21',
    fecha: 'Diciembre 2026: menos pantallas',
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
      { titulo: 'Inicio como tablero', texto: 'Para gastar, próximo pago, lo que debes y tu colchón.', pagina: 'inicio', selector: '[data-testid=inicio-tienes]' },
      { titulo: 'Cifras grandes en Deudas', texto: 'Cuánto llevas pagado, lo que debes y cuándo terminas.', pagina: 'deudas', selector: '[data-testid=cifras-deudas]' },
      { titulo: 'Secciones que se abren', texto: 'Cerradas muestran solo su dato clave. Tócalas para ver el detalle.', pagina: 'deudas', selector: '[data-seccion=qh-pagos]' },
      { titulo: 'Marca tus pagos', texto: 'Lo que marcas como pagado ya no se resta de "Para gastar".', pagina: 'deudas', seccion: 'qh-pagos', selector: '[data-seccion=qh-pagos]' },
      { titulo: '¿Ya te pagaron?', texto: 'Si te depositan antes, cuenta hasta tu siguiente cobro.', pagina: 'dinero', selector: '[data-testid=cifras-dinero]' },
      { titulo: 'Apartar y sacar del colchón', texto: 'Separa tu colchón o regrésalo a tu cuenta.', pagina: 'dinero', selector: '[data-testid=colchon-resumen]' },
      { titulo: 'Tus vales a la vista', texto: 'Aparecen junto a "Para gastar", sin sumarse al efectivo.', pagina: 'dinero', selector: '[data-testid=libre-vales]' },
      { titulo: 'Así baja lo que debes', texto: 'Gráfica mes a mes hasta llegar a cero.', pagina: 'deudas', seccion: 'grafica-salida', selector: '[data-seccion=grafica-salida]' },
      { titulo: 'Estilo oscuro', texto: 'Nuevo diseño con un solo color de acento.' },
    ],
  },
];

export const ULTIMA_NOVEDAD = NOVEDADES[0].id;
