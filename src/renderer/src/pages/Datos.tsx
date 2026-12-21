import { useEffect, useState } from 'react';
import { Encabezado } from '../components/Comun';
import { ArrowRight, BookOpen, Database, Download, FileJson, FileUp, KeyRound, Palette, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import { formatoFechaHora, hoy } from '@shared/fechas';
import { cifrarRespaldo, descifrarRespaldo, EXTENSION_RESPALDO, nombreArchivo, validarContrasena } from '@shared/respaldo';
import type { Volcado } from '@shared/db/localdb';
import { api, mensajeError } from '../api';
import { abrirArchivo, guardarArchivo } from '../lib/archivos';
import { borrarClaveIaSiExiste, Historial, SeccionPin } from '../components/PinYHistorial';
import { SeccionVersion } from '../components/Version';
import { diasDesde } from '../lib/tiempo';
import { useAvisosParametros, useDatos } from '../datos';
import type { Ir } from '../App';
import { Escudo } from '../components/Ilustraciones';
import { useAvisar } from '../components/Toasts';

type Tarea = (fn: () => Promise<string | null>) => Promise<boolean>;

function useTarea(): [boolean, Tarea] {
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState(false);
  const tarea: Tarea = async (fn) => {
    setOcupado(true);
    try {
      const t = await fn();
      if (t) avisar('ok', t);
      return true;
    } catch (e) {
      avisar('error', mensajeError(e));
      return false;
    } finally {
      setOcupado(false);
    }
  };
  return [ocupado, tarea];
}

export function Datos({ abrirGuia, ir }: { abrirGuia: (t: 'guia' | 'novedades') => void; ir: Ir }) {
  const { perfil } = useDatos();
  const avisos = useAvisosParametros();
  const escritorio = api.plataforma() === 'desktop';
  const [carpeta, setCarpeta] = useState<string | null>(null);
  const [ocupado, tarea] = useTarea();
  const dias = diasDesde(perfil.ultimoRespaldo);

  useEffect(() => {
    if (escritorio) window.finanzasos!.invoke('app:info').then((i) => setCarpeta((i as { carpetaDatos: string }).carpetaDatos));
  }, [escritorio]);

  return (
    <div className="page">
      <Encabezado icono={Database} grupo="Configuración" titulo="Tus datos" sub={`Tu información es tuya: vive solo en este ${escritorio ? 'equipo' : 'dispositivo'} y nunca se envía a internet.`} />

      <section className="card shield-hero" aria-labelledby="t-donde">
        <Escudo />
        <div>
          <h2 id="t-donde" style={{ fontSize: 22 }}>Privados y bajo tu control</h2>
          <p className="muted" style={{ marginTop: 6, maxWidth: '62ch' }}>
            {escritorio ? (
              <>Se guardan en <span className="num" data-testid="carpeta-datos">{carpeta ?? '…'}</span>. Al abrir la app se guarda además una copia de la versión anterior.</>
            ) : (
              <>Se guardan en el almacenamiento de este navegador. En iPhone o iPad, agrega la app a la pantalla de inicio (Compartir → Agregar a pantalla de inicio) para que Safari no la borre si pasa tiempo sin usarla.</>
            )}
          </p>
          <div className="row" style={{ marginTop: 14 }} data-testid="ultimo-respaldo">
            {dias === null ? (
              <span className="chip warn"><TriangleAlert aria-hidden="true" />Último respaldo: nunca</span>
            ) : (
              <span className={`chip ${dias > 30 ? 'warn' : 'ok'}`}>
                <ShieldCheck aria-hidden="true" />
                Último respaldo: {dias === 0 ? 'hoy' : `hace ${dias} ${dias === 1 ? 'día' : 'días'}`} ({formatoFechaHora(perfil.ultimoRespaldo!)})
              </span>
            )}
            <span className="chip"><KeyRound aria-hidden="true" />AES-256 con tu contraseña</span>
          </div>
        </div>
      </section>

      <div className="grid2">
        <CrearRespaldo ocupado={ocupado} tarea={tarea} />
        <RestaurarRespaldo ocupado={ocupado} tarea={tarea} />
      </div>

      <div className="grid2">
        <section className="card" aria-labelledby="t-exportar">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge"><FileJson size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-exportar">Exportar sin cifrar</h2>
                <p className="desc">Un archivo JSON legible por otros programas. No está protegido: no lo compartas.</p>
              </div>
            </div>
          </div>
          <button
            className="btn"
            disabled={ocupado}
            data-testid="exportar-json"
            onClick={() =>
              tarea(async () => {
                const v = await api.volcar();
                const n = await guardarArchivo(new TextEncoder().encode(JSON.stringify(v, null, 2)), nombreArchivo('datos', hoy(), 'json'), 'json', 'application/json');
                return n ? `Exportado: ${n}` : null;
              })
            }
          >
            <FileJson size={16} aria-hidden="true" />
            Exportar JSON
          </button>
        </section>

      </div>

      <section className="card" aria-labelledby="t-guia-datos">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><BookOpen size={18} aria-hidden="true" /></span>
            <div><h2 id="t-guia-datos">Guía</h2><p className="desc">Qué es cada cosa y lo nuevo de cada versión.</p></div>
          </div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => abrirGuia('guia')} data-testid="datos-guia"><BookOpen size={16} aria-hidden="true" />Qué es cada cosa</button>
          <button className="btn" onClick={() => abrirGuia('novedades')} data-testid="datos-novedades"><Sparkles size={16} aria-hidden="true" />Novedades</button>
        </div>
      </section>

      <section className="card" aria-labelledby="t-mercado">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge t-profundo"><SlidersHorizontal size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="t-mercado">Datos de mercado</h2>
              <p className="desc" data-testid="avisos-parametros">
                {avisos.length === 0 ? 'Inflación, Cetes, IVA e ISR: todos al día.' : `${avisos.length} ${avisos.length === 1 ? 'valor por revisar' : 'valores por revisar'} (inflación, Cetes, IVA, ISR).`}
              </p>
            </div>
          </div>
        </div>
        <button className="btn" onClick={() => ir('parametros')} data-testid="ir-parametros">
          Revisar <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>

      <SeccionVersion />
      <SeccionPin />
      <Historial />
      <BorrarTodo ocupado={ocupado} tarea={tarea} />
    </div>
  );
}

