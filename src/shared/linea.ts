// Línea de crédito con muchos créditos adentro (apps de préstamos, compras a meses, transferencias a crédito).
// Cada crédito tiene su mensualidad y su fin. Aquí: leerlos de un CSV, el calendario de pagos de la línea y la
// estrategia para liquidarlos sin perder liquidez: primero el colchón para imprevistos (si no, vuelves a usar la
// línea y empieza otra vez el ciclo), después liquidar los créditos que más pago mensual liberan por cada peso.
import { sumar, type Centavos } from './dinero';
import { sumarMeses, type Dia, type Mes } from './fechas';
import { leerFecha, leerImporte, parsearCsv } from './importacion';
import { normalizarTexto } from './comercios';

export interface Subcredito {
  id: string;
  nombre: string;
  mensualidad: Centavos;
  /** Mensualidades que faltan, contando la próxima. */
  restantes: number;
  /** Lo que falta pagar si sigues el calendario (mensualidad × restantes). */
  faltaPagar: Centavos;
  /** Lo que cuesta liquidarlo hoy, si tu app te lo muestra con descuento de intereses. */
  paraLiquidar?: Centavos | null;
}

/** Mensualidad "X de N" → mensualidades que faltan, contando la X. */
export const restantesDe = (siguiente: number, total: number) => Math.max(0, total - siguiente + 1);

/** Pago de la línea en cada mes si no adelantas nada (índice 0 = la próxima mensualidad). */
export function calendarioLinea(subs: readonly Subcredito[]): Centavos[] {
  const n = Math.max(0, ...subs.map((s) => s.restantes));
  return Array.from({ length: n }, (_, k) => sumar(subs.filter((s) => s.restantes > k).map((s) => s.mensualidad)));
}

/** Costo de liquidarlo justo después de pagar la mensualidad de este mes. */
export function costoLiquidar(s: Subcredito, tasaMensual: number | null): Centavos {
  const quedan = s.restantes - 1;
  if (quedan <= 0) return 0;
  if (s.paraLiquidar !== null && s.paraLiquidar !== undefined) return Math.max(0, s.paraLiquidar - s.mensualidad);
  if (!tasaMensual || tasaMensual <= 0) return s.mensualidad * quedan;
  // Valor presente de las mensualidades que quedan (ESTIMACIÓN del descuento de intereses).
  return Math.round(s.mensualidad * ((1 - Math.pow(1 + tasaMensual, -quedan)) / tasaMensual));
}

export interface EntradaEstrategia {
  subs: readonly Subcredito[];
  /** Mes de la próxima mensualidad. */
  mesInicio: Mes;
  /** Dinero de hoy que puedes usar sin tocar tu colchón ni lo ya comprometido. */
  disponibleHoy: Centavos;
  /** Lo que puedes poner cada mes además de las mensualidades. */
  extraMensual: Centavos;
  /** Lo que falta para tu colchón de imprevistos: se junta antes de adelantar. */
  colchonFalta: Centavos;
  /** Seguir pagando lo mismo aunque terminen créditos (lo liberado se usa para liquidar los siguientes). */
  mantenerPago: boolean;
  /** Tasa anual de la línea para estimar el descuento al liquidar (null = sin descuento: costo = falta pagar). */
  tasaAnual: number | null;
}

export interface Liquidacion {
  id: string;
  nombre: string;
  costo: Centavos;
  libera: Centavos;
  ahorro: Centavos;
}

export interface MesLinea {
  mes: Mes;
  /** Mensualidades que pagas ese mes. */
  mensualidades: Centavos;
  aColchon: Centavos;
  liquidar: Liquidacion[];
  /** Lo que llevas juntado para el siguiente crédito. */
  apartado: Centavos;
  /** Créditos que siguen vivos al terminar el mes. */
  vivos: number;
}

