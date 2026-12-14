// "Ya me pagaron": cuando el depósito llega antes del día de cobro (fin de semana, aguinaldo), el dinero tiene que
// durar hasta el cobro que sigue. Sin esto, la app contaría solo hasta mañana y casi todo parecería libre.
import { BadgeCheck } from 'lucide-react';
import { diasEntre, hoy } from '@shared/fechas';
import type { cobrosDesde } from '@shared/fechas';
import { api, mensajeError } from '../api';
import { useAvisar } from './Toasts';

const fecha = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });

export function YaMePagaron({ cobros }: { cobros: ReturnType<typeof cobrosDesde> }) {
  const avisar = useAvisar();
  const marcar = (dia: string | null) =>
    api.guardar('perfil', { id: 'perfil', cobroAdelantado: dia }).then(
      () => avisar('ok', dia ? `Listo: tu dinero tiene que durar hasta tu cobro del ${fecha(cobros.despues)}.` : `Listo: vuelve a contar hasta tu cobro del ${fecha(cobros.calendario)}.`),
      (e) => avisar('error', mensajeError(e)),
    );
  if (cobros.yaPagado) {
    return (
      <p className="small cobro-adelantado" data-testid="cobro-adelantado">
        <BadgeCheck size={15} aria-hidden="true" />
        <span>Ya te depositaron la quincena del {fecha(cobros.calendario)}: cuenta hasta tu cobro del <b>{fecha(cobros.despues)}</b>.</span>
        <button className="btn ghost sm" onClick={() => marcar(null)}>Aún no me pagan</button>
      </p>
    );
  }
  if (diasEntre(hoy(), cobros.calendario) > 7) return null;
  return (
    <p className="small cobro-adelantado" data-testid="cobro-pregunta">
      <span>¿Ya te depositaron la quincena del {fecha(cobros.calendario)}?</span>
      <button className="btn sm" onClick={() => marcar(cobros.calendario)} data-testid="ya-me-pagaron">Ya me pagaron</button>
    </p>
  );
}
