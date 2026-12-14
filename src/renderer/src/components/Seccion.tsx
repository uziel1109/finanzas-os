// Secciones que se abren y cierran (cerradas solo muestran su dato clave) y cifras grandes para lo importante.
// Cada sección recuerda en este dispositivo si la dejaste abierta. Las pruebas automáticas abren todo con
// localStorage['finanzasos-detalle'] = 'abierto'.
import { useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

const todoAbierto = () => {
  try {
    return localStorage.getItem('finanzasos-detalle') === 'abierto';
  } catch {
    return false;
  }
};

export function Seccion({ id, titulo, icono: I, resumen, abierta = false, children, className = '', domId, testid }: { id: string; titulo: ReactNode; icono?: LucideIcon; resumen?: ReactNode; abierta?: boolean; children: ReactNode; className?: string; domId?: string; testid?: string }) {
  const clave = `finanzasos-seccion-${id}`;
  const [open, setOpen] = useState(() => {
    if (todoAbierto()) return true;
    const g = localStorage.getItem(clave);
    return g === null ? abierta : g === '1';
  });
  return (
    <details
      className={`card seccion ${className}`}
      open={open}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        if (o === open) return;
        setOpen(o);
        localStorage.setItem(clave, o ? '1' : '0');
      }}
      id={domId}
      data-seccion={id}
      data-testid={testid ?? `seccion-${id}`}
    >
      <summary className="sec-head">
        <span className="sec-titulo">
          {I && <span className="icon-badge"><I size={18} aria-hidden="true" /></span>}
          <span className="sec-nombre">{titulo}</span>
        </span>
        {resumen !== undefined && resumen !== null && <span className="sec-resumen">{resumen}</span>}
        <ChevronDown size={20} className="sec-flecha" aria-hidden="true" />
      </summary>
      {open && <div className="sec-cuerpo">{children}</div>}
    </details>
  );
}

export interface Cifra {
  etiqueta: string;
  valor: ReactNode;
  pie?: ReactNode;
  acento?: boolean;
  testid?: string;
  extra?: ReactNode;
}

/** Fila de cifras grandes: lo primero que se ve de una pantalla. */
export function Cifras({ items, testid }: { items: Cifra[]; testid?: string }) {
  return (
    <section className="cifras" data-testid={testid}>
      {items.map((c) => (
        <div key={c.etiqueta} className={`cifra${c.acento ? ' acento' : ''}`}>
          <span className="cifra-etq">{c.etiqueta}</span>
          <b className="cifra-valor" data-testid={c.testid}>{c.valor}</b>
          {c.extra}
          {c.pie && <span className="cifra-pie">{c.pie}</span>}
        </div>
      ))}
    </section>
  );
}

/** Dato corto para el resumen de una sección cerrada: "Etiqueta $valor". */
export function Dato({ etiqueta, valor, acento }: { etiqueta?: string; valor: ReactNode; acento?: boolean }) {
  return (
    <span className={`dato${acento ? ' acento' : ''}`}>
      {etiqueta && <span className="dato-etq">{etiqueta}</span>}
      <b>{valor}</b>
    </span>
  );
}
