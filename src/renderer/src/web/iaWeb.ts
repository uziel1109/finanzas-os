// Asistente con IA en la versión web: la clave se guarda cifrada en este dispositivo con una llave AES-GCM
// que el navegador marca como no exportable (no se puede leer ni copiar, solo usar aquí). No va en los respaldos.
import { MODELO_IA, SISTEMA_IA, type PeticionIa } from '@shared/ia/resumen';
import { idbBorrar, idbGuardar, idbLeer } from './idb';

interface Cifrado {
  iv: Uint8Array;
  datos: ArrayBuffer;
}

async function llave(): Promise<CryptoKey> {
  const guardada = await idbLeer<CryptoKey>('ia-llave');
  if (guardada) return guardada;
  const nueva = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await idbGuardar('ia-llave', nueva);
  return nueva;
}

export async function estadoIa() {
  return { configurada: !!(await idbLeer<Cifrado>('ia-clave')), cifradoDisponible: !!crypto?.subtle };
}

export async function guardarClaveIa(clave: unknown) {
  const c = String(clave ?? '').trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(c)) throw new Error('Esa no parece una clave de la API de Anthropic (empieza con sk-ant-).');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llave(), new TextEncoder().encode(c));
  await idbGuardar('ia-clave', { iv, datos } satisfies Cifrado);
  return true;
}

export async function borrarClaveIa() {
  await idbBorrar('ia-clave');
  await idbBorrar('ia-llave');
  return true;
}

export async function preguntarIa(peticion: unknown) {
  const p = peticion as PeticionIa;
  if (!p || p.modelo !== MODELO_IA || p.sistema !== SISTEMA_IA || typeof p.mensaje !== 'string' || p.mensaje.length > 40_000) throw new Error('Petición no válida.');
  const c = await idbLeer<Cifrado>('ia-clave');
  if (!c) throw new Error('Primero guarda tu clave de la API de Anthropic.');
  const clave = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv as BufferSource }, await llave(), c.datos));
  // El cliente de la API se carga solo cuando se usa el asistente.
  const { preguntarClaude } = await import('@shared/ia/cliente');
  return preguntarClaude(clave, p, true);
}
