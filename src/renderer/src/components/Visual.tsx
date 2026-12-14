// Piezas visuales que se repiten: la barra por partes (un total partido en ≤ 6 bloques, cada uno con su monto
// adentro si cabe) y el medidor (cuánto llevas de una meta). Colores por categoría en orden fijo (--cat-1…4),
// validados para daltonismo en claro y oscuro; los montos siempre se pueden leer también en texto.
import { useEffect, useRef, useState } from 'react';
import { formatoMXN, type Centavos } from '@shared/dinero';

/** Colores de categoría en orden fijo y el texto que va encima de cada uno. */
export const CAT = ['var(--cat-1)', 'var(--cat-2)', 'var(--cat-3)', 'var(--cat-4)'] as const;
const TINTA = ['var(--cat-1-tinta)', 'var(--cat-2-tinta)', 'var(--cat-3-tinta)', 'var(--cat-4-tinta)'] as const;

export interface Parte {
  clave: string;
  nombre: string;
  monto: Centavos;
  /** Posición en la paleta de categorías (0–3). Sigue a la cosa, no a su tamaño. */
  color: 0 | 1 | 2 | 3;
}

/** "$4,150" (sin centavos) para que quepa dentro del bloque. */
const redondo = (c: Centavos) => `$${Math.round(c / 100).toLocaleString('es-MX')}`;

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setAncho(el.clientWidth);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho] as const;
}

/** Barra alta por partes: cada bloque proporcional, su monto adentro si cabe, leyenda con los nombres. */
export function BarraPartes({ partes, titulo, testid }: { partes: Parte[]; titulo: string; testid?: string }) {
  const vivas = partes.filter((p) => p.monto > 0);
  const total = vivas.reduce((a, p) => a + p.monto, 0);
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [activa, setActiva] = useState<string | null>(null);
  if (total <= 0) return null;
  const espacio = Math.max(0, ancho - 2 * (vivas.length - 1));
  const pct = (p: Parte) => (p.monto / total) * 100;
  const resumen = vivas.map((p) => `${p.nombre}: ${formatoMXN(p.monto)} (${Math.round(pct(p))} %)`).join('; ');
  const act = vivas.find((p) => p.clave === activa);
  return (
    <figure className="bp" data-testid={testid}>
      <figcaption className="bp-titulo">{titulo}</figcaption>
      <div className="bp-barra" ref={ref} role="list" aria-label={`${titulo}. ${resumen}.`}>
        {vivas.map((p) => {
          const w = (espacio * p.monto) / total;
          const texto = redondo(p.monto);
          const cabe = w >= texto.length * 7.6 + 14;
          return (
            <div
              key={p.clave}
              role="listitem"
              tabIndex={0}
              className={`bp-bloque${activa === p.clave ? ' activo' : ''}`}
              style={{ flexGrow: p.monto, background: CAT[p.color], color: TINTA[p.color] }}
              aria-label={`${p.nombre}: ${formatoMXN(p.monto)}, ${Math.round(pct(p))} %`}
              onPointerEnter={() => setActiva(p.clave)}
              onPointerLeave={() => setActiva(null)}
              onFocus={() => setActiva(p.clave)}
              onBlur={() => setActiva(null)}
            >
              {cabe && <span aria-hidden="true">{texto}</span>}
            </div>
          );
        })}
      </div>
      {act && (
        <div className="bp-tip" role="status">
          <b>{formatoMXN(act.monto)}</b> <span>{act.nombre} · {Math.round(pct(act))} %</span>
        </div>
      )}
      <div className="legend bp-leyenda" aria-hidden="true">
        {vivas.map((p) => (
          <span key={p.clave}><i className="swatch-sq" style={{ background: CAT[p.color] }} />{p.nombre}</span>
        ))}
      </div>
    </figure>
  );
}

/** Medidor: la parte llena es lo que llevas; la pista, del mismo color más claro, es lo que falta. */
export function Medidor({ valor, max, etiqueta, color = 0, testid }: { valor: number; max: number; etiqueta: string; color?: 0 | 1 | 2 | 3; testid?: string }) {
  const p = max > 0 ? Math.max(0, Math.min(1, valor / max)) : 0;
  return (
    <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(valor, max)} aria-label={etiqueta} data-testid={testid} style={{ ['--m' as string]: CAT[color] }}>
      <div className="medidor-pista" />
      <div className="medidor-relleno" style={{ width: `${p * 100}%` }} />
    </div>
  );
}
