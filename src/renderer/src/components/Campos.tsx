// Campos con prefijo o sufijo ($, %) e interruptor.
import { forwardRef, type InputHTMLAttributes } from 'react';

type PropsInput = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { pre?: string; suf?: string };

export const CampoAdornado = forwardRef<HTMLInputElement, PropsInput>(function CampoAdornado({ pre, suf, className, ...props }, ref) {
  return (
    <div className={`adorn${pre ? ' has-pre' : ''}${suf ? ' has-suf' : ''}`}>
      {pre && <span className="pre" aria-hidden="true">{pre}</span>}
      <input type="text" inputMode="decimal" autoComplete="off" className={className} ref={ref} {...props} />
      {suf && <span className="suf" aria-hidden="true">{suf}</span>}
    </div>
  );
});

export function Interruptor({ activo, cambiar, texto, testid }: { activo: boolean; cambiar: (v: boolean) => void; texto: string; testid?: string }) {
  return (
    <button type="button" role="switch" aria-checked={activo} className="switch" onClick={() => cambiar(!activo)} data-testid={testid}>
      <span className="track" aria-hidden="true" />
      {texto}
    </button>
  );
}
