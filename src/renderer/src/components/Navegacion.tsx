// Navegación: barra lateral (escritorio), riel compacto (iPad horizontal chico) y barra inferior (iPad vertical).
import { Calculator, CreditCard, Database, Home, Lock, Monitor, Moon, SlidersHorizontal, Stethoscope, Sun, type LucideIcon } from 'lucide-react';
import { ETAPAS } from '@shared/etapas';
import { MarcaCompleta, Logo } from './Marca';
import type { Pagina, Tema } from '../App';

export interface ItemNav {
  id: Pagina;
  nombre: string;
  corto: string;
  icono: LucideIcon;
  grupo: string;
  contador?: number;
  alerta?: boolean;
}

export const ICONOS = { inicio: Home, diagnostico: Stethoscope, deudas: CreditCard, simulador: Calculator, parametros: SlidersHorizontal, datos: Database };

interface Props {
  items: ItemNav[];
  pagina: Pagina;
  ir: (p: Pagina, paso?: number | null) => void;
  etapa: number;
  tema: Tema;
  setTema: (t: Tema) => void;
  escritorio: boolean;
}

function Segmentos({ etapa }: { etapa: number }) {
  return (
    <div className="segs" aria-hidden="true">
      {ETAPAS.map((e) => (
        <i key={e.n} className={e.n < etapa ? 'done' : e.n === etapa ? 'now' : ''} />
      ))}
    </div>
  );
}

export function BarraLateral({ items, pagina, ir, etapa, tema, setTema, escritorio }: Props) {
  const grupos = [...new Set(items.map((i) => i.grupo))];
  return (
    <nav className="side" aria-label="Secciones">
      <MarcaCompleta />
      <button className="stage-card" onClick={() => ir('inicio')} aria-label={`Etapa ${etapa} de 4: ${ETAPAS[etapa].nombre}. Ver tu camino`}>
        <span className="stage-text">
          <span className="micro">Etapa {etapa} de 4</span>
          <b>{ETAPAS[etapa].nombre}</b>
        </span>
        <span className="stage-n">{etapa}</span>
        <Segmentos etapa={etapa} />
      </button>
      {grupos.map((g) => (
        <div className="nav-group" key={g}>
          <div className="nav-label micro">{g}</div>
          {items
            .filter((i) => i.grupo === g)
            .map((i) => (
              <button key={i.id} className="nav" data-testid={`nav-${i.id}`} aria-current={pagina === i.id ? 'page' : undefined} onClick={() => ir(i.id)} title={i.nombre}>
                <i.icono size={19} strokeWidth={1.9} aria-hidden="true" />
                <span>{i.nombre}</span>
                {!!i.contador && <em className="count" aria-label={`${i.contador} por revisar`}>{i.contador}</em>}
                {i.alerta && !i.contador && <em className="dot-alert" aria-label="Requiere atención" />}
              </button>
            ))}
        </div>
      ))}
      <div className="side-foot">
        <div className="privacy">
          <Lock size={15} aria-hidden="true" />
          <span>Tus datos no salen de este {escritorio ? 'equipo' : 'dispositivo'}. Sin conexión a internet.</span>
        </div>
        <div className="foot-row">
          <SelectorTema tema={tema} setTema={setTema} />
          <span className="version">v{__APP_VERSION__}</span>
        </div>
      </div>
    </nav>
  );
}

export function SelectorTema({ tema, setTema }: { tema: Tema; setTema: (t: Tema) => void }) {
  return (
    <div className="theme" role="group" aria-label="Tema">
      <button aria-pressed={tema === 'sistema'} title="Como el sistema" aria-label="Tema como el sistema" onClick={() => setTema('sistema')}><Monitor size={16} /></button>
      <button aria-pressed={tema === 'claro'} title="Claro" aria-label="Tema claro" onClick={() => setTema('claro')}><Sun size={16} /></button>
      <button aria-pressed={tema === 'oscuro'} title="Oscuro" aria-label="Tema oscuro" onClick={() => setTema('oscuro')}><Moon size={16} /></button>
    </div>
  );
}

export function BarraSuperior({ etapa, ir }: { etapa: number; ir: (p: Pagina, paso?: number | null) => void }) {
  return (
    <header className="topbar">
      <div className="brand-mark"><Logo size={16} /></div>
      <span className="brand-name">FINANZAS OS</span>
      <button className="stage-pill" style={{ border: 0, cursor: 'pointer' }} onClick={() => ir('inicio')} aria-label={`Etapa ${etapa}: ${ETAPAS[etapa].nombre}`}>
        <b>{etapa}</b>
        {ETAPAS[etapa].nombre}
      </button>
    </header>
  );
}

export function BarraInferior({ items, pagina, ir }: Pick<Props, 'items' | 'pagina' | 'ir'>) {
  return (
    <nav className="tabbar" aria-label="Secciones">
      {items.map((i) => (
        <button key={i.id} className="tab" data-testid={`tab-${i.id}`} aria-current={pagina === i.id ? 'page' : undefined} onClick={() => ir(i.id)}>
          <span className="tab-ico"><i.icono size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          {i.corto}
          {!!i.contador && <em className="count">{i.contador}</em>}
        </button>
      ))}
    </nav>
  );
}
