// Utilidades de gráficas: eje en pesos compacto y tooltip con el mismo estilo en todas las pantallas.
import type { TooltipProps } from 'recharts';
import { formatoMXN } from '@shared/dinero';

const compacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });
export const ejeMXN = (c: number) => `$${compacto.format(c / 100)}`;

export interface SerieTip {
  clave: string;
  nombre: string;
  color: string;
  /** Línea punteada en la muestra de color. */
  punteada?: boolean;
}

/** Tooltip: título (etiqueta del eje X) y una fila por serie, con su muestra de color y el monto. */
export function tipGrafica(series: SerieTip[], titulo: (label: unknown) => string) {
  return function Tip({ active, payload, label }: TooltipProps<number, string>) {
    if (!active || !payload?.length) return null;
    const fila = payload[0].payload as Record<string, unknown>;
    return (
      <div className="tt">
        <b>{titulo(label)}</b>
        {series.map((s) => {
          const v = fila[s.clave];
          const texto = Array.isArray(v) ? `${formatoMXN(Number(v[0]))} a ${formatoMXN(Number(v[1]))}` : typeof v === 'number' ? formatoMXN(v) : '—';
          return (
            <div key={s.clave}>
              <span className="row" style={{ gap: 6 }}>
                <span className="swatch" style={{ background: s.punteada ? 'transparent' : s.color, borderTop: s.punteada ? `2px dashed ${s.color}` : undefined }} aria-hidden="true" />
                {s.nombre}
              </span>
              <span className="num">{texto}</span>
            </div>
          );
        })}
      </div>
    );
  };
}
