// Navegación: cuatro lugares (Inicio, Movimientos, Deudas y Más). Arriba en iPad y escritorio, abajo en el teléfono.
import {
  ArrowLeftRight, CalendarCheck, ChevronLeft, CircleHelp, CreditCard, Database, Ellipsis, Flag, Home, Landmark, Plus, Receipt, SlidersHorizontal, Stethoscope,
  TrendingUp, WalletCards, type LucideIcon,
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
  dinero: WalletCards, quincena: CalendarCheck, fijos: Receipt,
  camino: Flag, inversiones: TrendingUp, patrimonio: Landmark,
  diagnostico: Stethoscope, datos: Database, parametros: SlidersHorizontal,
} satisfies Record<Pagina, LucideIcon>;

/** Los cuatro lugares del menú. */
export const PRINCIPALES: Pagina[] = ['inicio', 'movimientos', 'deudas', 'mas'];
/** Pantallas a las que se entra desde otra: al volver, regresas ahí. Las demás vienen de "Más". */
const VIENE_DE: Partial<Record<Pagina, Pagina>> = { dinero: 'inicio', parametros: 'datos' };
const anterior = (p: Pagina): Pagina => VIENE_DE[p] ?? 'mas';

interface Props {
  items: ItemNav[];
  pagina: Pagina;
  ir: (p: Pagina) => void;
}

/** En qué lugar del menú estás (una pantalla de "Más" cuenta como Más). */
const lugar = (p: Pagina): Pagina => (PRINCIPALES.includes(p) ? p : lugar(anterior(p)));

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

/** Regreso desde una pantalla que no está en el menú. */
export function Volver({ items, pagina, ir }: Props) {
  if (PRINCIPALES.includes(pagina)) return null;
  const a = anterior(pagina);
  return (
    <div className="volver">
      <button onClick={() => ir(a)} data-testid="volver"><ChevronLeft size={20} aria-hidden="true" />{items.find((i) => i.id === a)!.nombre}</button>
    </div>
  );
}
