// "Pon lo que tienes hoy": corrige el saldo de cada cuenta en el momento, sin pasar por el diagnóstico.
import { useState } from 'react';
import { leerMonto } from '@shared/dinero';
import { ahora, hoy } from '@shared/fechas';
import { capturarSaldo } from '@shared/movimientos';
import type { NuevaFila } from '@shared/db/esquema';
import { api, mensajeError } from '../api';
import { useDiagnostico } from '../diagnostico/contexto';
import { aTextoMonto } from '../lib/formularios';
import { CampoAdornado } from './Campos';
import { useAvisar } from './Toasts';

export function Saldos({ cerrar }: { cerrar?: () => void }) {
  const { filas, saldos, libre } = useDiagnostico();
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState(false);
  const noCuadra = libre?.motivo === 'saldo';
  const cuentas = filas.cuentas
    .filter((c) => !c.archivada && c.ambito === 'personal' && (c.tipo === 'debito' || c.tipo === 'efectivo'))
    .sort((a, b) => Number(a.restringida) - Number(b.restringida) || Number(a.esColchon) - Number(b.esColchon));
  // Un saldo en negativo se deja en blanco: hay que escribir el del banco.
  const [textos, setTextos] = useState<Record<string, string>>(() => Object.fromEntries(cuentas.map((c) => [c.id, (saldos.get(c.id) ?? 0) < 0 ? '' : aTextoMonto(saldos.get(c.id) ?? 0)])));
  const guardar = async () => {
    const cambios: NuevaFila<'cuentas'>[] = [];
    for (const c of cuentas) {
      const m = leerMonto(textos[c.id] ?? '');
      if (m === null || m < 0) return avisar('error', `Escribe cuánto tienes en ${c.nombre}. Si no tienes nada, pon 0.`);
      if (m !== (saldos.get(c.id) ?? 0)) cambios.push({ id: c.id, nombre: c.nombre, tipo: c.tipo, ...capturarSaldo(c.id, m, filas.movimientos, hoy(), ahora()) });
    }
    setOcupado(true);
    try {
      if (cambios.length) await api.guardarVarios('cuentas', cambios);
      avisar('ok', 'Tus saldos quedaron al día.');
      cerrar?.();
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className="card" aria-labelledby="t-saldos" data-testid="saldos">
      <h2 id="t-saldos">¿Cuánto tienes hoy?</h2>
      <p className="saldos-nota">
        {noCuadra ? 'Una cuenta salió en negativo. Suele pasar cuando marcas pagos y falta sumar el dinero con el que los hiciste. Copia aquí los saldos de tu banco y queda corregido.' : 'Copia los saldos de tu banco.'}
      </p>
      <div className="saldos-campos">
        {cuentas.map((c) => (
          <label key={c.id} className="field">
            <span className="label">{c.nombre}{c.restringida && !/vale/i.test(c.nombre) ? ' (vales)' : c.esColchon && !/colch/i.test(c.nombre) ? ' (colchón)' : ''}</span>
            <CampoAdornado pre="$" value={textos[c.id] ?? ''} placeholder="0" onChange={(e) => setTextos((t) => ({ ...t, [c.id]: e.target.value }))} data-testid={`saldo-hoy-${c.nombre}`} />
          </label>
        ))}
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary" disabled={ocupado} onClick={guardar} data-testid="saldos-guardar">Guardar</button>
        {cerrar && !noCuadra && <button className="btn ghost" onClick={cerrar}>Cancelar</button>}
      </div>
    </section>
  );
}
