// "Más": todo lo demás de la app, agrupado y explicado en una línea.
import { ChevronRight, CircleHelp } from 'lucide-react';
import type { Pagina } from '../App';
import { GRUPOS, GUIA } from '../ayuda/contenido';
import type { ItemNav } from '../components/Navegacion';

export function Mas({ items, ir, abrirGuia }: { items: ItemNav[]; ir: (p: Pagina) => void; abrirGuia: () => void }) {
  return (
    <div className="page" data-testid="mas">
      <header className="page-head"><h1>Más</h1></header>
      <div className="mas-grid">
        {GRUPOS.filter((g) => g !== 'Lo principal').map((g) => (
          <section key={g} className="bt mas-grupo" aria-labelledby={`mas-${g}`}>
            <h2 id={`mas-${g}`}>{g}</h2>
            <ul>
              {GUIA.filter((x) => x.grupo === g).map((x) => {
                const it = items.find((i) => i.id === x.pagina)!;
                return (
                  <li key={x.pagina}>
                    <button onClick={() => ir(x.pagina)} data-testid={`mas-${x.pagina}`}>
                      <span><b>{it.nombre}</b><span>{x.que}</span></span>
                      {it.aviso && <em>{it.aviso}</em>}
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
              {g === 'Tu información' && (
                <li>
                  <button onClick={abrirGuia} data-testid="abrir-guia-movil">
                    <span><b>Guía</b><span>Para qué sirve cada cosa y qué hay de nuevo.</span></span>
                    <CircleHelp size={18} aria-hidden="true" />
                  </button>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
      <p className="small faint mas-version">Tus datos no salen de este dispositivo. FINANZAS OS v{__APP_VERSION__}, {__BUILD_ID__}</p>
    </div>
  );
}
