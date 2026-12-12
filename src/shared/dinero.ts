// Dinero: los montos se guardan y suman como enteros en centavos (nunca float).
// Las proyecciones (intereses, rendimientos) se calculan con enteros BigInt de alta precisión
// —millonésimas de centavo— y se redondean a centavos solo al final, para no acumular errores.

/** Monto en centavos de peso mexicano. Siempre un entero seguro. */
export type Centavos = number;

/** Monto de alta precisión para proyecciones: millonésimas de centavo. */
export type Exacto = bigint;

/** Unidades de `Exacto` por centavo. */
export const ESCALA = 1_000_000n;

/** Las tasas (fracciones como 0.8 = 80 %) se convierten a enteros con esta escala: 1 = 0.000001 %. */
export const ESCALA_TASA = 100_000_000n;

export function esCentavos(x: unknown): x is Centavos {
  return typeof x === 'number' && Number.isSafeInteger(x);
}

function exigirCentavos(x: number, nombre = 'monto'): void {
  if (!Number.isSafeInteger(x)) throw new Error(`${nombre} debe ser un entero en centavos (recibido: ${x}).`);
}

/** Convierte una cantidad en pesos escrita en el código o en pruebas (p. ej. 21069.91) a centavos. */
export function pesos(p: number): Centavos {
  if (!Number.isFinite(p)) throw new Error(`Cantidad inválida: ${p}`);
  return Math.round(p * 100);
}

/**
 * Lee un monto escrito por la persona: "$1,234.56", "1234.5", "-300", "1 234,56" no (en México el punto es decimal).
 * Devuelve centavos o null si el texto no es un monto válido. No usa float: trabaja sobre el texto.
 */
export function leerMonto(texto: string): Centavos | null {
  const t = texto.trim().replace(/^\$\s*/, '').replace(/\s/g, '');
  const m = /^(-)?\$?((?:\d{1,3}(?:,\d{3})+)|\d+)?(?:\.(\d+))?$/.exec(t);
  if (!m || (m[2] === undefined && m[3] === undefined)) return null;
  const signo = m[1] ? -1 : 1;
  const enteros = (m[2] ?? '0').replace(/,/g, '');
  const dec = m[3] ?? '';
  let cent = Number(enteros) * 100 + Number((dec + '00').slice(0, 2));
  // Tercer decimal en adelante: redondeo a centavos (mitad hacia arriba).
  if (dec.length > 2 && Number(dec[2]) >= 5) cent += 1;
  if (!Number.isSafeInteger(cent)) return null;
  return signo * cent;
}

const agrupador = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });

/** "$21,069.91". Formatea sin pasar por float. */
export function formatoMXN(c: Centavos, opciones: { sinCentavos?: boolean } = {}): string {
  exigirCentavos(c);
  const neg = c < 0;
  let abs = Math.abs(c);
  if (opciones.sinCentavos) abs = Math.round(abs / 100) * 100;
  const p = Math.trunc(abs / 100);
  const cs = abs % 100;
  const base = `$${agrupador.format(p)}${opciones.sinCentavos ? '' : `.${String(cs).padStart(2, '0')}`}`;
  return neg ? `−${base}` : base;
}

/** "35.0 %" a partir de una fracción (0.35). */
export function formatoPorcentaje(fraccion: number, decimales = 1): string {
  return `${(fraccion * 100).toLocaleString('es-MX', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} %`;
}

export function sumar(montos: readonly Centavos[]): Centavos {
  let s = 0;
  for (const m of montos) {
    exigirCentavos(m);
    s += m;
  }
  exigirCentavos(s, 'suma');
  return s;
}

/** Fracción parte/total para mostrar (no para comparar contra umbrales: para eso usa `compararFraccion`). */
export function fraccion(parte: Centavos, total: Centavos): number | null {
  if (total === 0) return null;
  return parte / total;
}

/** Convierte una fracción (0.15) a puntos base enteros (1500), para comparar sin errores de redondeo. */
export function aPuntosBase(f: number): number {
  return Math.round(f * 10_000);
}

/**
 * Compara parte/total contra un umbral sin usar división: devuelve -1, 0 o 1
 * según parte/total sea menor, igual o mayor que el umbral.
 */
export function compararFraccion(parte: number, total: number, umbral: number): -1 | 0 | 1 {
  if (total <= 0) throw new Error('El total debe ser positivo.');
  const izq = BigInt(Math.round(parte)) * 10_000n;
  const der = BigInt(aPuntosBase(umbral)) * BigInt(Math.round(total));
  return izq < der ? -1 : izq > der ? 1 : 0;
}

// ---------- Alta precisión ----------

/** División entera redondeando a la mitad lejos de cero. */
export function dividirRedondeando(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error('División entre cero.');
  const neg = a < 0n !== b < 0n;
  const aa = a < 0n ? -a : a;
  const bb = b < 0n ? -b : b;
  const q = (aa * 2n + bb) / (bb * 2n);
  return neg ? -q : q;
}

export function aExacto(c: Centavos): Exacto {
  exigirCentavos(c);
  return BigInt(c) * ESCALA;
}

export function redondearACentavos(e: Exacto): Centavos {
  return Number(dividirRedondeando(e, ESCALA));
}

/** Tasa fraccional (0.8) a entero escalado (80 000 000). */
export function tasaEscalada(t: number): bigint {
  if (!Number.isFinite(t) || t < 0) throw new Error(`Tasa inválida: ${t}`);
  return BigInt(Math.round(t * Number(ESCALA_TASA)));
}

/** monto × tasa, con la tasa ya escalada. */
export function multiplicarTasa(monto: Exacto, tasa: bigint): Exacto {
  return dividirRedondeando(monto * tasa, ESCALA_TASA);
}

/** Interés de un mes sobre un saldo: saldo × tasa anual / 12. */
export function interesMensual(saldo: Exacto, tasaAnual: bigint): Exacto {
  return dividirRedondeando(saldo * tasaAnual, ESCALA_TASA * 12n);
}
