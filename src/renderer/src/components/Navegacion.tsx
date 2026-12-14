// Navegación: barra lateral (escritorio), riel compacto (iPad horizontal chico) y barra inferior con hoja "Más"
// (iPad vertical e iPhone): cuatro accesos directos a lo de todos los días y el resto agrupado.
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, Calculator, CalendarCheck, ChartLine, ClipboardCheck, CreditCard, Database, Droplets, Ellipsis, Home, Landmark, Lock, Monitor, Moon,
  Receipt, ShieldCheck, SlidersHorizontal, Sparkles, Stethoscope, Sun, Target, TrendingUp, Wallet, X, type LucideIcon,
} from 'lucide-react';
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

export const ICONOS = {
  inicio: Home, diagnostico: Stethoscope, deudas: CreditCard, fondo: ShieldCheck, inversiones: TrendingUp, metas: Target,
  movimientos: ArrowLeftRight, presupuesto: Wallet, quincena: CalendarCheck, fijos: Receipt, fugas: Droplets, revision: ClipboardCheck,
  patrimonio: Landmark, simulador: Calculator, simInversion: ChartLine, asistente: Sparkles, parametros: SlidersHorizontal, datos: Database,
} satisfies Record<Pagina, LucideIcon>;

/** Accesos directos de la barra inferior; lo demás vive en "Más". */
export const PRINCIPALES: Pagina[] = ['inicio', 'movimientos', 'quincena', 'deudas'];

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

const grupos = (items: ItemNav[]) => [...new Set(items.map((i) => i.grupo))];

export function BarraLateral({ items, pagina, ir, etapa, tema, setTema, escritorio }: Props) {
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
      <div className="side-scroll">
        {grupos(items).map((g) => (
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
      </div>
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
  const [abierta, setAbierta] = useState(false);
  const hoja = useRef<HTMLDivElement>(null);
  const principales = PRINCIPALES.map((id) => items.find((i) => i.id === id)!);
  const resto = items.filter((i) => !PRINCIPALES.includes(i.id));
  const pendientes = resto.reduce((a, i) => a + (i.contador ?? 0), 0);
  const enMas = !PRINCIPALES.includes(pagina);

  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierta(false);
    window.addEventListener('keydown', tecla);
    hoja.current?.querySelector<HTMLButtonElement>('.sheet-item')?.focus();
    return () => window.removeEventListener('keydown', tecla);
  }, [abierta]);

  return (
    <>
      <nav className="tabbar" aria-label="Secciones">
        {principales.map((i) => (
          <button key={i.id} className="tab" data-testid={`tab-${i.id}`} aria-current={pagina === i.id ? 'page' : undefined} onClick={() => ir(i.id)}>
            <span className="tab-ico"><i.icono size={20} strokeWidth={1.9} aria-hidden="true" /></span>
            {i.corto}
            {!!i.contador && <em className="count">{i.contador}</em>}
          </button>
        ))}
        <button className="tab" data-testid="tab-mas" aria-current={enMas ? 'page' : undefined} aria-expanded={abierta} aria-haspopup="dialog" onClick={() => setAbierta(true)}>
          <span className="tab-ico"><Ellipsis size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          {enMas ? (items.find((i) => i.id === pagina)?.corto ?? 'Más') : 'Más'}
          {pendientes > 0 && <em className="count">{pendientes}</em>}
        </button>
      </nav>
      {abierta && (
        <div className="sheet-fondo" onClick={() => setAbierta(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Todas las secciones" ref={hoja} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h2>Todas las secciones</h2>
              <button className="btn ghost icon" aria-label="Cerrar" onClick={() => setAbierta(false)}><X size={20} /></button>
            </div>
            {grupos(resto).map((g) => (
              <div key={g} className="sheet-group">
                <div className="micro faint">{g}</div>
                <div className="sheet-grid">
                  {resto
                    .filter((i) => i.grupo === g)
                    .map((i) => (
                      <button
                        key={i.id}
                        className="sheet-item"
                        data-testid={`mas-${i.id}`}
                        aria-current={pagina === i.id ? 'page' : undefined}
                        onClick={() => {
                          setAbierta(false);
                          ir(i.id);
                        }}
                      >
                        <span className="tab-ico"><i.icono size={20} strokeWidth={1.9} aria-hidden="true" /></span>
                        <span>{i.nombre}</span>
                        {!!i.contador && <em className="count">{i.contador}</em>}
                        {i.alerta && !i.contador && <em className="dot-alert" aria-label="Requiere atención" />}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            <p className="small faint sheet-version">FINANZAS OS v{__APP_VERSION__} · {__BUILD_ID__}</p>
          </div>
        </div>
      )}
    </>
  );
}
