// La cifra grande de un cuadro: ocupa el ancho que tiene sin salirse, sea $900 o $1,250,000.
export function Numero({ texto, testid }: { texto: string; testid?: string }) {
  return <b className="bt-num" style={{ ['--n' as string]: texto.length }} data-testid={testid}>{texto}</b>;
}
