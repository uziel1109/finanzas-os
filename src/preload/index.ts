// Puente seguro entre la interfaz y el proceso principal (contextIsolation y sandbox activados).
import { contextBridge, ipcRenderer } from 'electron';

const invoke = async (channel: string, ...args: unknown[]) => {
  const r = (await ipcRenderer.invoke(channel, ...args)) as { ok: boolean; data?: unknown; error?: string };
  if (!r.ok) throw new Error(r.error ?? 'Error desconocido');
  return r.data;
};

contextBridge.exposeInMainWorld('finanzasos', { platform: 'desktop' as const, invoke });