type PropsTarea = { ocupado: boolean; tarea: Tarea };

/** Fuerza aproximada de la contraseña: 0 a 4. */
function fuerza(c: string): number {
  if (!c) return 0;
  let p = 0;
  if (c.length >= 8) p++;
  if (c.length >= 12) p++;
  if (/[a-z]/.test(c) && /[A-Z0-9]/.test(c)) p++;
  if (/[^A-Za-z0-9]/.test(c) || c.length >= 16) p++;
  return Math.max(1, Math.min(4, p));
}
const NOMBRE_FUERZA = ['', 'Débil', 'Regular', 'Buena', 'Fuerte'];

function CrearRespaldo({ ocupado, tarea }: PropsTarea) {
  const [c1, setC1] = useState('');
  const [c2, setC2] = useState('');
  const err = c1 ? validarContrasena(c1) : null;
  const distintas = c2 !== '' && c1 !== c2;
  const listo = c1 !== '' && !err && c1 === c2;
  const f = fuerza(c1);
  return (
    <section className="card" aria-labelledby="t-respaldo">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><ShieldCheck size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-respaldo">Crear respaldo cifrado</h2>
            <p className="desc">Sin la contraseña nadie puede abrirlo, ni siquiera la app. Guárdala bien.</p>
          </div>
        </div>
      </div>
      <form
        className="form-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!listo) return;
          tarea(async () => {
            const v = await api.volcar();
            const bytes = await cifrarRespaldo(v, c1);
            const n = await guardarArchivo(bytes, nombreArchivo('respaldo', hoy(), EXTENSION_RESPALDO), EXTENSION_RESPALDO, 'application/octet-stream');
            if (!n) return null;
            await api.guardar('perfil', { id: 'perfil', ultimoRespaldo: v.creado });
            setC1('');
            setC2('');
            return `Respaldo guardado: ${n}`;
          });
        }}
      >
        <label className="field">
          <span className="label">Contraseña</span>
          <input type="password" autoComplete="new-password" value={c1} onChange={(e) => setC1(e.target.value)} aria-invalid={!!err} data-testid="respaldo-c1" />
          {c1 && (
            <>
              <div className={`strength s${f}`} aria-hidden="true"><i /><i /><i /><i /></div>
              <span className={err ? 'err' : 'hint'}>{err ?? `Fuerza: ${NOMBRE_FUERZA[f]}`}</span>
            </>
          )}
        </label>
        <label className="field">
          <span className="label">Repite la contraseña</span>
          <input type="password" autoComplete="new-password" value={c2} onChange={(e) => setC2(e.target.value)} aria-invalid={distintas} data-testid="respaldo-c2" />
          {distintas && <span className="err">No coinciden.</span>}
        </label>
        <button className="btn primary" type="submit" disabled={!listo || ocupado} data-testid="crear-respaldo">
          <Download size={17} aria-hidden="true" />
          {ocupado ? 'Cifrando…' : 'Crear respaldo'}
        </button>
      </form>
    </section>
  );
}

