import { useEffect, useState } from 'react';
import { Calculator, Database, Home, Monitor, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { Inicio } from './pages/Inicio';
import { Simulador } from './pages/Simulador';
import { ParametrosPage } from './pages/Parametros';
import { Datos } from './pages/Datos';

export type Pagina = 'inicio' | 'simulador' | 'parametros' | 'datos';
type Tema = 'sistema' | 'claro' | 'oscuro';

const PAGINAS: { id: Pagina; nombre: string; icono: typeof Home }[] = [
  { id: 'inicio', nombre: 'Inicio', icono: Home },
  { id: 'simulador', nombre: 'Simulador de deudas', icono: Calculator },
  { id: 'parametros', nombre: 'Parámetros', icono: SlidersHorizontal },
  { id: 'datos', nombre: 'Tus datos', icono: Database },
];

// Preferencia de interfaz (no es un dato financiero): se guarda en el navegador.
function leerTema(): Tema {
  const t = localStorage.getItem('finanzasos-tema');
  return t === 'claro' || t === 'oscuro' ? t : 'sistema';
}

export function App() {
  const [pagina, setPagina] = useState<Pagina>('inicio');
  const [tema, setTema] = useState<Tema>(leerTema);

  useEffect(() => {
    const root = document.documentElement;
    if (tema === 'sistema') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', tema === 'claro' ? 'light' : 'dark');
    localStorage.setItem('finanzasos-tema', tema);
  }, [tema]);

  return (
    <div className="shell">
      <nav className="side" aria-label="Secciones">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 14h3v-4H2zM6.5 14h3V7h-3zM11 14h3V3h-3z" fill="currentColor" /></svg>
          </div>
          <span>FINANZAS OS</span>
        </div>
        {PAGINAS.map((p) => (
          <button key={p.id} className="nav" data-testid={`nav-${p.id}`} aria-current={pagina === p.id ? 'page' : undefined} onClick={() => setPagina(p.id)}>
            <p.icono size={18} aria-hidden="true" />
            {p.nombre}
          </button>
        ))}
        <div className="side-foot">
          <div className="theme" role="group" aria-label="Tema">
            <button aria-pressed={tema === 'sistema'} title="Como el sistema" aria-label="Tema como el sistema" onClick={() => setTema('sistema')}><Monitor size={16} /></button>
            <button aria-pressed={tema === 'claro'} title="Claro" aria-label="Tema claro" onClick={() => setTema('claro')}><Sun size={16} /></button>
            <button aria-pressed={tema === 'oscuro'} title="Oscuro" aria-label="Tema oscuro" onClick={() => setTema('oscuro')}><Moon size={16} /></button>
          </div>
          <span className="version">Versión {__APP_VERSION__} · vista previa</span>
        </div>
      </nav>
      <main className="main">
        {pagina === 'inicio' && <Inicio ir={setPagina} />}
        {pagina === 'simulador' && <Simulador />}
        {pagina === 'parametros' && <ParametrosPage />}
        {pagina === 'datos' && <Datos />}
      </main>
    </div>
  );
}
