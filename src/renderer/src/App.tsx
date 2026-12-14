import { useCallback, useEffect, useRef, useState } from 'react';
import { Inicio } from './pages/Inicio';
import { Simulador } from './pages/Simulador';
import { ParametrosPage } from './pages/Parametros';
import { Datos } from './pages/Datos';
import { Diagnostico } from './pages/Diagnostico';
import { Deudas } from './pages/Deudas';
import { Movimientos } from './pages/Movimientos';
import { Presupuesto } from './pages/Presupuesto';
import { Quincena } from './pages/Quincena';
import { Fijos } from './pages/Fijos';
import { Fugas } from './pages/Fugas';
import { Revision } from './pages/Revision';
import { Fondo } from './pages/Fondo';
import { Patrimonio } from './pages/Patrimonio';
import { Inversiones } from './pages/Inversiones';
import { Metas } from './pages/Metas';
import { Libertad } from './pages/Libertad';
import { SimuladorInversion } from './pages/SimuladorInversion';
import { AsistenteIa } from './pages/AsistenteIa';
import { ToastProvider } from './components/Toasts';
import { Bloqueo } from './components/Bloqueo';
import { BarraInferior, BarraLateral, BarraSuperior, ICONOS, type ItemNav } from './components/Navegacion';
import { Guia, resaltar, type PestanaGuia } from './ayuda/Guia';
import { ULTIMA_NOVEDAD } from './ayuda/contenido';
import { useAvisosParametros, useDatos } from './datos';
import { useEtapa } from './diagnostico/contexto';
import { api } from './api';
import { EVENTO_ACTUALIZACION, hayActualizacion } from './lib/actualizacion';
import { RefreshCw } from 'lucide-react';

export type Pagina =
  | 'inicio' | 'diagnostico' | 'deudas' | 'fondo' | 'inversiones' | 'libertad' | 'metas'
  | 'movimientos' | 'presupuesto' | 'quincena' | 'fijos' | 'fugas' | 'revision'
  | 'patrimonio' | 'simulador' | 'simInversion' | 'asistente'
  | 'parametros' | 'datos';
export type Ir = (p: Pagina, paso?: number | null) => void;

