// Navegación: cuatro lugares (Inicio, Movimientos, Deudas y Más). Arriba en iPad y escritorio, abajo en el teléfono.
import {
  ArrowLeftRight, Calculator, CalendarCheck, ChartLine, ChevronLeft, CircleHelp, ClipboardCheck, CreditCard, Database, Droplets, Ellipsis, Flag, Home, Landmark, Plus,
  Receipt, ShieldCheck, SlidersHorizontal, Sparkles, Stethoscope, Sunrise, Target, TrendingUp, Wallet, WalletCards, type LucideIcon,
} from 'lucide-react';
import type { Pagina } from '../App';

export interface ItemNav {
  id: Pagina;
  nombre: string;
  icono: LucideIcon;
  /** Algo por hacer ahí, en pocas palabras ("7 por revisar"). Se muestra en "Más". */
  aviso?: string;
}

export const ICONOS = {
  inicio: Home, movimientos: ArrowLeftRight, deudas: CreditCard, mas: Ellipsis,
  dinero: WalletCards, quincena: CalendarCheck, presupuesto: Wallet, fijos: Receipt, fugas: Droplets, revision: ClipboardCheck,
  camino: Flag, fondo: ShieldCheck, metas: Target, inversiones: TrendingUp, libertad: Sunrise, patrimonio: Landmark,
  simulador: Calculator, simInversion: ChartLine, asistente: Sparkles, diagnostico: Stethoscope, datos: Database, parametros: SlidersHorizontal,
} satisfies Record<Pagina, LucideIcon>;

/** Los cuatro lugares del menú. */
export const PRINCIPALES: Pagina[] = ['inicio', 'movimientos', 'deudas', 'mas'];
/** Pantallas a las que se entra tocando un cuadro de Inicio: al volver, regresas ahí. */
const DESDE_INICIO: Pagina[] = ['dinero'];

interface Props {
  items: ItemNav[];
  pagina: Pagina;
  ir: (p: Pagina) => void;
}

/** En qué lugar del menú estás (una pantalla de "Más" cuenta como Más). */
const lugar = (p: Pagina): Pagina => (PRINCIPALES.includes(p) ? p : DESDE_INICIO.includes(p) ? 'inicio' : 'mas');

export function Cabecera({ items, pagina, ir, abrirGuia }: Props & { abrirGuia: () => void }) {
  return (
    <header className="cab">
      <div className="cab-caja">
        <button className="cab-marca" onClick={() => ir('inicio')}>Finanzas OS</button>
        <nav aria-label="Principal">
          {PRINCIPALES.map((id) => (
            <button key={id} aria-current={lugar(pagina) === id ? 'page' : undefined} onClick={() => ir(id)} data-testid={`nav-${id}`}>{items.find((i) => i.id === id)!.nombre}</button>
          ))}
        </nav>
        <button className="btn ghost icon" onClick={abrirGuia} aria-label="Guía: qué es cada cosa" data-testid="abrir-guia"><CircleHelp size={20} aria-hidden="true" /></button>
        <button className="btn primary" onClick={() => ir('movimientos')} data-testid="cab-registrar"><Plus size={18} aria-hidden="true" />Registrar gasto</button>
      </div>
    </header>
  );
}

export function BarraInferior({ items, pagina, ir }: Props) {
  return (
    <nav className="barra" aria-label="Principal">
      {PRINCIPALES.map((id) => {
        const it = items.find((i) => i.id === id)!;
        return (
          <button key={id} aria-current={lugar(pagina) === id ? 'page' : undefined} onClick={() => ir(id)} data-testid={`tab-${id}`}>
            <it.icono size={21} strokeWidth={2} aria-hidden="true" />
            {it.nombre}
          </button>
        );
      })}
    </nav>
  );
}

/** Regreso a "Más" o a Inicio desde una pantalla que no está en el menú. */
export function Volver({ items, pagina, ir }: Props) {
  if (PRINCIPALES.includes(pagina)) return null;
  const a = lugar(pagina);
  return (
    <div className="volver">
      <button onClick={() => ir(a)} data-testid="volver"><ChevronLeft size={20} aria-hidden="true" />{items.find((i) => i.id === a)!.nombre}</button>
    </div>
  );
}
