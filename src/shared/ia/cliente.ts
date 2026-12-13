// Llamada a la API de Claude con la clave de la persona. En escritorio corre en el proceso principal; en la versión
// web, en el navegador (la clave nunca sale del dispositivo salvo hacia api.anthropic.com).
import Anthropic from '@anthropic-ai/sdk';
import type { PeticionIa } from './resumen';

export interface RespuestaIa {
  texto: string;
  modelo: string;
  /** El modelo principal declinó y respondió otro (respaldo del servidor). */
  respaldo: boolean;
}

export async function preguntarClaude(apiKey: string, p: PeticionIa, enNavegador: boolean): Promise<RespuestaIa> {
  if (!apiKey) throw new Error('Primero guarda tu clave de la API de Anthropic.');
  const client = new Anthropic({ apiKey, timeout: 180_000, dangerouslyAllowBrowser: enNavegador });
  try {
    const r = await client.beta.messages.create({
      model: p.modelo,
      max_tokens: 16_000,
      // Si el modelo principal declina por sus filtros de seguridad, el servidor responde con un modelo de respaldo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: p.sistema,
      messages: [{ role: 'user', content: p.mensaje }],
    });
    if (r.stop_reason === 'refusal') throw new Error('El asistente no pudo responder esa pregunta. Intenta formularla de otra manera.');
    const texto = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    const respaldo = (r.usage.iterations ?? []).some((it) => it.type === 'fallback_message');
    if (!texto) throw new Error(r.stop_reason === 'max_tokens' ? 'La respuesta salió demasiado larga. Pide algo más concreto.' : 'El asistente no devolvió texto.');
    return { texto, modelo: r.model, respaldo };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('La clave no es válida o fue revocada. Revísala en tu cuenta de Anthropic.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Tu clave no tiene permiso para usar este modelo.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Llegaste al límite de uso de tu cuenta de Anthropic. Intenta más tarde.');
    if (e instanceof Anthropic.BadRequestError) throw new Error(`La API rechazó la petición: ${e.message}`);
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new Error('La API tardó demasiado en responder. Intenta de nuevo.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No hay conexión con api.anthropic.com. Revisa tu internet.');
    if (e instanceof Anthropic.APIError) throw new Error(`Error de la API (${e.status ?? 'sin código'}): ${e.message}`);
    throw e;
  }
}
