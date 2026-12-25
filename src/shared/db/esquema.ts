// Esquema de la base de datos local. Montos en centavos enteros; tasas como fracción (0.72 = 72 %);
// fechas locales "AAAA-MM-DD" y meses "AAAA-MM". Cada tabla tiene además id, creado y actualizado.
import { col, type DefTabla, type FilaDe, type NuevaFilaDe } from './columnas';
import { CATEGORIAS_FIJO } from '../indicadores';
import { TIPOS_DEUDA } from '../deudas';
import { FRECUENCIAS } from '../frecuencias';
import { IDS_PARAMETROS } from '../parametros';

export const TIPOS_CUENTA = ['efectivo', 'debito', 'credito', 'inversion'] as const;
export const TIPOS_CATEGORIA = ['NECESIDAD', 'DESEO', 'AHORRO_INVERSION', 'DEUDA', 'INGRESO'] as const;
/** El dinero del negocio no es dinero personal disponible hasta descontar sus costos y obligaciones. */
export const AMBITOS = ['personal', 'negocio'] as const;
export const CATEGORIAS_INGRESO = ['sueldo', 'negocio', 'ventas', 'comisiones', 'rendimientos', 'extraordinario', 'prestacion', 'otro'] as const;
export const CLASES_MOVIMIENTO = ['gasto', 'ingreso', 'transferencia', 'pagoDeuda', 'inversion', 'retiro', 'devolucion', 'comision'] as const;
export const TIPOS_SOBRE = ['esenciales', 'obligaciones', 'deudas', 'emergencias', 'inversion', 'libre'] as const;
export const TIPOS_OBJETIVO = ['deudas', 'fondo', 'inversion', 'independencia', 'auto', 'vivienda', 'otro'] as const;

export const PERFILES_INVERSION = ['conservador', 'moderado', 'agresivo'] as const;
export const CLASES_ACTIVO = ['liquidez', 'rentaFija', 'rentaVariable', 'retiro'] as const;
export const TIPOS_INSTRUMENTO = ['gubernamental', 'fondo', 'bancario', 'sofipo', 'retiro', 'bolsa'] as const;
export const ISR_INSTRUMENTO = ['retencion', 'exento', 'ganancia10', 'diferido'] as const;

export interface PartidaQuincena {
  destino: string;
  monto: number;
  hecho: boolean;
}

