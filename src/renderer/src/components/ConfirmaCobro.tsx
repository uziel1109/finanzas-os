// "Ya me pagaron": cuánto te depositaron y a qué cuenta. Al confirmar, el dinero se suma a esa cuenta.
import { useState } from 'react';
import { leerMonto } from '@shared/dinero';
import type { Dia } from '@shared/fechas';
import type { Fila } from '@shared/db/esquema';
import { mensajeError } from '../api';
import { cobrar, cuentasParaCobrar } from '../deudas/marcar';
import { useDiagnostico } from '../diagnostico/contexto';
import { aTextoMonto } from '../lib/formularios';
import { CampoAdornado } from './Campos';
import { useAvisar } from './Toasts';

export function ConfirmaCobro({ ingreso, fecha, cerrar }: { ingreso: Fila<'ingresos'>; fecha: Dia; cerrar: () => void }) {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const cuentas = cuentasParaCobrar(filas.cuentas);
  const [monto, setMonto] = useState(aTextoMonto(ingreso.monto));
  const [cuentaId, setCuentaId] = useState(() => cuentas.find((c) => c.id === ingreso.cuentaId)?.id ?? cuentas.find((c) => c.tipo === 'debito')?.id ?? cuentas[0]?.id ?? '');
  const [ocupado, setOcupado] = useState(false);
  const confirmar = async () => {
    const m = leerMonto(monto);
    if (cuentaId && (m === null || m <= 0)) return avisar('error', 'Escribe cuánto te depositaron.');
    setOcupado(true);
    try {
      avisar('ok', await cobrar(filas, ingreso, fecha, { monto: m ?? ingreso.monto, cuentaId }));
      cerrar();
    } catch (e) {
      avisar('error', mensajeError(e));
      setOcupado(false);
    }
  };
  return (
    <div className="cal-confirma">
      {cuentaId && (
        <label className="field">
          <span className="label">¿Cuánto te depositaron?</span>
          <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} data-testid="cobro-monto" />
        </label>
      )}
      <label className="field">
        <span className="label">¿A qué cuenta?</span>
        <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} data-testid="cobro-cuenta">
          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          <option value="">Ya está en mi saldo</option>
        </select>
      </label>
      <button className="btn primary sm" disabled={ocupado} onClick={confirmar} data-testid="cobro-confirmar">Confirmar</button>
      <button className="btn ghost sm" onClick={cerrar}>Cancelar</button>
    </div>
  );
}
