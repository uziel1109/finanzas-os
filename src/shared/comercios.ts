// Texto de comercios: normalizar descripciones bancarias y sacar la "clave" de un comercio
// ("OXXO GUADALUPE 1234" → "oxxo guadalupe"; "NETFLIX.COM 866-579" → "netflix").

const PALABRAS_VACIAS = new Set([
  'compra', 'compras', 'pago', 'pagos', 'cargo', 'cargos', 'spei', 'transferencia', 'transf', 'tarjeta', 'tdd', 'tdc', 'pos', 'mx', 'mex', 'mexico',
  'sa', 'cv', 'de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'por', 'para', 'y', 'com', 'www', 'ref', 'referencia', 'folio', 'aut', 'autorizacion',
  'retiro', 'deposito', 'abono', 'domiciliacion', 'domiciliado', 'internet', 'app', 'suc', 'sucursal', 'no', 'num',
]);

/** Minúsculas, sin acentos, sin signos ni números de referencia largos. */
export function normalizarTexto(t: string): string {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palabras que identifican al comercio (para reglas y para agrupar cargos repetidos). */
export function patronDe(descripcion: string): string {
  const palabras = normalizarTexto(descripcion)
    .split(' ')
    .filter((p) => p.length >= 2 && !PALABRAS_VACIAS.has(p) && !/^\d+$/.test(p));
  if (!palabras.length) return normalizarTexto(descripcion);
  return palabras[0].length < 4 && palabras[1] ? `${palabras[0]} ${palabras[1]}` : palabras[0];
}

export const STREAMING = /netflix|spotify|disney|\bmax\b|hbo|prime video|amazon prime|apple|youtube|paramount|vix|star ?plus|crunchyroll|deezer|icloud|google one|xbox|playstation|nintendo|chatgpt|openai|canva|microsoft 365|office 365/i;
