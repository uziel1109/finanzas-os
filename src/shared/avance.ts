// Cuánto de tus deudas ya pagaste: lo que debías al empezar contra lo que debes hoy.
// - Líneas con varios créditos: lo que debías es la suma de todas las mensualidades de cada crédito.
// - Las demás: el saldo más alto que registraste (el guardado, el "antes" más viejo del historial o el de hoy).
// - Las liquidadas cuentan completas como pagadas. Las tarjetas que pagas completas cada mes no son deuda.
import { sumar, type Centavos } from './dinero';

export interface DeudaAvance {
  id: string;
  tipo: string;
  saldo: Centavos;
  saldoInicial?: Centavos | null;
  liquidada?: string | null;
  totalero?: boolean;
  ambito?: string;
}

export interface CreditoAvance {
  deudaId: string;
  mensualidad: Centavos;
  total: number;
  siguiente: number;
  faltaPagar: Centavos;
  liquidado?: string | null;
}

export interface EntradaHistorialAvance {
  tabla: string;
  filaId: string | null;
  accion: string;
  creado: string;
  resumen: string | null;
}

export interface Avance {
  /** Lo que debías al empezar (suma de todas). */
  original: Centavos;
  /** Lo que debes hoy. */
  actual: Centavos;
  pagado: Centavos;
  /** Fracción pagada (0 a 1); null si no hay deudas. */
  fraccion: number | null;
  /** Saldo original de cada deuda sin créditos adentro (para guardarlo y no depender del historial). */
  bases: Map<string, Centavos>;
}

const dinero = (t: string): Centavos | null => {
  const m = t.trim().match(/^\$?([\d,]+)\.(\d{2})$/);
  return m ? Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]) : null;
};

/** El saldo más viejo registrado para una deuda: el "antes" de su primer cambio de saldo en el historial. */
export function saldoMasViejo(historial: readonly EntradaHistorialAvance[], deudaId: string): Centavos | null {
  const cambios = historial
    .filter((h) => h.tabla === 'deudas' && h.filaId === deudaId && h.accion === 'cambio' && h.resumen)
    .sort((a, b) => (a.creado < b.creado ? -1 : a.creado > b.creado ? 1 : 0));
  for (const h of cambios) {
    const m = h.resumen!.match(/(?:^| · |; )saldo: (.*?) → /);
    if (m) return dinero(m[1]);
  }
  return null;
}

export function avanceDeudas(deudas: readonly DeudaAvance[], creditos: readonly CreditoAvance[], historial: readonly EntradaHistorialAvance[]): Avance {
  let original = 0;
  let actual = 0;
  const bases = new Map<string, Centavos>();
  for (const d of deudas) {
    if ((d.ambito ?? 'personal') !== 'personal' || (d.tipo === 'tarjeta' && d.totalero)) continue;
    const subs = creditos.filter((c) => c.deudaId === d.id);
    if (subs.length) {
      original += sumar(subs.map((c) => c.mensualidad * c.total));
      actual += d.liquidada ? 0 : sumar(subs.filter((c) => !c.liquidado && c.total - c.siguiente + 1 > 0).map((c) => c.faltaPagar));
      continue;
    }
    const hoy = d.liquidada ? 0 : d.saldo;
    const base = Math.max(d.saldoInicial ?? 0, saldoMasViejo(historial, d.id) ?? 0, hoy);
    if (base <= 0) continue;
    bases.set(d.id, base);
    original += base;
    actual += hoy;
  }
  const pagado = Math.max(0, original - actual);
  return { original, actual, pagado, fraccion: original > 0 ? pagado / original : null, bases };
}

export interface Hito {
  nombre: string;
  /** Mes en que la terminas. */
  mes: string;
  /** Lo que deberás en total al terminar ese mes. */
  saldo: Centavos;
}

export interface HitoEnBarra {
  nombres: string[];
  mes: string;
  /** Lugar en la barra de progreso (0 a 1). */
  posicion: number;
  /** Hay espacio para escribir su nombre sin encimarse con otro. */
  conNombre: boolean;
}

/** Lo que ocupa un nombre bajo la barra, en píxeles (hasta 13 letras; abajo lleva el mes). */
const anchoNombre = (h: HitoEnBarra) => Math.max(62, Math.min(13, h.nombres.length > 1 ? 8 : h.nombres[0].length) * 8) + 10;

/**
 * Dónde cae en la barra de progreso el momento en que terminas cada deuda. La barra ya lleva `fraccion` pagada; lo que
 * falta se reparte según lo que deberás ese mes. El último siempre lleva nombre; los demás, solo si caben sin
 * encimarse en una barra de `ancho` píxeles.
 */
export function hitosEnBarra(fraccion: number, saldoHoy: Centavos, hitos: readonly Hito[], ancho: number): HitoEnBarra[] {
  if (saldoHoy <= 0) return [];
  const porMes = new Map<string, HitoEnBarra>();
  for (const h of [...hitos].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0))) {
    const previo = porMes.get(h.mes);
    if (previo) previo.nombres.push(h.nombre);
    else porMes.set(h.mes, { nombres: [h.nombre], mes: h.mes, posicion: Math.min(1, Math.max(fraccion, 1 - (1 - fraccion) * (h.saldo / saldoHoy))), conNombre: false });
  }
  const lista = [...porMes.values()];
  if (!lista.length) return lista;
  const fin = lista[lista.length - 1];
  fin.conNombre = true;
  const tope = ancho - anchoNombre(fin); // el último va pegado a la derecha
  let libre = 0;
  for (const h of lista.slice(0, -1)) {
    const mitad = anchoNombre(h) / 2;
    const centro = h.posicion * ancho;
    if (centro - mitad >= libre && centro + mitad <= tope) {
      h.conNombre = true;
      libre = centro + mitad;
    }
  }
  return lista;
}
