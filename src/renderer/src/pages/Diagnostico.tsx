import { useState } from 'react';
import { useDatos } from '../datos';
import { Asistente } from '../diagnostico/Asistente';
import { Reporte } from '../diagnostico/Reporte';

/** Sin diagnóstico: el asistente. Con diagnóstico: el reporte, con opción de editar cualquier paso. */
export function Diagnostico({ pasoInicial }: { pasoInicial?: number | null }) {
  const { perfil } = useDatos();
  const [editando, setEditando] = useState<number | null>(pasoInicial ?? null);
  if (!perfil.diagnosticoCompleto || editando !== null) {
    return <Asistente pasoInicial={editando ?? 0} terminar={() => setEditando(null)} />;
  }
  return <Reporte editar={(p) => setEditando(p)} />;
}