export interface EstrategiaLinea {
  meses: MesLinea[];
  /** Último mes con pagos (sin adelantar / con la estrategia). */
  finNatural: Mes | null;
  fin: Mes | null;
  totalNatural: Centavos;
  total: Centavos;
  ahorro: Centavos;
  /** Pago de la línea mes a mes: sin adelantar y con la estrategia. */
  pagoNatural: Centavos[];
  pago: Centavos[];
  /** El siguiente crédito a liquidar y cuánto falta juntar. */
  siguiente: { id: string; nombre: string; costo: Centavos; falta: Centavos } | null;
}

/** Orden de liquidación: más pago mensual liberado por peso; si empatan, el más barato (cierras más créditos). */
export function ordenLiquidacion(subs: readonly Subcredito[], tasaMensual: number | null): Subcredito[] {
  return [...subs]
    .filter((s) => s.restantes > 1)
    .sort((a, b) => {
      const ca = costoLiquidar(a, tasaMensual);
      const cb = costoLiquidar(b, tasaMensual);
      const ra = a.mensualidad / Math.max(1, ca);
      const rb = b.mensualidad / Math.max(1, cb);
      if (Math.abs(ra - rb) > 1e-9) return rb - ra;
      return ca - cb;
    });
}

export function estrategiaLinea(e: EntradaEstrategia): EstrategiaLinea {
  const tasaM = e.tasaAnual && e.tasaAnual > 0 ? Math.pow(1 + e.tasaAnual, 1 / 12) - 1 : null;
  const pagoNatural = calendarioLinea(e.subs);
  const totalNatural = sumar(e.subs.map((s) => s.faltaPagar));
  // Estado: mensualidades que le quedan a cada crédito.
  const vivos = new Map(e.subs.filter((s) => s.restantes > 0).map((s) => [s.id, { ...s }]));
  const base = pagoNatural[0] ?? 0;
  let colchon = e.colchonFalta;
  let apartado = 0;
  let total = 0;
  let ahorro = 0;
  const meses: MesLinea[] = [];
  const pago: Centavos[] = [];
  for (let k = 0; vivos.size > 0 && k < 120; k++) {
    // 1. Mensualidades del mes.
    const mensualidades = sumar([...vivos.values()].map((s) => s.mensualidad));
    total += mensualidades;
    pago.push(mensualidades);
    for (const s of vivos.values()) s.restantes -= 1;
    for (const [id, s] of vivos) if (s.restantes <= 0) vivos.delete(id);
    // 2. Dinero para adelantar: el de hoy (solo el primer mes), el extra y lo que liberan los créditos que terminan.
    let dinero = (k === 0 ? e.disponibleHoy : 0) + e.extraMensual + (e.mantenerPago ? Math.max(0, base - mensualidades) : 0);
    // 3. Primero el colchón.
    const aColchon = Math.min(colchon, dinero);
    colchon -= aColchon;
    dinero -= aColchon;
    apartado += dinero;
    // 4. Liquidar créditos completos en orden mientras alcance.
    const liquidar: Liquidacion[] = [];
    for (const s of ordenLiquidacion([...vivos.values()].map((x) => ({ ...x, restantes: x.restantes + 1 })), tasaM)) {
      const costo = costoLiquidar(s, tasaM);
      if (costo > apartado) break;
      apartado -= costo;
      total += costo;
      const sinDescuento = s.mensualidad * (s.restantes - 1);
      ahorro += sinDescuento - costo;
      liquidar.push({ id: s.id, nombre: s.nombre, costo, libera: s.mensualidad, ahorro: sinDescuento - costo });
      vivos.delete(s.id);
    }
    meses.push({ mes: sumarMeses(e.mesInicio, k), mensualidades, aColchon, liquidar, apartado, vivos: vivos.size });
  }
  const restantes = ordenLiquidacion([...e.subs].filter((s) => vivos.has(s.id)), tasaM);
  const sig = meses.length && vivos.size ? restantes[0] : ordenLiquidacion(e.subs, tasaM).find((s) => !meses.some((m) => m.liquidar.some((l) => l.id === s.id))) ?? null;
  return {
    meses,
    finNatural: pagoNatural.length ? sumarMeses(e.mesInicio, pagoNatural.length - 1) : null,
    fin: meses.length ? meses[meses.length - 1].mes : null,
    totalNatural,
    total,
    ahorro,
    pagoNatural,
    pago,
    siguiente: sig ? { id: sig.id, nombre: sig.nombre, costo: costoLiquidar(sig, tasaM), falta: Math.max(0, costoLiquidar(sig, tasaM) - (meses[0]?.apartado ?? 0)) } : null,
  };
}