function RestaurarRespaldo({ ocupado, tarea }: PropsTarea) {
  const [archivo, setArchivo] = useState<{ nombre: string; bytes: Uint8Array } | null>(null);
  const [c, setC] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [leido, setLeido] = useState<Volcado | null>(null);
  const registros = leido ? Object.values(leido.tablas).reduce((a, f) => a + (f?.length ?? 0), 0) : 0;
  const cancelar = () => {
    setArchivo(null);
    setLeido(null);
    setC('');
    setError(null);
  };
  return (
    <section className="card" aria-labelledby="t-restaurar">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><FileUp size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-restaurar">Restaurar un respaldo</h2>
            <p className="desc">Reemplaza <b>todos</b> los datos actuales por los del respaldo.</p>
          </div>
        </div>
      </div>
      {!archivo ? (
        <button
          className="dropzone"
          disabled={ocupado}
          data-testid="elegir-respaldo"
          onClick={() =>
            tarea(async () => {
              setArchivo(await abrirArchivo([EXTENSION_RESPALDO]));
              return null;
            })
          }
        >
          <FileUp size={26} aria-hidden="true" />
          Elegir archivo .{EXTENSION_RESPALDO}
          <span className="small faint" style={{ fontWeight: 500 }}>Funciona con respaldos del iPhone, el iPad y la computadora</span>
        </button>
      ) : !leido ? (
        <form
          className="form-col"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              setLeido(await descifrarRespaldo(archivo.bytes, c));
            } catch (er) {
              setError(mensajeError(er));
            }
          }}
        >
          <div className="card-inset small">Archivo: <b>{archivo.nombre}</b></div>
          <label className="field">
            <span className="label">Contraseña del respaldo</span>
            <input type="password" autoComplete="current-password" value={c} onChange={(e) => setC(e.target.value)} aria-invalid={!!error} data-testid="restaurar-c" autoFocus />
            {error && <span className="err" role="alert" data-testid="error-restaurar">{error}</span>}
          </label>
          <div className="row">
            <button className="btn primary" type="submit" disabled={!c} data-testid="abrir-respaldo">Abrir respaldo</button>
            <button className="btn ghost" type="button" onClick={cancelar}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="form-col">
          <div className="notice warn">
            <TriangleAlert size={18} color="var(--warn-ink)" aria-hidden="true" />
            <p className="small">Respaldo del <b>{formatoFechaHora(leido.creado)}</b> con {registros} registros. Tus datos actuales se van a reemplazar.</p>
          </div>
          <div className="row">
            <button
              className="btn primary"
              disabled={ocupado}
              data-testid="confirmar-restaurar"
              onClick={() =>
                tarea(async () => {
                  await api.restaurar(leido);
                  cancelar();
                  return 'Respaldo restaurado. Tus datos son los del respaldo.';
                })
              }
            >
              Reemplazar mis datos
            </button>
            <button className="btn ghost" onClick={cancelar}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

function BorrarTodo({ ocupado, tarea }: PropsTarea) {
  const [texto, setTexto] = useState('');
  return (
    <section className="card danger-zone" aria-labelledby="t-borrar">
      <div className="card-head" style={{ marginBottom: 12 }}>
        <div className="card-title">
          <span className="icon-badge crit"><Trash2 size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-borrar">Borrar todos mis datos</h2>
            <p className="desc">Deja la app como nueva (también borra la clave del asistente con IA). No se puede deshacer: haz antes un respaldo. Escribe <b>BORRAR</b> para confirmar.</p>
          </div>
        </div>
      </div>
      <div className="row">
        <input type="text" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Escribe BORRAR para confirmar" placeholder="BORRAR" style={{ maxWidth: 200 }} data-testid="borrar-texto" />
        <button
          className="btn danger"
          disabled={texto !== 'BORRAR' || ocupado}
          data-testid="borrar-todo"
          onClick={() =>
            tarea(async () => {
              await api.borrarTodo();
              await borrarClaveIaSiExiste();
              setTexto('');
              return 'Se borraron todos tus datos.';
            })
          }
        >
          <Trash2 size={16} aria-hidden="true" />
          Borrar todo
        </button>
      </div>
    </section>
  );
}
