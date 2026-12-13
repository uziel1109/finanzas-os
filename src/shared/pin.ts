// PIN opcional: bloquea la pantalla de la app (no cifra los datos; para eso están los respaldos cifrados).
// Se guarda solo una huella PBKDF2-SHA256 con sal aleatoria; nunca el PIN.

const ITERACIONES = 310_000;

const aBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function pinValido(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

async function derivar(pin: string, sal: Uint8Array): Promise<string> {
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: ITERACIONES }, clave, 256);
  return aBase64(new Uint8Array(bits));
}

export async function crearPin(pin: string): Promise<{ hash: string; sal: string }> {
  if (!pinValido(pin)) throw new Error('El PIN debe tener de 4 a 8 números.');
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return { hash: await derivar(pin, sal), sal: aBase64(sal) };
}

export async function verificarPin(pin: string, hash: string, sal: string): Promise<boolean> {
  if (!pinValido(pin)) return false;
  const h = await derivar(pin, deBase64(sal));
  // Comparación de longitud fija.
  let d = h.length ^ hash.length;
  for (let i = 0; i < Math.max(h.length, hash.length); i++) d |= (h.charCodeAt(i) || 0) ^ (hash.charCodeAt(i) || 0);
  return d === 0;
}
