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

/**
 * Medidor: la parte llena es lo que llevas; la pista, del mismo color más claro, es lo que falta. `css` cambia el
 * color (p. ej. de estado: sano, alerta, crítico) y `marcas` dibuja rayitas de referencia (límites) en la escala.
 */
export function Medidor({ valor, max, etiqueta, color = 0, css, marcas, testid }: { valor: number; max: number; etiqueta: string; color?: 0 | 1 | 2 | 3; css?: string; marcas?: number[]; testid?: string }) {
  const p = max > 0 ? Math.max(0, Math.min(1, valor / max)) : 0;
  return (
    <div className="medidor-caja">
      <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(valor, max)} aria-label={etiqueta} data-testid={testid} style={{ ['--m' as string]: css ?? (color === 0 ? 'var(--avance)' : CAT[color]) }}>
        <div className="medidor-pista" />
        <div className="medidor-relleno" style={{ width: `${p * 100}%` }} />
      </div>
      {marcas?.filter((m) => max > 0 && m > 0 && m < max).map((m) => <span key={m} className="medidor-marca" style={{ left: `${(m / max) * 100}%` }} aria-hidden="true" />)}
    </div>
  );
}

/**
 * Barras ordenadas de mayor a menor (un solo color): nombre, barra y monto. Más de `max` filas se juntan en "Otras".
 * En pantallas angostas la barra baja debajo del nombre.
 */
export function BarrasOrden({ filas, max = 6, testid, etiqueta }: { filas: { nombre: string; monto: Centavos }[]; max?: number; testid?: string; etiqueta: string }) {
  const orden = filas.filter((f) => f.monto > 0).sort((a, b) => b.monto - a.monto);
  if (!orden.length) return null;
  const visibles = orden.length > max ? [...orden.slice(0, max - 1), { nombre: `Otras (${orden.length - max + 1})`, monto: orden.slice(max - 1).reduce((a, f) => a + f.monto, 0) }] : orden;
  const tope = Math.max(...visibles.map((f) => f.monto));
  const total = orden.reduce((a, f) => a + f.monto, 0);
  return (
    <ul className="bo" aria-label={etiqueta} data-testid={testid}>
      {visibles.map((f) => (
        <li key={f.nombre} className="bo-fila" tabIndex={0} title={`${f.nombre}: ${formatoMXN(f.monto)} (${Math.round((f.monto / total) * 100)} %)`} aria-label={`${f.nombre}: ${formatoMXN(f.monto)}, ${Math.round((f.monto / total) * 100)} % del total`}>
          <span className="bo-nombre">{f.nombre}</span>
          <span className="bo-pista" aria-hidden="true"><span className="bo-barra" style={{ width: `${Math.max(1.5, (f.monto / tope) * 100)}%` }} /></span>
          <span className="bo-monto num">{formatoMXN(f.monto)}</span>
        </li>
      ))}
    </ul>
  );
}
