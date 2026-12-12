// Estado con punto de color + texto: el color nunca comunica solo.
export type NivelEstado = 'ok' | 'warn' | 'serious' | 'crit' | 'none';

export function Estado({ nivel, texto }: { nivel: NivelEstado; texto: string }) {
  return (
    <span className={`status s-${nivel}`}>
      <span className="dot" aria-hidden="true" />
      {texto}
    </span>
  );
}
