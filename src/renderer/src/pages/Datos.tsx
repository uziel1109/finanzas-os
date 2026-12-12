import { useEffect, useState } from 'react';
import { Download, FileJson, HardDrive, ShieldCheck, Trash2, Upload, TriangleAlert } from 'lucide-react';
import { hoy } from '@shared/fechas';
import { cifrarRespaldo, descifrarRespaldo, EXTENSION_RESPALDO, nombreArchivo, validarContrasena } from '@shared/respaldo';
import type { Volcado } from '@shared/db/localdb';
import { api, mensajeError } from '../api';
import { abrirArchivo, guardarArchivo } from '../lib/archivos';
import { useDatos } from '../datos';

type Aviso = { tipo: 'ok' | 'error'; texto: string } | null;

export function Datos() {
  const { perfil } = useDatos();
  const escritorio = api.plataforma() === 'desktop';
  const [carpeta, setCarpeta] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (escritorio) window.finanzasos!.invoke('app:info').then((i) => setCarpeta((i as { carpetaDatos: string }).carpetaDatos));
  }, [escritorio]);

  const tarea = async (fn: () => Promise<string | null>) => {
    setOcupado(true);
    setAviso(null);
    try {
      const t = await fn();
      if (t) setAviso({ tipo: 'ok', texto: t });
    } catch (e) {
      setAviso({ tipo: 'error', texto: mensajeError(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="page">
      <header>
        <p className="kick">Configuración y datos</p>
        <h1>Tus datos</h1>
        <p className="lead">Todo se guarda solo en este {escritorio ? 'equipo' : 'dispositivo'}. Haz un respaldo cifrado de vez en cuando y guárdalo en otro lugar.</p>
      </header>

      {aviso && (
        <div className={`notice ${aviso.tipo === 'error' ? 'notice-error' : 'notice-ok'}`} role={aviso.tipo === 'error' ? 'alert' : 'status'} data-testid="aviso-datos">
          {aviso.tipo === 'error' ? <TriangleAlert size={18} color="var(--crit)" aria-hidden="true" /> : <ShieldCheck size={18} color="var(--ok)" aria-hidden="true" />}
          <p>{aviso.texto}</p>
        </div>
      )}

      <section className="card" aria-labelledby="t-donde">
        <h2 id="t-donde"><HardDrive size={18} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 8 }} />Dónde están</h2>
        {escritorio ? (
          <p className="muted small">Carpeta: <span className="num" data-testid="carpeta-datos">{carpeta ?? '…'}</span>. Al abrir la app se guarda una copia de la versión anterior (finanzas.anterior.db).</p>
        ) : (
          <p className="muted small">En el almacenamiento de este navegador. En iPad, agrega la app a la pantalla de inicio (Compartir → Agregar a pantalla de inicio) para que Safari no borre los datos si pasa tiempo sin usarla.</p>
        )}
        <p className="small" style={{ marginTop: 8 }} data-testid="ultimo-respaldo">
          Último respaldo: <b>{perfil.ultimoRespaldo ?? 'nunca'}</b>
        </p>
      </section>

      <div className="grid2">
        <CrearRespaldo ocupado={ocupado} tarea={tarea} />
        <RestaurarRespaldo ocupado={ocupado} tarea={tarea} />
      </div>

      <div className="grid2">
        <section className="card" aria-labelledby="t-exportar">
          <h2 id="t-exportar">Exportar sin cifrar</h2>
          <p className="muted small">Un archivo JSON con todos tus datos, legible por otros programas. No está protegido: no lo compartas.</p>
          <button
            className="btn"
            style={{ marginTop: 12 }}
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
        <BorrarTodo ocupado={ocupado} tarea={tarea} />
      </div>
    </div>
  );
}

type PropsTarea = { ocupado: boolean; tarea: (fn: () => Promise<string | null>) => Promise<void> };

function CrearRespaldo({ ocupado, tarea }: PropsTarea) {
  const [c1, setC1] = useState('');
  const [c2, setC2] = useState('');
  const err = c1 ? validarContrasena(c1) : null;
  const distintas = c2 !== '' && c1 !== c2;
  const listo = c1 !== '' && !err && c1 === c2;
  return (
    <section className="card" aria-labelledby="t-respaldo">
      <h2 id="t-respaldo">Crear respaldo cifrado</h2>
      <p className="muted small">Se cifra con tu contraseña (AES-256). Sin ella no se puede abrir: nadie puede recuperarla, ni siquiera la app.</p>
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
          <span>Contraseña</span>
          <input type="password" autoComplete="new-password" value={c1} onChange={(e) => setC1(e.target.value)} aria-invalid={!!err} data-testid="respaldo-c1" />
          {err && <span className="err">{err}</span>}
        </label>
        <label className="field">
          <span>Repite la contraseña</span>
          <input type="password" autoComplete="new-password" value={c2} onChange={(e) => setC2(e.target.value)} aria-invalid={distintas} data-testid="respaldo-c2" />
          {distintas && <span className="err">No coinciden.</span>}
        </label>
        <button className="btn primary" type="submit" disabled={!listo || ocupado} data-testid="crear-respaldo">
          <Download size={16} aria-hidden="true" />
          {ocupado ? 'Cifrando…' : 'Crear respaldo'}
        </button>
      </form>
    </section>
  );
}

function RestaurarRespaldo({ ocupado, tarea }: PropsTarea) {
  const [archivo, setArchivo] = useState<{ nombre: string; bytes: Uint8Array } | null>(null);
  const [c, setC] = useState('');
  const [leido, setLeido] = useState<Volcado | null>(null);
  const resumen = leido ? Object.entries(leido.tablas).reduce((a, [, f]) => a + (f?.length ?? 0), 0) : 0;
  return (
    <section className="card" aria-labelledby="t-restaurar">
      <h2 id="t-restaurar">Restaurar un respaldo</h2>
      <p className="muted small">Reemplaza <b>todos</b> los datos actuales por los del respaldo.</p>
      {!archivo ? (
        <button
          className="btn"
          style={{ marginTop: 12 }}
          disabled={ocupado}
          data-testid="elegir-respaldo"
          onClick={() =>
            tarea(async () => {
              setArchivo(await abrirArchivo([EXTENSION_RESPALDO]));
              return null;
            })
          }
        >
          <Upload size={16} aria-hidden="true" />
          Elegir archivo
        </button>
      ) : !leido ? (
        <form
          className="form-col"
          onSubmit={(e) => {
            e.preventDefault();
            tarea(async () => {
              setLeido(await descifrarRespaldo(archivo.bytes, c));
              return null;
            });
          }}
        >
          <p className="small">Archivo: <b>{archivo.nombre}</b></p>
          <label className="field">
            <span>Contraseña del respaldo</span>
            <input type="password" autoComplete="current-password" value={c} onChange={(e) => setC(e.target.value)} data-testid="restaurar-c" />
          </label>
          <div className="row">
            <button className="btn primary" type="submit" disabled={!c || ocupado} data-testid="abrir-respaldo">{ocupado ? 'Descifrando…' : 'Abrir respaldo'}</button>
            <button className="btn ghost" type="button" onClick={() => setArchivo(null)}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="form-col">
          <p className="small">Respaldo del <b>{leido.creado}</b> con {resumen} registros.</p>
          <div className="row">
            <button
              className="btn primary"
              disabled={ocupado}
              data-testid="confirmar-restaurar"
              onClick={() =>
                tarea(async () => {
                  await api.restaurar(leido);
                  setArchivo(null);
                  setLeido(null);
                  setC('');
                  return 'Respaldo restaurado. Tus datos son los del respaldo.';
                })
              }
            >
              Reemplazar mis datos
            </button>
            <button className="btn ghost" onClick={() => (setArchivo(null), setLeido(null), setC(''))}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

function BorrarTodo({ ocupado, tarea }: PropsTarea) {
  const [texto, setTexto] = useState('');
  return (
    <section className="card" aria-labelledby="t-borrar">
      <h2 id="t-borrar">Borrar todos mis datos</h2>
      <p className="muted small">Deja la app como nueva. No se puede deshacer: haz antes un respaldo. Escribe <b>BORRAR</b> para confirmar.</p>
      <div className="row" style={{ marginTop: 12 }}>
        <input type="text" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Escribe BORRAR para confirmar" style={{ maxWidth: 180 }} data-testid="borrar-texto" />
        <button
          className="btn danger"
          disabled={texto !== 'BORRAR' || ocupado}
          data-testid="borrar-todo"
          onClick={() =>
            tarea(async () => {
              await api.borrarTodo();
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
