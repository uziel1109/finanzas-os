// Estado compartido de la interfaz: parámetros (con lo que guardaste) y perfil. Se recarga solo cuando cambian.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { aplicarGuardados, revisarParametros, valores, type Parametros, type Valores } from '@shared/parametros';
import { determinarEtapa } from '@shared/etapas';
import { hoy } from '@shared/fechas';
import type { Consulta } from '@shared/db/localdb';
import type { Fila, Tabla } from '@shared/db/esquema';
import { api } from './api';

interface Datos {
  params: Parametros;
  v: Valores;
  perfil: Fila<'perfil'>;
}

const Ctx = createContext<Datos | null>(null);

async function cargar(): Promise<Datos> {
  const [guardados, perfil] = await Promise.all([api.listar('parametros'), api.obtener('perfil', 'perfil')]);
  const params = aplicarGuardados(guardados);
  return { params, v: valores(params), perfil: perfil! };
}

export function DatosProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const recargar = () => cargar().then(setDatos, (e) => setError(String(e?.message ?? e)));
    recargar();
    return api.escuchar((t) => {
      if (t === '*' || t === 'parametros' || t === 'perfil') recargar();
    });
  }, []);
  if (error) return <div className="page"><div className="card"><h2>No se pudieron leer tus datos</h2><p className="muted">{error}</p></div></div>;
  if (!datos) return null;
  return <Ctx.Provider value={datos}>{children}</Ctx.Provider>;
}

export function useDatos(): Datos {
  const d = useContext(Ctx);
  if (!d) throw new Error('useDatos fuera de DatosProvider');
  return d;
}

/** Filas de una tabla; se recargan cuando la tabla cambia. */
export function useTabla<T extends Tabla>(t: T, q?: Consulta) {
  const [filas, setFilas] = useState<Fila<T>[] | null>(null);
  const clave = JSON.stringify(q ?? {});
  const recargar = useCallback(() => api.listar(t, q).then(setFilas), [t, clave]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    recargar();
    return api.escuchar((x) => (x === '*' || x === t) && recargar());
  }, [recargar, t]);
  return { filas, recargar };
}

/** Etapa actual y lo que falta. Mientras no exista la captura del diagnóstico, sale de la etapa 0. */
export function useEtapa() {
  const { v, perfil } = useDatos();
  return determinarEtapa(
    { diagnosticoCompleto: perfil.diagnosticoCompleto, superavitMensual: 0, generaDeudaNueva: false, fondoLiquido: 0, gastosEsenciales: 0, mesesFondoObjetivo: perfil.mesesFondoObjetivo, mesesSeguidosNivelSano: 0, deudasActuales: [] },
    v,
  );
}

/** Parámetros por revisar (por confirmar, sin fecha o vencidos). */
export function useAvisosParametros() {
  const { params } = useDatos();
  return revisarParametros(params, hoy());
}