const esMes = (id: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(id);

export const TABLAS = {
  perfil: {
    idPropio: true,
    validarId: (id: string) => id === 'perfil',
    columnas: {
      estabilidadIngreso: col.opcion(['estable', 'variable'] as const, 'estable'),
      mesesFondoObjetivo: col.entero({ defecto: 3, min: 1, max: 12 }),
      inicioPlan: col.mesOpc(),
      diagnosticoCompleto: col.bool(false),
      desbloqueoInversionManual: col.bool(false),
      /** Fecha y hora del último respaldo cifrado. */
      ultimoRespaldo: col.textoOpc(),
      /** Plan de salida de deudas: estrategia elegida. */
      estrategiaDeudas: col.opcion(['avalancha', 'bolaDeNieve'] as const, 'avalancha'),
      /** Pago extra mensual a deudas; vacío = tu sobrante del diagnóstico. */
      pagoExtraDeudas: col.centavosOpc({ min: 0 }),
      /** El pago extra empieza cuando completas tu colchón de 1 mes (recomendado). */
      extraDespuesColchon: col.bool(true),
      /** Perfil de inversionista (cuestionario). */
      perfilInversionista: col.opcionOpc(PERFILES_INVERSION),
      respuestasPerfil: col.jsonOpc<number[]>(),
      /** PIN opcional: bloqueo de pantalla (no cifra los datos). Hash PBKDF2 y sal en base64. */
      pinHash: col.textoOpc(),
      pinSal: col.textoOpc(),
      /** Minutos sin uso para volver a pedir el PIN. */
      pinMinutos: col.entero({ defecto: 5, min: 1, max: 120 }),
      /** Asistente con IA (opcional, apagado por defecto). */
      iaActiva: col.bool(false),
      ultimaRevisionSemanal: col.diaOpc(),
      /** Deuda que elegiste como prioridad para el pago extra (vacío = la estrategia decide). */
      deudaPrioritaria: col.textoOpc(),
      /** Día de cobro que ya te depositaron antes de tiempo: el dinero libre y la quincena cuentan hasta el siguiente. */
      cobroAdelantado: col.diaOpc(),
    },
  },
  parametros: {
    idPropio: true,
    validarId: (id: string) => (IDS_PARAMETROS as string[]).includes(id),
    columnas: {
      valor: col.real(),
      fuente: col.textoOpc(),
      /** Fecha del dato (no de la edición). */
      fechaDato: col.diaOpc(),
      confirmado: col.bool(true),
    },
  },
  ingresos: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(['fijo', 'variable'] as const, 'fijo'),
      categoria: col.opcion(CATEGORIAS_INGRESO, 'sueldo'),
      ambito: col.opcion(AMBITOS, 'personal'),
      /** Monto neto por periodo. */
      monto: col.centavos({ min: 0 }),
      frecuencia: col.opcion(FRECUENCIAS, 'quincenal'),
      diasPago: col.jsonOpc<number[]>(),
      cuentaId: col.refOpc('cuentas'),
      /** Prestación de uso limitado (vales de despensa, monedero de una tienda): no es efectivo disponible. */
      restringido: col.bool(false),
      /** Si es restringido: 'esenciales' (súper, farmacia: cubre gastos necesarios) u 'otro' (una tienda o servicio). */
      usoPermitido: col.opcionOpc(['esenciales', 'otro'] as const),
      activo: col.bool(true),
      /** Cobros que ya te depositaron ("2026-12-15") y el movimiento con el que entraron (null si ya estaban en tu saldo). */
      cobros: col.jsonOpc<Record<string, string | null>>(),
    },
  },
  cuentas: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(TIPOS_CUENTA),
      institucion: col.textoOpc(),
      limiteCredito: col.centavosOpc({ min: 0 }),
      saldoInicial: col.centavos({ defecto: 0 }),
      fechaSaldoInicial: col.diaOpc(),
      /** Momento en que se capturó el saldo: los movimientos de ese día registrados después sí cuentan. */
      saldoCapturado: col.textoOpc(),
      deudaId: col.refOpc('deudas'),
      /** Dinero apartado para el colchón o el fondo de emergencia. */
      esColchon: col.bool(false),
      /** Monedero de vales o prestación con uso limitado. */
      restringida: col.bool(false),
      ambito: col.opcion(AMBITOS, 'personal'),
      archivada: col.bool(false),
    },
  },
  categorias: {
    columnas: {
      nombre: col.texto(),
      padreId: col.refOpc('categorias'),
      tipo: col.opcion(TIPOS_CATEGORIA),
      /** Cuenta para los gastos esenciales (colchón y fondo de emergencia). */
      esencial: col.bool(false),
      orden: col.entero({ defecto: 0 }),
      archivada: col.bool(false),
    },
  },
  gastosFijos: {
    columnas: {
      nombre: col.texto(),
      categoria: col.opcion(CATEGORIAS_FIJO),
      monto: col.centavos({ min: 0 }),
      frecuencia: col.opcion(FRECUENCIAS, 'mensual'),
      esencial: col.bool(true),
      diaCargo: col.enteroOpc({ min: 1, max: 31 }),
      cuentaId: col.refOpc('cuentas'),
      finContrato: col.diaOpc(),
      renovacion: col.diaOpc(),
      /** Qué incluye el plan: GB, minutos, velocidad, canales… */
      detallePlan: col.jsonOpc<Record<string, unknown>>(),
      /** Uso real: GB al mes, servicios que sí usas… */
      usoReal: col.jsonOpc<Record<string, unknown>>(),
      ultimoUso: col.diaOpc(),
      notas: col.textoOpc(),
      ambito: col.opcion(AMBITOS, 'personal'),
      activo: col.bool(true),
      /** Meses que ya pagaste ("2026-12") y el movimiento con el que salió (null si ya lo habías descontado). */
      pagos: col.jsonOpc<Record<string, string | null>>(),
    },
  },
  deudas: {
    columnas: {
      acreedor: col.texto(),
      tipo: col.opcion(TIPOS_DEUDA),
      saldo: col.centavos({ min: 0 }),
      fechaSaldo: col.diaOpc(),
      tasaAnual: col.real({ min: 0, max: 10 }),
      cat: col.realOpc({ min: 0, max: 50 }),
      cobraIva: col.bool(true),
      /** Pago mínimo por periodo (cada semana, quincena o mes). */
      pagoMinimo: col.centavos({ min: 0 }),
      periodicidad: col.opcion(['semanal', 'quincenal', 'mensual'] as const, 'mensual'),
      /** Días del mes en que se paga (p. ej. [15, 30] si es quincenal). */
      diasPago: col.jsonOpc<number[]>(),
      /** Intereses ya calculados en el contrato: el saldo los incluye y pagar antes no ahorra intereses. */
      interesesFijos: col.bool(false),
      plazoRestantePagos: col.enteroOpc({ min: 0, max: 1200 }),
      /** Pagos atrasados en los últimos 3 meses (para el nivel sano de deuda). */
      atrasosRecientes: col.entero({ defecto: 0, min: 0, max: 99 }),
      /** El saldo ha subido en los últimos meses (se sigue generando deuda nueva). */
      saldoCreciente: col.bool(false),
      /** Normalmente se paga solo el mínimo. */
      soloMinimo: col.bool(false),
      /** Se paga con otra tarjeta o con un préstamo. */
      pagadaConCredito: col.bool(false),
      ambito: col.opcion(AMBITOS, 'personal'),
      pagoNoIntereses: col.centavosOpc({ min: 0 }),
      limiteCredito: col.centavosOpc({ min: 0 }),
      cargosAnuales: col.centavosOpc({ min: 0 }),
      diaCorte: col.enteroOpc({ min: 1, max: 31 }),
      diaLimitePago: col.enteroOpc({ min: 1, max: 31 }),
      totalero: col.bool(false),
      cuentaId: col.refOpc('cuentas'),
      liquidada: col.diaOpc(),
      notas: col.textoOpc(),
      /** Cómo estaba la deuda antes de capturarle créditos (para poder quitarlos o moverlos sin perder nada). */
      antesDeLinea: col.jsonOpc<Record<string, unknown>>(),
      /** Lo más que has debido en esta deuda (para medir cuánto llevas pagado). */
      saldoInicial: col.centavosOpc({ min: 0 }),
    },
  },
  msi: {
    columnas: {
      descripcion: col.texto(),
      deudaId: col.refOpc('deudas'),
      mensualidad: col.centavos({ min: 0 }),
      totalMensualidades: col.entero({ min: 1, max: 60 }),
      primerMes: col.mes(),
    },
  },
  pagosDeuda: {
    indices: ['deudaId', 'fecha'],
    columnas: {
      deudaId: col.ref('deudas'),
      fecha: col.dia(),
      monto: col.centavos({ min: 0 }),
      aTiempo: col.bool(true),
      movimientoId: col.refOpc('movimientos'),
      /** Mes del plan al que corresponde (para las casillas de "ya lo pagué"). */
      periodo: col.mesOpc(),
      /** Este pago la liquidó (se puede deshacer). */
      liquido: col.bool(false),
      /** Línea con varios créditos: mensualidad de todos o liquidación de uno; ids de los créditos que tocó. */
      tipoLinea: col.opcionOpc(['mensualidad', 'liquidacion'] as const),
      subcreditos: col.jsonOpc<string[]>(),
    },
  },
  /** Créditos dentro de una línea (apps de préstamos): cada uno con su mensualidad y su fin. */
  subcreditos: {
    indices: ['deudaId'],
    columnas: {
      deudaId: col.ref('deudas'),
      nombre: col.texto(),
      solicitado: col.diaOpc(),
      mensualidad: col.centavos({ min: 0 }),
      /** La X de "mensualidad X de N": la próxima por pagar. */
      siguiente: col.entero({ min: 1, max: 600 }),
      total: col.entero({ min: 1, max: 600 }),
      faltaPagar: col.centavos({ min: 0 }),
      /** Lo que cuesta liquidarlo hoy, si tu app te lo muestra (con descuento de intereses). */
      paraLiquidar: col.centavosOpc({ min: 0 }),
      liquidado: col.diaOpc(),
    },
  },
  movimientos: {
    indices: ['fecha', 'cuentaId', 'categoriaId', 'transferenciaId'],
    columnas: {
      fecha: col.dia(),
      /** Negativo = sale dinero; positivo = entra. */
      monto: col.centavos(),
      cuentaId: col.ref('cuentas'),
      categoriaId: col.refOpc('categorias'),
      comercio: col.textoOpc(),
      nota: col.textoOpc(),
      origen: col.opcion(['manual', 'importado'] as const, 'manual'),
      /** Qué es: gasto, ingreso, transferencia propia, pago de deuda, inversión, retiro, devolución o comisión. */
      clase: col.opcionOpc(CLASES_MOVIMIENTO),
      tipoGasto: col.opcionOpc(['fijo', 'variable', 'extraordinario'] as const),
      metodoPago: col.textoOpc(),
      ambito: col.opcion(AMBITOS, 'personal'),
      /** Huella del renglón importado para detectar duplicados. */
      huella: col.textoOpc(),
      /** Las dos patas de una transferencia entre tus cuentas comparten este id: no cuentan como gasto ni ingreso. */
      transferenciaId: col.textoOpc(),
      deudaId: col.refOpc('deudas'),
    },
  },
  reglasCategoria: {
    columnas: {
      patron: col.texto(),
      categoriaId: col.ref('categorias'),
      prioridad: col.entero({ defecto: 0 }),
    },
  },
  mapeosImportacion: {
    columnas: {
      banco: col.texto(),
      columnas: col.json<Record<string, string>>(),
    },
  },
  presupuestos: {
    indices: ['periodo'],
    columnas: {
      /** "AAAA-MM" o "AAAA-MM-Q1" / "AAAA-MM-Q2". */
      periodo: col.texto(),
      categoriaId: col.refOpc('categorias'),
      concepto: col.textoOpc(),
      monto: col.centavos({ min: 0 }),
    },
  },
  planQuincena: {
    columnas: {
      fechaPago: col.dia(),
      partidas: col.json<PartidaQuincena[]>(),
    },
  },
  recortes: {
    columnas: {
      descripcion: col.texto(),
      montoMensual: col.centavos({ min: 0 }),
      desde: col.mes(),
      destino: col.opcion(['deudas', 'fondo', 'inversion'] as const, 'deudas'),
      activo: col.bool(true),
      /** Límite mensual para la categoría (plan de recorte de fugas). */
      categoriaId: col.refOpc('categorias'),
      limiteMensual: col.centavosOpc({ min: 0 }),
      /** De dónde salió: "fijo:<id>", "fuga:<id>"… */
      origen: col.textoOpc(),
    },
  },
  /** Gastos variables aproximados del diagnóstico (se afinan después con el registro real). */
  estimaciones: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(['necesario', 'deseo'] as const),
      montoMensual: col.centavos({ min: 0 }),
      categoriaId: col.refOpc('categorias'),
      orden: col.entero({ defecto: 0 }),
    },
  },
  /** Sobres digitales: dinero apartado para algo. El intocable no cuenta como dinero para gastar. */
  sobres: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(TIPOS_SOBRE),
      monto: col.centavos({ defecto: 0, min: 0 }),
      intocable: col.bool(true),
      cuentaId: col.refOpc('cuentas'),
      orden: col.entero({ defecto: 0 }),
    },
  },
  objetivos: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(TIPOS_OBJETIVO, 'otro'),
      montoObjetivo: col.centavos({ min: 1 }),
      fechaObjetivo: col.diaOpc(),
      prioridad: col.entero({ defecto: 3, min: 1, max: 5 }),
      aportado: col.centavos({ defecto: 0, min: 0 }),
      activo: col.bool(true),
      aportacionMensual: col.centavosOpc({ min: 0 }),
      /** Rendimiento anual esperado y volatilidad para estimar la probabilidad de llegar. */
      tasaAnual: col.realOpc({ min: 0, max: 1 }),
      volatilidad: col.realOpc({ min: 0, max: 1 }),
    },
  },
  fotosMensuales: {
    idPropio: true,
    validarId: esMes,
    columnas: {
      foto: col.json<Record<string, unknown>>(),
    },
  },
  /** Cierre de mes: informe mensual guardado. */
  cierresMes: {
    idPropio: true,
    validarId: esMes,
    columnas: {
      informe: col.json<Record<string, unknown>>(),
    },
  },
  /** Catálogo editable de instrumentos de inversión (tasas y datos por confirmar). */
  instrumentos: {
    columnas: {
      nombre: col.texto(),
      tipo: col.opcion(TIPOS_INSTRUMENTO),
      clase: col.opcion(CLASES_ACTIVO),
      tasaAnual: col.real({ min: 0, max: 1 }),
      comisionAnual: col.real({ defecto: 0, min: 0, max: 0.2 }),
      isr: col.opcion(ISR_INSTRUMENTO, 'retencion'),
      volatilidad: col.real({ defecto: 0, min: 0, max: 1 }),
      riesgo: col.opcion(['bajo', 'medio', 'alto'] as const, 'bajo'),
      liquidez: col.texto({ defecto: '' }),
      proteccion: col.texto({ defecto: '' }),
      fiscal: col.texto({ defecto: '' }),
      montoMinimo: col.textoOpc(),
      fuente: col.textoOpc(),
      fechaDato: col.diaOpc(),
      confirmado: col.bool(false),
      orden: col.entero({ defecto: 0 }),
      archivado: col.bool(false),
    },
  },
  /** Tus inversiones (posiciones) y su valor actual. */
  inversiones: {
    columnas: {
      nombre: col.texto(),
      instrumentoId: col.refOpc('instrumentos'),
      clase: col.opcion(CLASES_ACTIVO),
      valorActual: col.centavos({ defecto: 0, min: 0 }),
      fechaValor: col.diaOpc(),
      /** Aportaciones deducibles (PPR, Afore de largo plazo). */
      deducible: col.bool(false),
      activo: col.bool(true),
    },
  },
  /** Aportaciones (positivo) y retiros (negativo) de cada inversión: con ellos se calcula tu rendimiento real (XIRR). */
  aportaciones: {
    indices: ['inversionId', 'fecha'],
    columnas: {
      inversionId: col.ref('inversiones'),
      fecha: col.dia(),
      monto: col.centavos(),
    },
  },
  /** Historial de cambios: qué se agregó, cambió o borró (lo escribe la base sola). */
  historial: {
    columnas: {
      tabla: col.texto(),
      filaId: col.textoOpc(),
      accion: col.opcion(['alta', 'cambio', 'baja'] as const),
      resumen: col.textoOpc(),
    },
  },
} satisfies Record<string, DefTabla>;

