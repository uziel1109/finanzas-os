// Piezas comunes de las pantallas: encabezado, estado vacío, botón de copiar y selector de mes.
import { useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Info, Stethoscope, type LucideIcon } from 'lucide-react';
import { nombreMes, sumarMeses, type Mes } from '@shared/fechas';
import type { Ir } from '../App';

export const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Los 4 tonos de la app (rosa, azul, agua y profundo): uno por sección, nunca más. */
export type Tono = 'rosa' | 'azul' | 'agua' | 'profundo';
export const tonoDeGrupo = (grupo: string): Tono => (grupo.startsWith('Tu camino') || grupo.startsWith('Diagnóstico') ? 'rosa' : grupo.startsWith('Día a día') ? 'azul' : grupo.startsWith('Herramienta') ? 'agua' : 'profundo');

/** Encabezado de pantalla: ícono en su tono, título y la explicación detrás de un botón (menos texto a la vista). */
export function Encabezado({ icono: I, grupo, titulo, sub, children }: { icono: LucideIcon; grupo: string; titulo: string; sub?: ReactNode; children?: ReactNode }) {
  const [info, setInfo] = useState(false);
  return (
    <header className="page-head">
      <div className="ph-main">
        <span className={`ph-icono t-${tonoDeGrupo(grupo)}`} aria-hidden="true"><I size={24} /></span>
        <div style={{ minWidth: 0 }}>
          <span className="eyebrow micro">{grupo}</span>
          <h1>
            {titulo}
            {sub && (
              <button className="info-btn" aria-expanded={info} aria-label={info ? 'Ocultar explicación' : '¿Qué es esto?'} onClick={() => setInfo(!info)}>
                <Info size={17} aria-hidden="true" />
              </button>
            )}
          </h1>
        </div>
      </div>
      {children && <div className="row">{children}</div>}
      {sub && info && <p className="sub ph-sub">{sub}</p>}
    </header>
  );
}

export function Vacio({ icono: I, titulo, texto, children, testid }: { icono: LucideIcon; titulo: string; texto: string; children?: ReactNode; testid?: string }) {
  return (
    <section className="card vacio" data-testid={testid}>
      <span className="icon-badge brand" style={{ width: 56, height: 56, borderRadius: 18 }}><I size={26} aria-hidden="true" /></span>
      <h2>{titulo}</h2>
      <p className="muted">{texto}</p>
      {children && <div className="row" style={{ justifyContent: 'center' }}>{children}</div>}
    </section>
  );
}

export function PideDiagnostico({ ir, texto }: { ir: Ir; texto: string }) {
  return (
    <Vacio icono={Stethoscope} titulo="Primero, tu diagnóstico" texto={texto}>
      <button className="btn primary" onClick={() => ir('diagnostico')}><Stethoscope size={17} aria-hidden="true" />Comenzar mi diagnóstico</button>
    </Vacio>
  );
}

export function BotonCopiar({ texto, etiqueta = 'Copiar' }: { texto: string; etiqueta?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      className="btn sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        } catch {
          /* sin portapapeles: el texto se puede seleccionar */
        }
      }}
    >
      {copiado ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copiado ? 'Copiado' : etiqueta}
    </button>
  );
}

export function SelectorMes({ mes, cambiar, max }: { mes: Mes; cambiar: (m: Mes) => void; max?: Mes }) {
  return (
    <div className="mes-sel" role="group" aria-label="Mes">
      <button className="btn ghost icon sm" aria-label="Mes anterior" onClick={() => cambiar(sumarMeses(mes, -1))}><ChevronLeft size={18} /></button>
      <b data-testid="mes-actual">{mayuscula(nombreMes(mes))}</b>
      <button className="btn ghost icon sm" aria-label="Mes siguiente" disabled={!!max && mes >= max} onClick={() => cambiar(sumarMeses(mes, 1))}><ChevronRight size={18} /></button>
    </div>
  );
}

/** Barra de avance con estado (el color nunca comunica solo: siempre va con texto). */
export function Avance({ valor, estado = 'brand', etiqueta }: { valor: number; estado?: 'brand' | 'ok' | 'warn' | 'crit'; etiqueta: string }) {
  const pct = Math.max(0, Math.min(1, valor)) * 100;
  return (
    <div className={`bar ${estado}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={etiqueta}>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}
