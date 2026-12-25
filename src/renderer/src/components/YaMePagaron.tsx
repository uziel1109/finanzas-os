// "Ya me pagaron": suma el depósito a tu cuenta. Si llegó antes de su día (fin de semana, aguinaldo), el dinero tiene
// que durar hasta el cobro que sigue; sin esto, la app contaría solo hasta mañana y casi todo parecería libre.
import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { fechasEnDias, hoy, sumarDias } from '@shared/fechas';
import type { cobrosDesde } from '@shared/fechas';
import { mensajeError } from '../api';
import { useDatos } from '../datos';
import { deshacerCobro } from '../deudas/marcar';
import { cobrosProgramados, useDiagnostico } from '../diagnostico/contexto';
import { ConfirmaCobro } from './ConfirmaCobro';
import { useAvisar } from './Toasts';

const fecha = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

export function YaMePagaron({ cobros }: { cobros: ReturnType<typeof cobrosDesde> }) {
  const { filas } = useDiagnostico();
  const { perfil } = useDatos();
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState<string | null>(null);
  const programados = cobrosProgramados(filas, hoy(), perfil.cobroAdelantado);
  // Lo que ya debió llegar estos días o llega en la semana, y todavía no está en tus cuentas.
  const faltan = programados
    .flatMap((c) => fechasEnDias(sumarDias(hoy(), -4), sumarDias(hoy(), 7), c.dias).filter((d) => !c.cobradas?.includes(d)).map((d) => ({ clave: `${c.id}-${d}`, dia: d, ingreso: filas.ingresos.find((i) => i.id === c.id)! })))
    .sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : b.ingreso.monto - a.ingreso.monto));
  const deshacer = async () => {
    try {
      const suyos = programados.filter((c) => fechasEnDias(sumarDias(cobros.calendario, -1), cobros.calendario, c.dias).length);
      for (const c of suyos) await deshacerCobro(filas.ingresos.find((i) => i.id === c.id)!, cobros.calendario, perfil.cobroAdelantado);
      avisar('info', `Listo: vuelve a contar hasta tu cobro del ${fecha(cobros.calendario)}.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <>
      {cobros.yaPagado && (
        <p className="small cobro-adelantado" data-testid="cobro-adelantado">
          <BadgeCheck size={15} aria-hidden="true" />
          <span>Cobrada: cuenta hasta el <b>{fecha(cobros.despues)}</b></span>
          <button className="btn ghost sm" onClick={deshacer}>Deshacer</button>
        </p>
      )}
      {faltan.map((f) => (
        <div key={f.clave} className="small cobro-adelantado" data-testid="cobro-pregunta">
          <span>¿Ya te pagaron {f.ingreso.nombre} del {fecha(f.dia)}?</span>
          {abierto === f.clave ? <ConfirmaCobro ingreso={f.ingreso} fecha={f.dia} cerrar={() => setAbierto(null)} /> : <button className="btn sm" onClick={() => setAbierto(f.clave)} data-testid="ya-me-pagaron">Ya me pagaron</button>}
        </div>
      ))}
    </>
  );
}
