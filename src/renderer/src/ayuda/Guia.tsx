// La Guía: "Qué es cada cosa" (cada pantalla y un botón para ir), "Conceptos" (en una línea) y "Novedades" (lo
// nuevo de cada versión, con un botón que te lleva y lo resalta). Se abre sola al actualizar y con ? cuando quieras.
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Lightbulb, Sparkles, X, type LucideIcon } from 'lucide-react';
import type { Pagina } from '../App';
import { CONCEPTOS, GUIA, NOVEDADES, type Novedad } from './contenido';

export type PestanaGuia = 'guia' | 'conceptos' | 'novedades';

interface ItemNav {
  id: Pagina;
  nombre: string;
  icono: LucideIcon;
}

const GRUPOS = ['Tu camino', 'Día a día', 'Herramientas', 'Configuración'] as const;

export function Guia({ pestana, items, vistoAntes, cerrar, irA, verNovedad }: { pestana: PestanaGuia; items: ItemNav[]; vistoAntes: string | null; cerrar: () => void; irA: (p: Pagina) => void; verNovedad: (n: Novedad) => void }) {
  const [tab, setTab] = useState<PestanaGuia>(pestana);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    caja.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [cerrar]);
  const item = (p: Pagina) => items.find((i) => i.id === p);

  return (
    <div className="guia-fondo" onClick={cerrar}>
      <div className="guia" role="dialog" aria-modal="true" aria-labelledby="t-guia" tabIndex={-1} ref={caja} onClick={(e) => e.stopPropagation()} data-testid="guia">
        <div className="guia-head">
          <h2 id="t-guia"><BookOpen size={20} aria-hidden="true" /> Guía</h2>
          <button className="btn ghost sm icon" onClick={cerrar} aria-label="Cerrar la guía" data-testid="guia-cerrar"><X size={18} /></button>
        </div>
        <div className="seg guia-tabs" role="tablist" aria-label="Partes de la guía">
          {([['guia', 'Qué es cada cosa', BookOpen], ['conceptos', 'Conceptos', Lightbulb], ['novedades', 'Novedades', Sparkles]] as const).map(([id, n, I]) => (
            <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)} data-testid={`guia-tab-${id}`}>
              <I size={15} aria-hidden="true" />
              {n}
            </button>
          ))}
        </div>

        <div className="guia-cuerpo">
          {tab === 'guia' &&
            GRUPOS.map((g) => (
              <section key={g} className="guia-grupo">
                <h3 className="micro">{g}</h3>
                {GUIA.filter((x) => x.grupo === g).map((x) => {
                  const it = item(x.pagina);
                  const I = it?.icono ?? BookOpen;
                  return (
                    <article key={x.pagina} className="guia-item" data-testid={`guia-${x.pagina}`}>
                      <span className="icon-badge"><I size={18} aria-hidden="true" /></span>
                      <div className="guia-txt">
                        <b>{it?.nombre ?? x.pagina}</b>
                        <span className="guia-que">{x.que}</span>
                        <ul>{x.puntos.map((p) => <li key={p}>{p}</li>)}</ul>
                      </div>
                      <button className="btn sm" onClick={() => irA(x.pagina)} aria-label={`Ir a ${it?.nombre ?? x.pagina}`}>Ir <ArrowRight size={14} aria-hidden="true" /></button>
                    </article>
                  );
                })}
              </section>
            ))}

          {tab === 'conceptos' && (
            <dl className="guia-conceptos">
              {CONCEPTOS.map((c) => (
                <div key={c.termino}>
                  <dt>{c.termino}</dt>
                  <dd>{c.que}</dd>
                </div>
              ))}
            </dl>
          )}

          {tab === 'novedades' &&
            NOVEDADES.map((v) => (
              <section key={v.id} className="guia-grupo" data-testid={`novedades-${v.id}`}>
                <h3 className="micro">{v.fecha}{vistoAntes === null || v.id > vistoAntes ? ' · nuevo' : ''}</h3>
                {v.cosas.map((n) => (
                  <article key={n.titulo} className="guia-item">
                    <span className="icon-badge"><Sparkles size={18} aria-hidden="true" /></span>
                    <div className="guia-txt">
                      <b>{n.titulo}</b>
                      <span className="guia-que">{n.texto}</span>
                    </div>
                    {n.pagina && <button className="btn sm" onClick={() => verNovedad(n)} data-testid="novedad-ver">Ver <ArrowRight size={14} aria-hidden="true" /></button>}
                  </article>
                ))}
              </section>
            ))}
        </div>
      </div>
    </div>
  );
}

/** Abre la sección (si hace falta), espera a que aparezca lo nuevo, lo lleva a la vista y lo resalta unos segundos. */
export function resaltar(n: Novedad) {
  if (n.seccion) {
    localStorage.setItem(`finanzasos-seccion-${n.seccion}`, '1');
    const d = document.querySelector<HTMLDetailsElement>(`details[data-seccion="${n.seccion}"]`);
    if (d && !d.open) d.open = true;
  }
  if (!n.selector) return;
  const inicio = Date.now();
  const buscar = () => {
    const el = document.querySelector<HTMLElement>(n.selector!);
    if (!el) {
      if (Date.now() - inicio < 4000) setTimeout(buscar, 120);
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('resaltado');
    setTimeout(() => el.classList.remove('resaltado'), 3200);
  };
  setTimeout(buscar, 150);
}