export function App() {
  const [pagina, setPagina] = useState<Pagina>('inicio');
  // Paso del asistente al que se entra desde otra pantalla (p. ej. "actualizar saldos"); null = normal.
  const [paso, setPaso] = useState<number | null>(null);
  const [visita, setVisita] = useState(0);
  const { perfil } = useDatos();
  // Guía: se abre sola cuando hay novedades que no has visto (o la primera vez) y con ? cuando quieras.
  const vistoAntes = useRef<string | null>(localStorage.getItem('finanzasos-novedades'));
  const [guia, setGuia] = useState<PestanaGuia | null>(() => (vistoAntes.current === null ? (perfil.diagnosticoCompleto ? 'novedades' : 'guia') : vistoAntes.current < ULTIMA_NOVEDAD ? 'novedades' : null));
  const cerrarGuia = useCallback(() => {
    setGuia(null);
    localStorage.setItem('finanzasos-novedades', ULTIMA_NOVEDAD);
  }, []);
  const etapa = useEtapa().etapa;
  const avisos = useAvisosParametros();
  const main = useRef<HTMLElement>(null);
  const [bloqueada, setBloqueada] = useState(() => !!perfil.pinHash);
  // Versión nueva de la app web lista: se ofrece recargar (sin recargar sola, para no perder lo que escribes).
  const [nueva, setNueva] = useState(hayActualizacion);
  useEffect(() => {
    const f = () => setNueva(true);
    window.addEventListener(EVENTO_ACTUALIZACION, f);
    return () => window.removeEventListener(EVENTO_ACTUALIZACION, f);
  }, []);

  // Estilo único "Oscuro premium": la preferencia de tema de versiones anteriores ya no aplica.
  useEffect(() => {
    document.documentElement.removeAttribute('data-theme');
    localStorage.removeItem('finanzasos-tema');
  }, []);

  // PIN: se vuelve a pedir tras unos minutos sin usar la app.
  const ultimoUso = useRef(Date.now());
  const tocar = useCallback(() => void (ultimoUso.current = Date.now()), []);
  useEffect(() => {
    if (!perfil.pinHash) {
      setBloqueada(false);
      return;
    }
    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    eventos.forEach((e) => window.addEventListener(e, tocar, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - ultimoUso.current > perfil.pinMinutos * 60_000) setBloqueada(true);
    }, 15_000);
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, tocar));
      clearInterval(t);
    };
  }, [perfil.pinHash, perfil.pinMinutos, tocar]);

  const ir: Ir = (p, pasoAsistente = null) => {
    setPagina(p);
    setPaso(pasoAsistente);
    setVisita((x) => x + 1);
    main.current?.scrollTo({ top: 0 });
  };

  const items: ItemNav[] = [
    { id: 'inicio', nombre: 'Inicio', corto: 'Inicio', icono: ICONOS.inicio, grupo: 'Tu camino' },
    { id: 'diagnostico', nombre: 'Diagnóstico', corto: 'Diagnóstico', icono: ICONOS.diagnostico, grupo: 'Tu camino', alerta: !perfil.diagnosticoCompleto },
    { id: 'deudas', nombre: 'Salida de deudas', corto: 'Deudas', icono: ICONOS.deudas, grupo: 'Tu camino' },
    { id: 'fondo', nombre: 'Fondo de emergencia', corto: 'Fondo', icono: ICONOS.fondo, grupo: 'Tu camino' },
    { id: 'inversiones', nombre: 'Inversiones', corto: 'Inversiones', icono: ICONOS.inversiones, grupo: 'Tu camino' },
    { id: 'libertad', nombre: 'Libertad financiera', corto: 'Libertad', icono: ICONOS.libertad, grupo: 'Tu camino' },
    { id: 'metas', nombre: 'Metas', corto: 'Metas', icono: ICONOS.metas, grupo: 'Tu camino' },
    { id: 'movimientos', nombre: 'Movimientos', corto: 'Movimientos', icono: ICONOS.movimientos, grupo: 'Día a día' },
    { id: 'presupuesto', nombre: 'Presupuesto', corto: 'Presupuesto', icono: ICONOS.presupuesto, grupo: 'Día a día' },
    { id: 'quincena', nombre: 'Plan de la quincena', corto: 'Quincena', icono: ICONOS.quincena, grupo: 'Día a día' },
    { id: 'fijos', nombre: 'Gastos fijos', corto: 'Fijos', icono: ICONOS.fijos, grupo: 'Día a día' },
    { id: 'fugas', nombre: 'Dinero recuperable', corto: 'Fugas', icono: ICONOS.fugas, grupo: 'Día a día' },
    { id: 'revision', nombre: 'Revisión y cierre', corto: 'Revisión', icono: ICONOS.revision, grupo: 'Día a día' },
    { id: 'patrimonio', nombre: 'Patrimonio', corto: 'Patrimonio', icono: ICONOS.patrimonio, grupo: 'Herramientas' },
    { id: 'simulador', nombre: 'Simulador de deudas', corto: 'Simulador', icono: ICONOS.simulador, grupo: 'Herramientas' },
    { id: 'simInversion', nombre: 'Simulador de inversión', corto: 'Simular inversión', icono: ICONOS.simInversion, grupo: 'Herramientas' },
    { id: 'asistente', nombre: 'Asistente con IA', corto: 'Asistente', icono: ICONOS.asistente, grupo: 'Herramientas' },
    { id: 'parametros', nombre: 'Parámetros', corto: 'Parámetros', icono: ICONOS.parametros, grupo: 'Configuración', contador: avisos.length },
    { id: 'datos', nombre: 'Tus datos', corto: 'Datos', icono: ICONOS.datos, grupo: 'Configuración', alerta: !perfil.ultimoRespaldo },
  ];

  if (bloqueada && perfil.pinHash) return <ToastProvider><Bloqueo desbloquear={() => { tocar(); setBloqueada(false); }} /></ToastProvider>;

  return (
    <ToastProvider>
      <div className="app">
        <BarraLateral items={items} pagina={pagina} ir={ir} etapa={etapa} escritorio={api.plataforma() === 'desktop'} abrirGuia={() => setGuia('guia')} />
        <BarraSuperior etapa={etapa} ir={ir} abrirGuia={() => setGuia('guia')} />
        <main className="main" ref={main}>
          {nueva && (
            <div className="aviso-version" role="status" data-testid="aviso-version">
              <RefreshCw size={17} aria-hidden="true" />
              <span>Hay una versión nueva de FINANZAS OS.</span>
              <button className="btn primary sm" onClick={() => window.location.reload()} data-testid="actualizar-app">Actualizar</button>
            </div>
          )}
          {pagina === 'inicio' && <Inicio ir={ir} />}
          {pagina === 'diagnostico' && <Diagnostico key={visita} pasoInicial={paso} />}
          {pagina === 'deudas' && <Deudas ir={ir} />}
          {pagina === 'fondo' && <Fondo ir={ir} />}
          {pagina === 'inversiones' && <Inversiones ir={ir} />}
          {pagina === 'libertad' && <Libertad ir={ir} />}
          {pagina === 'metas' && <Metas />}
          {pagina === 'movimientos' && <Movimientos ir={ir} />}
          {pagina === 'presupuesto' && <Presupuesto ir={ir} />}
          {pagina === 'quincena' && <Quincena ir={ir} />}
          {pagina === 'fijos' && <Fijos ir={ir} />}
          {pagina === 'fugas' && <Fugas ir={ir} />}
          {pagina === 'revision' && <Revision ir={ir} />}
          {pagina === 'patrimonio' && <Patrimonio ir={ir} />}
          {pagina === 'simulador' && <Simulador />}
          {pagina === 'simInversion' && <SimuladorInversion />}
          {pagina === 'asistente' && <AsistenteIa ir={ir} />}
          {pagina === 'parametros' && <ParametrosPage />}
          {pagina === 'datos' && <Datos abrirGuia={(t) => setGuia(t)} />}
        </main>
        <BarraInferior items={items} pagina={pagina} ir={ir} />
        {guia && (
          <Guia
            pestana={guia}
            items={items}
            vistoAntes={vistoAntes.current}
            cerrar={cerrarGuia}
            irA={(p) => { cerrarGuia(); ir(p); }}
            verNovedad={(n) => { cerrarGuia(); if (n.pagina) ir(n.pagina); resaltar(n); }}
          />
        )}
      </div>
    </ToastProvider>
  );
}
