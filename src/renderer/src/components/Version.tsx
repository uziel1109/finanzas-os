// "Tus datos": qué versión tienes y, en la web, buscar una actualización a mano.
import { useEffect, useState } from 'react';
import { BadgeCheck, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { buscarActualizacion, versionInstalada } from '../lib/actualizacion';
import { useAvisar } from './Toasts';

export function SeccionVersion() {
  const avisar = useAvisar();
  const web = api.plataforma() === 'web';
  const [instalada, setInstalada] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    if (web) void versionInstalada().then(setInstalada);
  }, [web]);

  const buscar = async () => {
    setBuscando(true);
    const r = await buscarActualizacion();
    setBuscando(false);
    if (r === 'nueva') avisar('ok', 'Versión nueva descargada. Toca "Actualizar" arriba para usarla.');
    else if (r === 'al-dia') avisar('ok', 'Ya tienes la versión más reciente.');
    else if (r === 'sin-conexion') avisar('error', 'Sin conexión: conéctate a internet para buscar actualizaciones.');
    else avisar('info', 'Las actualizaciones automáticas se activan al abrir la app instalada desde la pantalla de inicio.');
  };

  return (
    <section className="card" aria-labelledby="t-version">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><BadgeCheck size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-version">Versión de la app</h2>
            <p className="desc">{web ? 'La app se actualiza sola cuando tienes internet; si hay versión nueva, aparece un aviso arriba para usarla.' : 'Las versiones nuevas de escritorio se instalan con el instalador más reciente.'}</p>
          </div>
        </div>
      </div>
      <p className="small" data-testid="version-app">
        Versión <b>{__APP_VERSION__}</b> · compilada el <b>{__BUILD_ID__}</b>
        {web && instalada && instalada !== __BUILD_ID__ && <span className="faint"> (guardada para usar sin conexión: {instalada})</span>}
      </p>
      {web && (
        <button className="btn" style={{ marginTop: 12 }} onClick={buscar} disabled={buscando} data-testid="buscar-actualizacion">
          <RefreshCw size={16} aria-hidden="true" />
          {buscando ? 'Buscando…' : 'Buscar actualización'}
        </button>
      )}
    </section>
  );
}
