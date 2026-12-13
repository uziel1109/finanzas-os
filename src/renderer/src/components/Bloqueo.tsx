// Pantalla de bloqueo con PIN. El PIN protege la pantalla, no cifra los datos. Si lo olvidas, puedes restaurar tu
// respaldo cifrado (su contraseña prueba que es tuyo) y el PIN se quita.
import { useState } from 'react';
import { KeyRound, LockKeyhole } from 'lucide-react';
import { verificarPin } from '@shared/pin';
import { descifrarRespaldo, EXTENSION_RESPALDO } from '@shared/respaldo';
import { useDatos } from '../datos';
import { api, mensajeError } from '../api';
import { abrirArchivo } from '../lib/archivos';
import { Logo } from './Marca';

export function Bloqueo({ desbloquear }: { desbloquear: () => void }) {
  const { perfil } = useDatos();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [olvido, setOlvido] = useState(false);
  const [contrasena, setContrasena] = useState('');
  const [archivo, setArchivo] = useState<{ nombre: string; bytes: Uint8Array } | null>(null);

  const probar = async () => {
    if (!perfil.pinHash || !perfil.pinSal) return desbloquear();
    setOcupado(true);
    const ok = await verificarPin(pin, perfil.pinHash, perfil.pinSal);
    setOcupado(false);
    if (ok) desbloquear();
    else {
      setError('PIN incorrecto.');
      setPin('');
    }
  };

  const restaurar = async () => {
    if (!archivo) return;
    setOcupado(true);
    setError(null);
    try {
      const v = await descifrarRespaldo(archivo.bytes, contrasena);
      await api.restaurar(v);
      await api.guardar('perfil', { id: 'perfil', pinHash: null, pinSal: null });
      desbloquear();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="lock" data-testid="bloqueo">
      <div className="lock-card">
        <div className="brand-mark" style={{ width: 52, height: 52, borderRadius: 16 }}><Logo size={26} /></div>
        <h1 style={{ fontSize: 24 }}>FINANZAS OS</h1>
        {!olvido ? (
          <form
            className="stack"
            style={{ gap: 12, width: '100%' }}
            onSubmit={(e) => {
              e.preventDefault();
              void probar();
            }}
          >
            <label className="field">
              <span className="label"><LockKeyhole size={14} aria-hidden="true" /> Escribe tu PIN</span>
              <input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(null); }} aria-invalid={!!error} autoFocus data-testid="pin-entrada" className="pin-input" />
              {error && <span className="err" role="alert">{error}</span>}
            </label>
            <button className="btn primary block" disabled={pin.length < 4 || ocupado} data-testid="pin-entrar">{ocupado ? 'Revisando…' : 'Entrar'}</button>
            <button type="button" className="btn ghost sm" onClick={() => { setOlvido(true); setError(null); }}>¿Olvidaste tu PIN?</button>
          </form>
        ) : (
          <div className="stack" style={{ gap: 12, width: '100%' }}>
            <p className="small muted">El PIN no se puede recuperar. Abre tu respaldo cifrado con su contraseña: se restauran tus datos de ese día y se quita el PIN. Lo que registraste después del respaldo no se recupera.</p>
            <button className="btn" onClick={async () => setArchivo(await abrirArchivo([EXTENSION_RESPALDO]).catch(() => null))}><KeyRound size={16} aria-hidden="true" />{archivo ? archivo.nombre : 'Elegir respaldo'}</button>
            {archivo && (
              <label className="field">
                <span className="label">Contraseña del respaldo</span>
                <input type="password" autoComplete="current-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
              </label>
            )}
            {error && <span className="err" role="alert">{error}</span>}
            <button className="btn primary block" disabled={!archivo || !contrasena || ocupado} onClick={restaurar}>{ocupado ? 'Restaurando…' : 'Restaurar y quitar el PIN'}</button>
            <button className="btn ghost sm" onClick={() => setOlvido(false)}>Volver</button>
          </div>
        )}
      </div>
    </div>
  );
}
