// Cada número indica de dónde sale: DATO, CÁLCULO, ESTIMACIÓN o RECOMENDACIÓN. Al tocarlo muestra la fórmula y los supuestos.
import { useId, useState } from 'react';
import { Info } from 'lucide-react';

export type TipoEtiqueta = 'DATO' | 'CALCULO' | 'ESTIMACION' | 'RECOMENDACION';
const TEXTO: Record<TipoEtiqueta, string> = { DATO: 'DATO', CALCULO: 'CÁLCULO', ESTIMACION: 'ESTIMACIÓN', RECOMENDACION: 'RECOMENDACIÓN' };

export function Etiqueta({ tipo, formula, supuestos }: { tipo: TipoEtiqueta; formula: string; supuestos?: string[] }) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  return (
    <div>
      <button type="button" className="tag" aria-expanded={abierta} aria-controls={id} onClick={() => setAbierta(!abierta)} title="¿Cómo se calcula?">
        <Info size={13} aria-hidden="true" />
        {TEXTO[tipo]}
      </button>
      {abierta && (
        <div id={id} className="formula" role="note">
          <div>{formula}</div>
          {supuestos && supuestos.length > 0 && (
            <ul>
              {supuestos.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
