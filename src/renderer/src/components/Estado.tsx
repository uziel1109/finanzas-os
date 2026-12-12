// Estado con icono + texto: el color nunca comunica solo.
import { CircleCheck, Clock3, OctagonAlert, TriangleAlert, Minus } from 'lucide-react';

export type NivelEstado = 'ok' | 'warn' | 'serious' | 'crit' | 'none';
const ICONO = { ok: CircleCheck, warn: Clock3, serious: TriangleAlert, crit: OctagonAlert, none: Minus };

export function Estado({ nivel, texto }: { nivel: NivelEstado; texto: string }) {
  const I = ICONO[nivel];
  return (
    <span className={`status chip ${nivel === 'none' ? '' : nivel}`}>
      <I aria-hidden="true" />
      {texto}
    </span>
  );
}
