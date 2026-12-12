// Respaldos cifrados con contraseña: PBKDF2-SHA256 (600,000 iteraciones) + AES-256-GCM, con WebCrypto.
// El mismo código corre en escritorio y en el iPad: un respaldo de uno se restaura en el otro.
//
// Formato: "FINOSR" | versión (1 byte) | iteraciones (uint32) | sal (16) | iv (12) | datos cifrados.
// La cabecera completa va como dato autenticado: cambiar cualquier byte invalida el archivo.
import type { Volcado } from './db/localdb';

const MAGIA = new TextEncoder().encode('FINOSR');
const VERSION = 1;
const CABECERA = MAGIA.length + 1 + 4 + 16;
export const EXTENSION_RESPALDO = 'finanzasos';
export const ITERACIONES = 600_000;
export const MIN_CONTRASENA = 8;

function sutil(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Este navegador no permite cifrar (se necesita una conexión segura o una versión más reciente).');
  return s;
}

async function derivarClave(contrasena: string, sal: Uint8Array, iteraciones: number): Promise<CryptoKey> {
  const base = await sutil().importKey('raw', new TextEncoder().encode(contrasena.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return sutil().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: iteraciones }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function validarContrasena(c: string): string | null {
  return c.length < MIN_CONTRASENA ? `Usa al menos ${MIN_CONTRASENA} caracteres.` : null;
}

export function esRespaldo(bytes: Uint8Array): boolean {
  return bytes.length > CABECERA + 12 && MAGIA.every((b, i) => bytes[i] === b);
}

export async function cifrarRespaldo(v: Volcado, contrasena: string, iteraciones = ITERACIONES): Promise<Uint8Array> {
  const err = validarContrasena(contrasena);
  if (err) throw new Error(err);
  const sal = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cab = new Uint8Array(CABECERA);
  cab.set(MAGIA, 0);
  cab[MAGIA.length] = VERSION;
  new DataView(cab.buffer).setUint32(MAGIA.length + 1, iteraciones);
  cab.set(sal, MAGIA.length + 5);
  const clave = await derivarClave(contrasena, sal, iteraciones);
  const datos = new TextEncoder().encode(JSON.stringify(v));
  const cifrado = new Uint8Array(await sutil().encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: cab as BufferSource }, clave, datos as BufferSource));
  const out = new Uint8Array(CABECERA + 12 + cifrado.length);
  out.set(cab, 0);
  out.set(iv, CABECERA);
  out.set(cifrado, CABECERA + 12);
  return out;
}

export async function descifrarRespaldo(bytes: Uint8Array, contrasena: string): Promise<Volcado> {
  if (!esRespaldo(bytes)) throw new Error('El archivo no es un respaldo de FINANZAS OS.');
  if (bytes[MAGIA.length] !== VERSION) throw new Error('Formato de respaldo desconocido: actualiza la app.');
  const cab = bytes.slice(0, CABECERA);
  const iteraciones = new DataView(cab.buffer).getUint32(MAGIA.length + 1);
  if (iteraciones < 100_000 || iteraciones > 10_000_000) throw new Error('El archivo está dañado.');
  const sal = cab.slice(MAGIA.length + 5);
  const iv = bytes.slice(CABECERA, CABECERA + 12);
  const clave = await derivarClave(contrasena, sal, iteraciones);
  let claro: ArrayBuffer;
  try {
    claro = await sutil().decrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: cab as BufferSource }, clave, bytes.slice(CABECERA + 12) as BufferSource);
  } catch {
    throw new Error('Contraseña incorrecta o archivo dañado.');
  }
  const v = JSON.parse(new TextDecoder().decode(claro)) as Volcado;
  if (v?.formato !== 'finanzasos-datos') throw new Error('El archivo no es un respaldo de FINANZAS OS.');
  return v;
}

export function nombreArchivo(prefijo: string, dia: string, extension: string): string {
  return `finanzas-os-${prefijo}-${dia}.${extension}`;
}
