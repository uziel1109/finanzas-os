// "Tus datos": PIN opcional (bloqueo de pantalla) e historial de cambios que guarda la base.
import { useState } from 'react';
import { History, LockKeyhole } from 'lucide-react';
import { crearPin, pinValido, verificarPin } from '@shared/pin';
import { formatoFechaHora } from '@shared/fechas';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useAvisar } from './Toasts';

export function SeccionPin() {
  const { perfil } = useDatos();
  const avisar = useAvisar();
  const [actual, setActual] = useState('');
  const [nuevo, setNuevo] = useState('');
  const [repite, setRepite] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const tiene = !!perfil.pinHash;
  const soloNumeros = (t: string) => t.replace(/\D/g, '').slice(0, 8);

  const confirmarActual = async () => (tiene ? verificarPin(actual, perfil.pinHash!, perfil.pinSal!) : true);

  const guardar = async () => {
    if (!pinValido(nuevo)) return avisar('error', 'El PIN debe tener de 4 a 8 números.');
    if (nuevo !== repite) return avisar('error', 'Los PIN no coinciden.');
    setOcupado(true);
    try {
      if (!(await confirmarActual())) return avisar('error', 'Tu PIN actual no es correcto.');
      const p = await crearPin(nuevo);
      await api.guardar('perfil', { id: 'perfil', pinHash: p.hash, pinSal: p.sal });
      setActual('');
      setNuevo('');
      setRepite('');
      avisar('ok', tiene ? 'PIN cambiado.' : 'PIN activado. Se pedirá al abrir la app y tras unos minutos sin usarla.');
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const quitar = async () => {
    setOcupado(true);
    try {
      if (!(await confirmarActual())) return avisar('error', 'Tu PIN actual no es correcto.');
      await api.guardar('perfil', { id: 'perfil', pinHash: null, pinSal: null });
      setActual('');
      avisar('ok', 'PIN quitado.');
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section className="card" aria-labelledby="t-pin">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><LockKeyhole size={18} aria-hidden="true" /></span>
          <div><h2 id="t-pin">PIN de la app</h2><p className="desc">Bloquea la pantalla si alguien más usa tu {api.plataforma() === 'desktop' ? 'equipo' : 'iPhone o iPad'}. No cifra tus datos: para eso están los respaldos.</p></div>
        </div>
        <span className={`chip ${tiene ? 'ok' : ''}`}>{tiene ? 'Activado' : 'Sin PIN'}</span>
      </div>
      <div className="form-grid">
        {tiene && <label className="field"><span className="label">PIN actual</span><input type="password" inputMode="numeric" value={actual} onChange={(e) => setActual(soloNumeros(e.target.value))} data-testid="pin-actual" /></label>}
        <label className="field"><span className="label">{tiene ? 'PIN nuevo' : 'PIN (4 a 8 números)'}</span><input type="password" inputMode="numeric" value={nuevo} onChange={(e) => setNuevo(soloNumeros(e.target.value))} data-testid="pin-nuevo" /></label>
        <label className="field"><span className="label">Repítelo</span><input type="password" inputMode="numeric" value={repite} onChange={(e) => setRepite(soloNumeros(e.target.value))} data-testid="pin-repite" /></label>
        <label className="field">
          <span className="label">Pedirlo tras</span>
          <select value={perfil.pinMinutos} onChange={(e) => api.guardar('perfil', { id: 'perfil', pinMinutos: Number(e.target.value) })}>
            {[1, 5, 15, 30, 60].map((m) => <option key={m} value={m}>{m} {m === 1 ? 'minuto' : 'minutos'} sin uso</option>)}
          </select>
        </label>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={ocupado || !nuevo} onClick={guardar} data-testid="pin-guardar">{tiene ? 'Cambiar PIN' : 'Activar PIN'}</button>
        {tiene && <button className="btn ghost" disabled={ocupado || !actual} onClick={quitar}>Quitar PIN</button>}
      </div>
      <p className="small faint" style={{ marginTop: 10 }}>Si lo olvidas, se recupera restaurando tu respaldo cifrado (con su contraseña).</p>
    </section>
  );
}

const ACCION = { alta: 'Agregaste', cambio: 'Cambiaste', baja: 'Borraste' } as const;
const TABLA: Record<string, string> = {
  perfil: 'perfil', parametros: 'parámetro', ingresos: 'ingreso', cuentas: 'cuenta', categorias: 'categoría', gastosFijos: 'gasto fijo', deudas: 'deuda', msi: 'MSI', pagosDeuda: 'pago de deuda', movimientos: 'movimiento',
  reglasCategoria: 'regla', mapeosImportacion: 'columnas de banco', presupuestos: 'presupuesto', planQuincena: 'plan de quincena', recortes: 'recorte', estimaciones: 'gasto variable', sobres: 'sobre', objetivos: 'meta',
  cierresMes: 'cierre de mes', instrumentos: 'instrumento', inversiones: 'inversión', aportaciones: 'aportación',
};

export function Historial() {
  const h = useTabla('historial', { orden: 'creado', desc: true, limite: 60 }).filas ?? [];
  return (
    <section className="card" aria-labelledby="t-historial">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><History size={18} aria-hidden="true" /></span>
          <div><h2 id="t-historial">Historial de cambios</h2><p className="desc">Lo último que agregaste, cambiaste o borraste. Se guarda solo en tu dispositivo (los últimos 1,500 cambios).</p></div>
        </div>
      </div>
      {h.length === 0 ? (
        <p className="muted">Aún no hay cambios registrados.</p>
      ) : (
        <ul className="mov-lista historial" data-testid="historial">
          {h.map((x) => (
            <li key={x.id} className="mov">
              <span className={`chip ${x.accion === 'baja' ? 'crit' : x.accion === 'alta' ? 'ok' : ''}`}>{ACCION[x.accion]}</span>
              <div className="mov-txt"><b>{TABLA[x.tabla] ?? x.tabla}</b><span className="small faint">{x.resumen}</span></div>
              <span className="small faint num">{formatoFechaHora(x.creado)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function borrarClaveIaSiExiste() {
  try {
    await api.ia.borrarClave();
  } catch (e) {
    console.warn(mensajeError(e));
  }
}
