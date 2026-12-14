import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './styles.css';
import { App } from './App';
import { DatosProvider } from './datos';
import { DiagnosticoProvider } from './diagnostico/contexto';
import { registrarServiceWorker } from './lib/actualizacion';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div className="page">
          <div className="card">
            <h2>Ocurrió un error en la interfaz</h2>
            <p className="muted">Recarga la vista para continuar.</p>
            <pre className="small" style={{ whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
            <button className="btn primary" onClick={() => this.setState({ error: null })}>
              Reintentar
            </button>
          </div>
        </div>
      );
    return this.props.children;
  }
}

function fallaArranque(mensaje: string) {
  const root = document.getElementById('root')!;
  root.innerHTML = '<div class="page"><div class="card"><h2>FINANZAS OS no pudo iniciar</h2><p class="muted"></p></div></div>';
  root.querySelector('p')!.textContent = mensaje;
}

async function arrancar() {
  // Sin el puente de Electron estamos en la versión web (iPad/navegador): se crea el puente local.
  if (!window.finanzasos) {
    const { crearPuenteWeb } = await import('./web/bridge');
    window.finanzasos = await crearPuenteWeb();
    if (import.meta.env.PROD) void registrarServiceWorker();
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <DatosProvider>
          <DiagnosticoProvider>
            <App />
          </DiagnosticoProvider>
        </DatosProvider>
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

arrancar().catch((e) => fallaArranque(e instanceof Error ? e.message : String(e)));