export type Tabla = keyof typeof TABLAS;
export type Fila<T extends Tabla> = FilaDe<(typeof TABLAS)[T]>;
export type NuevaFila<T extends Tabla> = NuevaFilaDe<(typeof TABLAS)[T]>;
export const NOMBRES_TABLAS = Object.keys(TABLAS) as Tabla[];

export function esTabla(t: unknown): t is Tabla {
  return typeof t === 'string' && Object.prototype.hasOwnProperty.call(TABLAS, t);
}

/** Validaciones adicionales que no caben en el tipo de columna. */
export const VALIDACIONES: Partial<Record<Tabla, (fila: Record<string, unknown>) => string | null>> = {
  presupuestos: (f) => (/^\d{4}-(0[1-9]|1[0-2])(-Q[12])?$/.test(String(f.periodo)) ? null : 'El periodo debe ser AAAA-MM o AAAA-MM-Q1/Q2.'),
  msi: (f) => (Number(f.mensualidad) > 0 ? null : 'La mensualidad debe ser mayor que cero.'),
};

/** Sobres con los que empieza la app (en cero; el plan de la quincena los llena). */
export const SOBRES_INICIALES: { nombre: string; tipo: (typeof TIPOS_SOBRE)[number]; intocable: boolean }[] = [
  { nombre: 'Gastos esenciales', tipo: 'esenciales', intocable: true },
  { nombre: 'Obligaciones', tipo: 'obligaciones', intocable: true },
  { nombre: 'Pago extra a deudas', tipo: 'deudas', intocable: true },
  { nombre: 'Fondo de emergencia', tipo: 'emergencias', intocable: true },
  { nombre: 'Inversión', tipo: 'inversion', intocable: true },
  { nombre: 'Dinero libre', tipo: 'libre', intocable: false },
];

