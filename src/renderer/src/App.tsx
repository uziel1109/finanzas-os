import { useEffect, useRef, useState } from 'react';
import { Inicio } from './pages/Inicio';
import { Simulador } from './pages/Simulador';
import { ParametrosPage } from './pages/Parametros';
import { Datos } from './pages/Datos';
import { ToastProvider } from './components/Toasts';
import { BarraInferior, BarraLateral, BarraSuperior, ICONOS, type ItemNav } from './components/Navegacion';
import { useAvisosParametros, useDatos, useEtapa } from './datos';
import { api } from './api';

export type Pagina = 'inicio' | 'simulador' | 'parametros' | 'datos';
export type Tema = 'sistema' | 'claro' | 'oscuro';

// Preferencia de interfaz (no es un dato financiero): se guarda en el navegador.
function leerTema(): Tema {
  const t = localStorage.getItem('finanzasos-tema');
  return t === 'claro' || t === 'oscuro' ? t : 'sistema';
}

export function App() {
  const [pagina, setPagina] = useState<Pagina>('inicio');
  const [tema, setTema] = useState<Tema>(leerTema);
  const { perfil } = useDatos();
  const etapa = useEtapa().etapa;
  const avisos = useAvisosParametros();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (tema === 'sistema') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', tema === 'claro' ? 'light' : 'dark');
    localStorage.setItem('finanzasos-tema', tema);
  }, [tema]);

  const ir = (p: Pagina) => {
    setPagina(p);
    main.current?.scrollTo({ top: 0 });
  };

  const items: ItemNav[] = [
    { id: 'inicio', nombre: 'Inicio', corto: 'Inicio', icono: ICONOS.inicio, grupo: 'Tu camino' },
    { id: 'simulador', nombre: 'Simulador de deudas', corto: 'Simulador', icono: ICONOS.simulador, grupo: 'Herramientas' },
    { id: 'parametros', nombre: 'Parámetros', corto: 'Parámetros', icono: ICONOS.parametros, grupo: 'Configuración', contador: avisos.length },
    { id: 'datos', nombre: 'Tus datos', corto: 'Tus datos', icono: ICONOS.datos, grupo: 'Configuración', alerta: !perfil.ultimoRespaldo },
  ];

  return (
    <ToastProvider>
      <div className="app">
        <BarraLateral items={items} pagina={pagina} ir={ir} etapa={etapa} tema={tema} setTema={setTema} escritorio={api.plataforma() === 'desktop'} />
        <BarraSuperior etapa={etapa} ir={ir} />
        <main className="main" ref={main}>
          {pagina === 'inicio' && <Inicio ir={ir} />}
          {pagina === 'simulador' && <Simulador />}
          {pagina === 'parametros' && <ParametrosPage />}
          {pagina === 'datos' && <Datos tema={tema} setTema={setTema} />}
        </main>
        <BarraInferior items={items} pagina={pagina} ir={ir} />
      </div>
    </ToastProvider>
  );
}
