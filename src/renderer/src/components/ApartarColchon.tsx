// "Apartar mi colchón": pasa dinero de tu cuenta de diario a tu colchón (una cuenta aparte, aunque sea en el mismo
// banco). Lo del colchón ya no cuenta como dinero para gastar, pero sigue contando como tu fondo para imprevistos.
// "Sacar del colchón" hace lo contrario: lo regresa a tu cuenta y vuelve a contar para gastar.
import { useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { ahora, hoy } from '@shared/fechas';
import { transferencia } from '@shared/movimientos';
import { api, mensajeError } from '../api';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { CampoAdornado } from './Campos';
import { useAvisar } from './Toasts';
import { Medidor } from './Visual';

export function ApartarColchon() {
  const { filas, dx, saldos } = useDiagnostico();
  const { v } = useDatos();
  const avisar = useAvisar();
  const [modo, setModo] = useState<null | 'apartar' | 'sacar'>(null);
  const [colchonId, setColchonId] = useState('');
  const [monto, setMonto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const vivas = filas.cuentas.filter((c) => !c.archivada && c.ambito === 'personal' && !c.restringida && (c.tipo === 'debito' || c.tipo === 'efectivo'));
  const colchones = vivas.filter((c) => c.esColchon);
  const enColchon = colchones.reduce((a, c) => a + Math.max(0, saldos.get(c.id) ?? 0), 0);
  const origenes = vivas.filter((c) => !c.esColchon).sort((a, b) => (saldos.get(b.id) ?? 0) - (saldos.get(a.id) ?? 0));
  const [origenId, setOrigenId] = useState('');
  const origen = origenes.find((c) => c.id === origenId) ?? origenes[0] ?? null;
  const meta = Math.round(dx.esenciales * v.colchon_minimo_meses);
  const sugerido = Math.max(0, meta - enColchon);
  const conSaldo = colchones.filter((c) => (saldos.get(c.id) ?? 0) > 0);
  const colchon = conSaldo.find((c) => c.id === colchonId) ?? conSaldo[0] ?? null;
  const enEse = colchon ? Math.max(0, saldos.get(colchon.id) ?? 0) : 0;
  const cerrar = () => {
    setModo(null);
    setMonto('');
  };
  const mover = (de: string, a: string, m: number, fecha: string, nota: string) =>
    api.guardarVarios(
      'movimientos',
      transferencia(de, a, m, fecha, crypto.randomUUID(), nota).map((x) => ({ fecha, monto: x.monto, cuentaId: x.cuentaId, transferenciaId: x.transferenciaId, comercio: x.comercio, clase: 'transferencia' as const, origen: 'manual' as const, ambito: 'personal' as const })),
    );

  const apartar = async () => {
    const m = leerMonto(monto);
    if (!origen) return;
    if (m === null || m <= 0) return avisar('error', 'Escribe cuánto quieres apartar.');
    setOcupado(true);
    try {
      const fecha = hoy();
      const destino = colchones[0] ?? (await api.guardar('cuentas', { nombre: 'Colchón', tipo: 'debito', esColchon: true, saldoInicial: 0, fechaSaldoInicial: fecha, saldoCapturado: ahora(), ambito: 'personal' }));
      await mover(origen.id, destino.id, m, fecha, 'Colchón');
      avisar('ok', `Apartaste ${formatoMXN(m)} para tu colchón. Ya no cuenta como dinero para gastar.`);
      cerrar();
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const sacar = async () => {
    const m = leerMonto(monto);
    if (!origen || !colchon) return;
    if (m === null || m <= 0) return avisar('error', 'Escribe cuánto quieres sacar.');
    if (m > enEse) return avisar('error', `En ${colchon.nombre} solo tienes ${formatoMXN(enEse)}.`);
    setOcupado(true);
    try {
      await mover(colchon.id, origen.id, m, hoy(), 'Del colchón');
      avisar('ok', `Regresaste ${formatoMXN(m)} a ${origen.nombre}. Ya cuenta como dinero para gastar.`);
      cerrar();
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  if (!origenes.length) return null;
  if (modo === 'sacar' && colchon) {
    return (
      <div className="card-inset colchon-form" data-testid="colchon-sacar-form">
        <p className="small">El dinero regresa a tu cuenta y vuelve a contar como dinero para gastar. Úsalo para un imprevisto real o si apartaste de más.</p>
        <div className="form-grid" style={{ marginTop: 8 }}>
          <label className="field">
            <span className="label">Cuánto sacas</span>
            <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" data-testid="colchon-sacar-monto" />
            <span className="hint">
              En tu colchón tienes {formatoMXN(enEse)}.{' '}
              <button type="button" className="link-btn" onClick={() => setMonto((enEse / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} data-testid="colchon-sacar-todo">Sacar todo</button>
            </span>
          </label>
          {conSaldo.length > 1 && (
            <label className="field">
              <span className="label">De</span>
              <select value={colchon.id} onChange={(e) => setColchonId(e.target.value)}>
                {conSaldo.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {formatoMXN(saldos.get(c.id) ?? 0)}</option>)}
              </select>
            </label>
          )}
          {origenes.length > 1 && (
            <label className="field">
              <span className="label">A la cuenta</span>
              <select value={origen?.id ?? ''} onChange={(e) => setOrigenId(e.target.value)} data-testid="colchon-sacar-cuenta">
                {origenes.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {formatoMXN(saldos.get(c.id) ?? 0)}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary sm" disabled={ocupado} onClick={sacar} data-testid="colchon-sacar-guardar">Sacar{origen ? ` a ${origen.nombre}` : ''}</button>
          <button className="btn ghost sm" onClick={cerrar}>Cancelar</button>
        </div>
      </div>
    );
  }
  if (modo !== 'apartar') {
    return (
      <div className="colchon-fila" data-testid="colchon-resumen">
        <div className="colchon-info">
          <span className="small">
            <PiggyBank size={15} aria-hidden="true" /> {enColchon > 0 ? <>Tu colchón: <b>{formatoMXN(enColchon)}</b>{meta > 0 ? <> de {formatoMXN(meta)}</> : null}, aparte (no cuenta para gastar).</> : 'Tu colchón está mezclado con tu dinero para gastar.'}
          </span>
          {meta > 0 && <Medidor valor={enColchon} max={meta} etiqueta={`Colchón: ${formatoMXN(enColchon)} de ${formatoMXN(meta)}`} testid="colchon-medidor" />}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => setModo('apartar')} data-testid="apartar-colchon">Apartar mi colchón</button>
          {enColchon > 0 && <button className="btn sm" onClick={() => setModo('sacar')} data-testid="sacar-colchon">Sacar del colchón</button>}
        </div>
      </div>
    );
  }
  return (
    <div className="card-inset colchon-form" data-testid="colchon-form">
      <p className="small">Pásalo a una cuenta o apartado distinto al de tu tarjeta de diario (en tu banco o app se llama "apartado", "cajita" o "reserva"). La app lo deja de contar para gastar; sigue siendo tu fondo para imprevistos.</p>
      <div className="form-grid" style={{ marginTop: 8 }}>
        <label className="field">
          <span className="label">Cuánto apartas</span>
          <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder={sugerido > 0 ? String(sugerido / 100) : '0'} data-testid="colchon-monto" />
          {meta > 0 && <span className="hint">Tu meta mínima: {formatoMXN(meta)} ({v.colchon_minimo_meses} {v.colchon_minimo_meses === 1 ? 'mes' : 'meses'} de gastos esenciales). {enColchon > 0 ? `Ya tienes ${formatoMXN(enColchon)}.` : ''}</span>}
        </label>
        {origenes.length > 1 && (
          <label className="field">
            <span className="label">Desde</span>
            <select value={origen?.id ?? ''} onChange={(e) => setOrigenId(e.target.value)}>
              {origenes.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {formatoMXN(saldos.get(c.id) ?? 0)}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary sm" disabled={ocupado} onClick={apartar} data-testid="colchon-guardar">Apartar</button>
        <button className="btn ghost sm" onClick={cerrar}>Cancelar</button>
      </div>
      <p className="small faint" style={{ marginTop: 8 }}>Si un día lo necesitas, usa "Sacar del colchón".</p>
    </div>
  );
}