/** Categorías con las que empieza la app (se pueden editar). */
export const CATEGORIAS_INICIALES: { nombre: string; tipo: (typeof TIPOS_CATEGORIA)[number]; esencial: boolean }[] = [
  { nombre: 'Sueldo', tipo: 'INGRESO', esencial: false },
  { nombre: 'Ingresos del negocio', tipo: 'INGRESO', esencial: false },
  { nombre: 'Otros ingresos', tipo: 'INGRESO', esencial: false },
  { nombre: 'Vivienda', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Luz, agua y gas', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Telefonía e internet', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Supermercado', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Transporte', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Salud', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Educación', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Seguros', tipo: 'NECESIDAD', esencial: true },
  { nombre: 'Comida fuera y a domicilio', tipo: 'DESEO', esencial: false },
  { nombre: 'Café y antojos', tipo: 'DESEO', esencial: false },
  { nombre: 'Streaming y suscripciones', tipo: 'DESEO', esencial: false },
  { nombre: 'Entretenimiento', tipo: 'DESEO', esencial: false },
  { nombre: 'Ropa y cuidado personal', tipo: 'DESEO', esencial: false },
  { nombre: 'Compras en línea', tipo: 'DESEO', esencial: false },
  { nombre: 'Pago de deudas', tipo: 'DEUDA', esencial: true },
  { nombre: 'Intereses y comisiones', tipo: 'DEUDA', esencial: false },
  { nombre: 'Ahorro y fondo de emergencia', tipo: 'AHORRO_INVERSION', esencial: false },
  { nombre: 'Inversión y retiro', tipo: 'AHORRO_INVERSION', esencial: false },
  { nombre: 'Gastos del negocio', tipo: 'NECESIDAD', esencial: false },
  { nombre: 'Otros gastos', tipo: 'DESEO', esencial: false },
];

type InstrumentoInicial = Omit<NuevaFila<'instrumentos'>, 'id'> & { nombre: string; tipo: (typeof TIPOS_INSTRUMENTO)[number]; clase: (typeof CLASES_ACTIVO)[number]; tasaAnual: number };

/**
 * Catálogo inicial de instrumentos en México. Tasas y datos son supuestos POR CONFIRMAR: cada uno se edita con
 * su fuente y fecha. La volatilidad es una estimación para las simulaciones, no una promesa.
 */
export const INSTRUMENTOS_INICIALES: InstrumentoInicial[] = [
  { nombre: 'Cetes', tipo: 'gubernamental', clase: 'liquidez', tasaAnual: 0.07, isr: 'retencion', volatilidad: 0.005, riesgo: 'bajo', liquidez: 'Al vencimiento: 28, 91, 182 o 364 días', proteccion: 'Deuda del Gobierno Federal', fiscal: 'Retención anual de ISR sobre el capital', montoMinimo: '$100 en Cetesdirecto' },
  { nombre: 'BONDDIA', tipo: 'fondo', clase: 'liquidez', tasaAnual: 0.067, isr: 'retencion', volatilidad: 0.003, riesgo: 'bajo', liquidez: 'Diaria (vendes hoy, recibes el siguiente día hábil)', proteccion: 'Fondo que invierte en reportos de deuda gubernamental', fiscal: 'Retención anual de ISR sobre el capital', montoMinimo: 'Sin mínimo en Cetesdirecto' },
  { nombre: 'BONDES F', tipo: 'gubernamental', clase: 'rentaFija', tasaAnual: 0.072, isr: 'retencion', volatilidad: 0.01, riesgo: 'bajo', liquidez: 'Plazos de 1 a 5 años; tasa variable que sigue a la de Banxico', proteccion: 'Deuda del Gobierno Federal', fiscal: 'Retención anual de ISR sobre el capital', montoMinimo: '$100 en Cetesdirecto' },
  { nombre: 'BONOS M', tipo: 'gubernamental', clase: 'rentaFija', tasaAnual: 0.085, isr: 'retencion', volatilidad: 0.06, riesgo: 'medio', liquidez: 'Plazos de 3 a 30 años; pagan intereses cada 6 meses. Si vendes antes, el precio puede bajar', proteccion: 'Deuda del Gobierno Federal', fiscal: 'Retención anual de ISR sobre el capital', montoMinimo: '$100 en Cetesdirecto' },
  { nombre: 'UDIBONOS', tipo: 'gubernamental', clase: 'rentaFija', tasaAnual: 0.085, isr: 'retencion', volatilidad: 0.06, riesgo: 'medio', liquidez: 'Plazos de 3 a 30 años; en UDIs, protegidos contra la inflación', proteccion: 'Deuda del Gobierno Federal', fiscal: 'Retención anual de ISR; la ganancia por inflación también se considera', montoMinimo: '$100 en Cetesdirecto' },
  { nombre: 'Pagaré bancario', tipo: 'bancario', clase: 'liquidez', tasaAnual: 0.055, isr: 'retencion', volatilidad: 0, riesgo: 'bajo', liquidez: 'Al vencimiento: de 7 a 364 días', proteccion: 'IPAB: hasta 400,000 UDIS por persona y por banco', fiscal: 'Retención anual de ISR sobre el capital', montoMinimo: 'Varía por banco' },
  { nombre: 'SOFIPO', tipo: 'sofipo', clase: 'liquidez', tasaAnual: 0.1, isr: 'exento', volatilidad: 0, riesgo: 'medio', liquidez: 'Diaria o a plazo según el producto', proteccion: 'PROSOFIPO: hasta 25,000 UDIS por persona y por SOFIPO (solo autorizadas por la CNBV)', fiscal: 'Intereses exentos si tu saldo en SOFIPOs no pasa de 5 UMA anuales', montoMinimo: 'Desde $1 en varias' },
  { nombre: 'PPR (Plan Personal de Retiro)', tipo: 'retiro', clase: 'retiro', tasaAnual: 0.08, isr: 'diferido', volatilidad: 0.08, riesgo: 'medio', liquidez: 'Hasta los 65 años; retirar antes tiene retención de ISR', proteccion: 'Depende de la institución y de lo que compre el plan', fiscal: 'Deducible hasta 10 % de tus ingresos sin pasar de 5 UMA anuales', montoMinimo: 'Varía' },
  { nombre: 'Afore: aportación voluntaria', tipo: 'retiro', clase: 'retiro', tasaAnual: 0.08, isr: 'diferido', volatilidad: 0.07, riesgo: 'medio', liquidez: 'Corto plazo: retiros cada 2 a 6 meses. Largo plazo: hasta el retiro', proteccion: 'Regulada por la CONSAR', fiscal: 'Las de largo plazo son deducibles con el mismo tope del PPR', montoMinimo: 'Desde $50 en tiendas y apps' },
  { nombre: 'ETF de índice (casa de bolsa)', tipo: 'bolsa', clase: 'rentaVariable', tasaAnual: 0.1, isr: 'ganancia10', volatilidad: 0.16, riesgo: 'alto', liquidez: 'Días hábiles; el precio sube y baja todos los días', proteccion: 'Tus títulos están a tu nombre en la casa de bolsa; no hay garantía de rendimiento', fiscal: 'ISR de 10 % sobre la ganancia al vender', montoMinimo: 'El precio de un título' },
];
