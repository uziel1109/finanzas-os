// Datos comunes de la pantalla de Deudas: el plan con lo que guardaste (estrategia, pago extra, colchón).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DeudaDx } from '@shared/diagnostico';
import { planDeSalida } from '@shared/salida';
import { calendarioLinea, restantesDe } from '@shared/linea';
import type { NuevaFila } from '@shared/db/esquema';
import { useDiagnostico } from '../diagnostico/contexto';
import { useDatos, useTabla } from '../datos';
import { avanceDeudas } from '@shared/avance';
import { api } from '../api';

export function deudasDx(filas: ReturnType<typeof useDiagnostico>['filas']): DeudaDx[] {
  return filas.deudas
    .filter((d) => !d.liquidada && d.saldo > 0)
    .map((d) => ({ id: d.id, acreedor: d.acreedor, tipo: d.tipo, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, pagoMinimo: d.pagoMinimo, periodicidad: d.periodicidad, limiteCredito: d.limiteCredito, cargosAnuales: d.cargosAnuales, interesesFijos: d.interesesFijos, totalero: d.totalero, atrasosRecientes: d.atrasosRecientes, saldoCreciente: d.saldoCreciente, soloMinimo: d.soloMinimo, pagadaConCredito: d.pagadaConCredito, ambito: d.ambito }));
}

/** Guarda en el perfil con un pequeño retraso (para el deslizador). */
export function useGuardarPerfil() {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (t.current && clearTimeout(t.current)), []);
  return (cambios: Omit<NuevaFila<'perfil'>, 'id'>, demora = 0) => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => void api.guardar('perfil', { id: 'perfil', ...cambios }), demora);
  };
}

export function usePlanSalida() {
  const { dx, filas } = useDiagnostico();
  const { perfil, v } = useDatos();
  const sobrante = Math.max(0, dx.superavit);
  const [extra, setExtra] = useState<number>(perfil.pagoExtraDeudas ?? sobrante);
  useEffect(() => setExtra(perfil.pagoExtraDeudas ?? sobrante), [perfil.pagoExtraDeudas, sobrante]);
  const esperar = perfil.extraDespuesColchon && (dx.mesesParaColchon ?? 0) > 0;
  const deudas = useMemo(() => deudasDx(filas), [filas]);
  const clases = useMemo(() => new Map(dx.deudas.map((d) => [d.id, d.clase])), [dx.deudas]);
  // Líneas con varios créditos: su pago baja cada vez que termina un crédito.
  const calendarios = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const d of filas.deudas) {
      const subs = filas.subcreditos.filter((s) => s.deudaId === d.id && !s.liquidado);
      if (subs.length) m.set(d.id, calendarioLinea(subs.map((s) => ({ id: s.id, nombre: s.nombre, mensualidad: s.mensualidad, restantes: restantesDe(s.siguiente, s.total), faltaPagar: s.faltaPagar }))));
    }
    return m;
  }, [filas.deudas, filas.subcreditos]);
  const plan = useMemo(
    () => planDeSalida({ deudas, clases, extra, estrategia: perfil.estrategiaDeudas, mesesSoloMinimos: esperar ? dx.mesesParaColchon! : 0, mes: dx.mes, ivaIntereses: v.iva_intereses, calendarios, prioritaria: perfil.deudaPrioritaria }),
    [deudas, clases, extra, perfil.estrategiaDeudas, esperar, dx.mesesParaColchon, dx.mes, v.iva_intereses, calendarios, perfil.deudaPrioritaria],
  );
  return { plan, extra, setExtra, sobrante, esperar, deudas };
}

/**
 * Cuánto de tus deudas ya pagaste (todas, también las liquidadas). Guarda el saldo original de cada deuda la primera
 * vez que lo calcula, para no depender del historial (que solo conserva los cambios más recientes).
 */
export function useAvanceDeudas() {
  const { filas } = useDiagnostico();
  const historial = useTabla('historial', { donde: { tabla: 'deudas' } }).filas;
  const avance = useMemo(() => avanceDeudas(filas.deudas, filas.subcreditos, historial ?? []), [filas.deudas, filas.subcreditos, historial]);
  useEffect(() => {
    if (!historial) return;
    for (const d of filas.deudas) {
      const base = avance.bases.get(d.id);
      if (base && base > (d.saldoInicial ?? 0)) void api.guardar('deudas', { id: d.id, saldoInicial: base }).catch(() => {});
    }
  }, [avance, filas.deudas, historial]);
  return avance;
}