export interface FilaCredito {
  nombre: string;
  solicitado: Dia | null;
  mensualidad: Centavos;
  siguiente: number;
  total: number;
  faltaPagar: Centavos;
  paraLiquidar: Centavos | null;
}

/**
 * Lee los créditos de un CSV o texto pegado. Columnas (con encabezado, en cualquier orden):
 * nombre, solicitado (fecha), mensualidad, siguiente (la X de "X de N"), total (la N), falta_pagar (opcional),
 * para_liquidar (opcional). Si falta "falta_pagar" se calcula: mensualidad × mensualidades que faltan.
 */
export function leerCreditosCsv(texto: string): { creditos: FilaCredito[]; errores: string[] } {
  const filas = parsearCsv(texto);
  if (filas.length < 2) return { creditos: [], errores: ['No encontré renglones. La primera línea debe tener los nombres de las columnas.'] };
  const enc = filas[0].map((h) => normalizarTexto(h).replace(/ /g, '_'));
  const col = (...nombres: string[]) => enc.findIndex((h) => nombres.some((n) => h === n || h.startsWith(n)));
  const iN = col('nombre', 'concepto', 'descripcion');
  const iS = col('solicitado', 'fecha');
  const iM = col('mensualidad', 'cuota', 'pago');
  const iX = col('siguiente', 'mensualidad_actual', 'numero');
  const iT = col('total', 'plazo', 'de');
  const iF = col('falta_pagar', 'falta', 'saldo');
  const iL = col('para_liquidar', 'liquidar');
  const errores: string[] = [];
  if (iN < 0 || iM < 0 || iX < 0 || iT < 0) return { creditos: [], errores: ['Faltan columnas: nombre, mensualidad, siguiente y total.'] };
  const creditos: FilaCredito[] = [];
  filas.slice(1).forEach((r, k) => {
    const n = k + 2;
    const mensualidad = leerImporte(r[iM] ?? '');
    const siguiente = Number(r[iX]);
    const total = Number(r[iT]);
    if (mensualidad === null || mensualidad <= 0 || !Number.isInteger(siguiente) || !Number.isInteger(total) || siguiente < 1 || total < siguiente) {
      errores.push(`Renglón ${n}: revisa mensualidad, siguiente y total.`);
      return;
    }
    const falta = iF >= 0 && (r[iF] ?? '').trim() ? leerImporte(r[iF]) : null;
    const liq = iL >= 0 && (r[iL] ?? '').trim() ? leerImporte(r[iL]) : null;
    creditos.push({
      nombre: (r[iN] ?? '').trim() || `Crédito ${n - 1}`,
      solicitado: iS >= 0 ? leerFecha(r[iS] ?? '', /^\d{4}/.test(r[iS] ?? '') ? 'YMD' : 'DMY') : null,
      mensualidad,
      siguiente,
      total,
      faltaPagar: falta !== null && falta > 0 ? falta : mensualidad * restantesDe(siguiente, total),
      paraLiquidar: liq !== null && liq > 0 ? liq : null,
    });
  });
  return { creditos, errores };
}

// ---------------------------------------------------------------------------------------------------------
// La app aprende de tus liquidaciones: con lo que de verdad te cobraron, calcula la tasa con la que te descuentan
// intereses y la usa para estimar las siguientes (en vez del CAT, que incluye comisiones e IVA).

/** Valor presente de r mensualidades de m (la primera dentro de un mes) a una tasa mensual i. */
const valorPresente = (m: number, r: number, i: number) => (i <= 0 ? m * r : m * ((1 - Math.pow(1 + i, -r)) / i));

