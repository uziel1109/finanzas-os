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
import { Dinero } from './pages/Dinero';
import { Camino } from './pages/Camino';
import { Mas } from './pages/Mas';
import { SimuladorInversion } from './pages/SimuladorInversion';
import { AsistenteIa } from './pages/AsistenteIa';
import { ToastProvider } from './components/Toasts';
import { Bloqueo } from './components/Bloqueo';
import { BarraInferior, Cabecera, ICONOS, Volver, type ItemNav } from './components/Navegacion';
import { Guia, resaltar, type PestanaGuia } from './ayuda/Guia';
import { ULTIMA_NOVEDAD } from './ayuda/contenido';
import { useAvisosParametros, useDatos } from './datos';
import { EVENTO_ACTUALIZACION, hayActualizacion } from './lib/actualizacion';
import { RefreshCw } from 'lucide-react';

export type Pagina =
  | 'inicio' | 'movimientos' | 'deudas' | 'mas'
  | 'dinero' | 'quincena' | 'presupuesto' | 'fijos' | 'fugas' | 'revision'
  | 'camino' | 'fondo' | 'metas' | 'inversiones' | 'libertad' | 'patrimonio'
  | 'simulador' | 'simInversion' | 'asistente'
  | 'diagnostico' | 'datos' | 'parametros';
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

  const n = (id: Pagina, nombre: string, aviso?: string | false): ItemNav => ({ id, nombre, icono: ICONOS[id], aviso: aviso || undefined });
  const items: ItemNav[] = [
    n('inicio', 'Inicio'), n('movimientos', 'Movimientos'), n('deudas', 'Deudas'), n('mas', 'Más'),
    n('dinero', 'Cuánto puedo gastar'), n('quincena', 'Plan de la quincena'), n('presupuesto', 'Presupuesto'), n('fijos', 'Gastos fijos'), n('fugas', 'Dinero recuperable'), n('revision', 'Revisión y cierre'),
    n('camino', 'Tu camino'), n('fondo', 'Fondo de emergencia'), n('metas', 'Metas'), n('inversiones', 'Inversiones'), n('libertad', 'Libertad financiera'), n('patrimonio', 'Patrimonio'),
    n('simulador', 'Simulador de deudas'), n('simInversion', 'Simulador de inversión'), n('asistente', 'Asistente con IA'),
    n('diagnostico', 'Diagnóstico', !perfil.diagnosticoCompleto && 'Por hacer'), n('datos', 'Tus datos y respaldo', !perfil.ultimoRespaldo && 'Sin respaldo'), n('parametros', 'Parámetros', avisos.length > 0 && `${avisos.length} por revisar`),
  ];

  if (bloqueada && perfil.pinHash) return <ToastProvider><Bloqueo desbloquear={() => { tocar(); setBloqueada(false); }} /></ToastProvider>;

  return (
    <ToastProvider>
      <div className="app">
        <Cabecera items={items} pagina={pagina} ir={ir} abrirGuia={() => setGuia('guia')} />
        <main className="main" ref={main}>
          {nueva && (
            <div className="aviso-version" role="status" data-testid="aviso-version">
              <RefreshCw size={17} aria-hidden="true" />
              <span>Hay una versión nueva de FINANZAS OS.</span>
              <button className="btn primary sm" onClick={() => window.location.reload()} data-testid="actualizar-app">Actualizar</button>
            </div>
          )}
          <Volver items={items} pagina={pagina} ir={ir} />
          {pagina === 'inicio' && <Inicio ir={ir} />}
          {pagina === 'mas' && <Mas items={items} ir={ir} abrirGuia={() => setGuia('guia')} />}
          {pagina === 'dinero' && <Dinero ir={ir} />}
          {pagina === 'camino' && <Camino ir={ir} />}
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