/**
 * Tasa anual implícita: con qué tasa tu app descontó intereses al liquidar un crédito al que le quedaban
 * `restantes` mensualidades de `mensualidad` y por el que pagaste `pagado`. 0 si no hubo descuento; null si no se puede.
 */
export function tasaImplicita(mensualidad: Centavos, restantes: number, pagado: Centavos): number | null {
  if (mensualidad <= 0 || restantes < 1 || pagado <= 0) return null;
  const total = mensualidad * restantes;
  if (pagado >= total) return 0;
  if (pagado < mensualidad) return null;
  // Con la primera mensualidad casi vencida, solo se descuentan las demás.
  const objetivo = pagado - mensualidad;
  if (restantes === 1) return null;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 100; k++) {
    const mid = (lo + hi) / 2;
    if (valorPresente(mensualidad, restantes - 1, mid) > objetivo) lo = mid;
    else hi = mid;
  }
  return Math.pow(1 + (lo + hi) / 2, 12) - 1;
}

export interface Observacion {
  mensualidad: Centavos;
  restantes: number;
  pagado: Centavos;
}

/** Tasa aprendida de tus liquidaciones (la mediana, para que un dato raro no la mueva). null sin datos. */
export function tasaAprendida(obs: readonly Observacion[]): number | null {
  const t = obs.map((o) => tasaImplicita(o.mensualidad, o.restantes, o.pagado)).filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (!t.length) return null;
  const k = Math.floor(t.length / 2);
  return t.length % 2 ? t[k] : (t[k - 1] + t[k]) / 2;
}

// ---------------------------------------------------------------------------------------------------------
// Cómo estaba una deuda antes de capturarle créditos (para quitarlos o moverlos a otra sin perder nada).

export interface AntesDeLinea {
  saldo?: Centavos;
  pagoMinimo?: Centavos;
  periodicidad?: 'semanal' | 'quincenal' | 'mensual';
  interesesFijos?: boolean;
  fechaSaldo?: Dia | null;
}

interface EntradaHistorial {
  tabla: string;
  filaId: string | null;
  accion: string;
  creado: string;
  resumen: string | null;
}

const PERIODOS = ['semanal', 'quincenal', 'mensual'] as const;
const dineroDeTexto = (t: string): Centavos | null => {
  const m = t.trim().match(/^\$?([\d,]+)\.(\d{2})$/);
  return m ? Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]) : null;
};

/**
 * Valores de la deuda antes de capturarle créditos, leídos del historial de cambios ("Nombre · campo: antes →
 * después; ..."): el primer cambio de su pago desde que se guardaron los créditos. null si no hay.
 */
export function antesDesdeHistorial(historial: readonly EntradaHistorial[], deudaId: string, desde: string): AntesDeLinea | null {
  const h = historial
    .filter((x) => x.tabla === 'deudas' && x.filaId === deudaId && x.accion === 'cambio' && x.creado >= desde && /(^| · |; )pagoMinimo: /.test(x.resumen ?? ''))
    .sort((a, b) => (a.creado < b.creado ? -1 : a.creado > b.creado ? 1 : 0))[0];
  if (!h?.resumen) return null;
  const antes: AntesDeLinea = {};
  const cuerpo = h.resumen.slice(h.resumen.search(/ · \w+: /) + 3);
  for (const parte of cuerpo.split('; ')) {
    const m = parte.match(/^(\w+): (.*?) → (.*)$/);
    if (!m) continue;
    const [, campo, viejo] = m;
    if (campo === 'saldo' || campo === 'pagoMinimo') {
      const c = dineroDeTexto(viejo);
      if (c !== null) antes[campo] = c;
    } else if (campo === 'periodicidad' && (PERIODOS as readonly string[]).includes(viejo)) antes.periodicidad = viejo as AntesDeLinea['periodicidad'];
    else if (campo === 'interesesFijos') antes.interesesFijos = viejo === 'sí';
    else if (campo === 'fechaSaldo') antes.fechaSaldo = viejo === '—' ? null : viejo;
  }
  return antes.saldo !== undefined || antes.pagoMinimo !== undefined ? antes : null;
}
