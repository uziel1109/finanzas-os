import { useState } from 'react';
import { Check, ChevronDown, Pencil, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { formatoFecha, hoy } from '@shared/fechas';
import { DEFINICIONES, IDS_PARAMETROS, validarParametro, type AvisoParametro, type DefinicionParametro, type GrupoParametro, type ParametroId } from '@shared/parametros';
import { Estado } from '../components/Estado';
import { CampoAdornado } from '../components/Campos';
import { useAvisar } from '../components/Toasts';
import { api, mensajeError } from '../api';
import { useAvisosParametros, useDatos, useTabla } from '../datos';

const REGLAS: { id: GrupoParametro; nombre: string; desc: string }[] = [
  { id: 'indicadores', nombre: 'Semáforo de indicadores', desc: 'Cuándo un indicador está sano, en alerta o crítico' },
  { id: 'deudas', nombre: 'Deudas', desc: 'Qué cuenta como tóxica o cara y señales de espiral' },
  { id: 'nivelSano', nombre: 'Nivel sano de deuda', desc: 'Condiciones para pasar de pagar deudas a invertir' },
  { id: 'fondo', nombre: 'Colchón y fondo de emergencia', desc: 'Meses de gastos esenciales' },
  { id: 'metas', nombre: 'Hitos de inversión', desc: 'Tus primeros $10,000, $50,000 y $100,000 invertidos' },
  { id: 'avisos', nombre: 'Avisos', desc: 'Recordatorios y caducidad de datos' },
];

function formatoValor(d: DefinicionParametro): string {
  switch (d.tipo) {
    case 'fraccion':
      return `${(d.valor * 100).toLocaleString('es-MX', { maximumFractionDigits: 4 })} %`;
    case 'centavos':
      return formatoMXN(d.valor);
    case 'meses':
      return `${d.valor.toLocaleString('es-MX')} ${d.valor === 1 ? 'mes' : 'meses'}`;
    case 'dias':
      return `${d.valor} días`;
    default:
      return String(d.valor);
  }
}

function aTexto(d: DefinicionParametro): string {
  if (d.tipo === 'fraccion') return String(Math.round(d.valor * 1e8) / 1e6);
  if (d.tipo === 'centavos') return (d.valor / 100).toFixed(2);
  return String(d.valor);
}

function deTexto(d: DefinicionParametro, t: string): number | null {
  if (d.tipo === 'centavos') return leerMonto(t);
  const s = t.trim().replace('%', '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return d.tipo === 'fraccion' ? Math.round(n * 1e6) / 1e8 : n;
}

const SUFIJO: Record<DefinicionParametro['tipo'], string | undefined> = { fraccion: '%', centavos: undefined, meses: 'meses', dias: 'días', numero: undefined };

function estadoDe(d: DefinicionParametro, a: AvisoParametro | undefined, editado: boolean) {
  if (a?.motivo === 'porConfirmar') return <Estado nivel="serious" texto="Por confirmar" />;
  if (a?.motivo === 'sinFecha') return <Estado nivel="warn" texto="Sin fecha" />;
  if (a?.motivo === 'vencido') return <Estado nivel="warn" texto={`Hace ${a.dias} días`} />;
  if (d.caduca) return <Estado nivel="ok" texto="Al día" />;
  return <Estado nivel="none" texto={editado ? 'Editada' : 'Regla'} />;
}

export function ParametrosPage() {
  const { params } = useDatos();
  const { filas: guardados } = useTabla('parametros');
  const avisar = useAvisar();
  const [editando, setEditando] = useState<ParametroId | null>(null);
  const avisos = new Map(useAvisosParametros().map((a) => [a.id, a]));
  const editados = new Set((guardados ?? []).map((g) => g.id));
  const mercado = IDS_PARAMETROS.filter((id) => params[id].caduca);
  const alDia = mercado.filter((id) => !avisos.has(id)).length;

  const confirmar = async (id: ParametroId) => {
    try {
      await api.guardar('parametros', { id, valor: params[id].valor, fuente: params[id].fuente, fechaDato: hoy(), confirmado: true });
      avisar('ok', `${params[id].nombre}: confirmado.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  const restablecer = async (id: ParametroId) => {
    await api.borrar('parametros', id);
    avisar('info', `${params[id].nombre}: volvió al valor inicial.`);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow micro"><SlidersHorizontal size={14} aria-hidden="true" />Configuración</span>
          <h1>Parámetros</h1>
          <p className="sub">Nada está fijo en el código: tasas, impuestos y umbrales tienen fuente y fecha, y puedes cambiarlos.</p>
        </div>
      </header>

      <section className="card" aria-labelledby="t-mercado" data-testid="param-mercado">
        <div className="card-head">
          <div>
            <h2 id="t-mercado">Datos de mercado y fiscales</h2>
            <p className="desc">Revísalos en su fuente y confírmalos, o escribe el valor actual con la fecha del dato. Avisan cuando pasan {params.parametros_caducan_dias.valor} días.</p>
          </div>
          <div style={{ minWidth: 200 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="small muted">Al día</span>
              <b className="display">{alDia} de {mercado.length}</b>
            </div>
            <div className="bar" aria-hidden="true"><i style={{ width: `${(alDia / mercado.length) * 100}%` }} /></div>
          </div>
        </div>
        <div className="pcards">
          {mercado.map((id) => {
            const d = params[id];
            const a = avisos.get(id);
            return (
              <article key={id} className={`pcard${a ? ' pending' : ''}`} data-testid={`fila-${id}`}>
                <div className="pcard-top">
                  <span className="micro faint">{d.grupo === 'mercado' ? 'Mercado' : 'Fiscal'}</span>
                  {estadoDe(d, a, editados.has(id))}
                </div>
                <h3>{d.nombre}</h3>
                <div className="pval" data-testid={`valor-${id}`}>{formatoValor(d)}</div>
                <div className="psrc">{d.fuente}{d.actualizado && ` · dato del ${formatoFecha(d.actualizado)}`}</div>
                {d.nota && a && <div className="pnote">{d.nota}</div>}
                {editando === id ? (
                  <EditorParametro id={id} d={d} cerrar={() => setEditando(null)} />
                ) : (
                  <div className="actions">
                    {a && (
                      <button className="btn primary sm" onClick={() => confirmar(id)} data-testid={`confirmar-${id}`} title="El valor es correcto: lo verifiqué hoy en su fuente">
                        <Check size={15} aria-hidden="true" />
                        Confirmar
                      </button>
                    )}
                    <button className="btn sm" onClick={() => setEditando(id)} data-testid={`editar-${id}`}>
                      <Pencil size={14} aria-hidden="true" />
                      Cambiar valor
                    </button>
                    {editados.has(id) && (
                      <button className="btn ghost sm icon" onClick={() => restablecer(id)} data-testid={`restablecer-${id}`} title="Volver al valor inicial" aria-label="Volver al valor inicial">
                        <RotateCcw size={15} />
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <div className="stack">
        <div>
          <h2>Reglas del sistema</h2>
          <p className="small muted" style={{ marginTop: 4 }}>Los valores del prompt. Son tus políticas: no caducan.</p>
        </div>
        {REGLAS.map((g) => {
          const ids = IDS_PARAMETROS.filter((id) => params[id].grupo === g.id);
          const cambiados = ids.filter((id) => editados.has(id)).length;
          return (
            <details key={g.id} className="group" data-testid={`param-${g.id}`}>
              <summary>
                <span>{g.nombre}<span className="small muted" style={{ display: 'block', fontFamily: 'var(--font-ui)', fontWeight: 500, marginTop: 2 }}>{g.desc}</span></span>
                {cambiados > 0 && <span className="chip brand">{cambiados} editada{cambiados === 1 ? '' : 's'}</span>}
                <span className="chip">{ids.length}</span>
                <ChevronDown className="chev" size={18} aria-hidden="true" />
              </summary>
              {ids.map((id) => {
                const d = params[id];
                return (
                  <div key={id} data-testid={`fila-${id}`}>
                    <div className="prow">
                      <span>
                        {d.nombre}
                        {d.nota && <span className="small faint" style={{ display: 'block' }}>{d.nota}</span>}
                      </span>
                      <span className="pv" data-testid={`valor-${id}`}>{formatoValor(d)}</span>
                      {estadoDe(d, avisos.get(id), editados.has(id))}
                      <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        <button className="btn ghost sm icon" onClick={() => setEditando(editando === id ? null : id)} aria-expanded={editando === id} data-testid={`editar-${id}`} aria-label={`Cambiar ${d.nombre}`}>
                          <Pencil size={15} />
                        </button>
                        {editados.has(id) && (
                          <button className="btn ghost sm icon" onClick={() => restablecer(id)} data-testid={`restablecer-${id}`} aria-label="Volver al valor inicial" title="Volver al valor inicial">
                            <RotateCcw size={15} />
                          </button>
                        )}
                      </span>
                    </div>
                    {editando === id && (
                      <div className="prow-edit">
                        <EditorParametro id={id} d={d} cerrar={() => setEditando(null)} />
                      </div>
                    )}
                  </div>
                );
              })}
            </details>
          );
        })}
      </div>
    </div>
  );
}

function EditorParametro({ id, d, cerrar }: { id: ParametroId; d: DefinicionParametro; cerrar: () => void }) {
  const avisar = useAvisar();
  const [texto, setTexto] = useState(aTexto(d));
  const [fuente, setFuente] = useState(d.fuente);
  const [fecha, setFecha] = useState(d.actualizado ?? hoy());
  const [error, setError] = useState<string | null>(null);
  const valor = deTexto(d, texto);
  const errValor = valor === null ? 'Escribe un número.' : validarParametro(id, valor);

  return (
    <form
      className="param-edit"
      data-testid={`editor-${id}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (errValor || valor === null) return;
        try {
          await api.guardar('parametros', { id, valor, fuente: d.caduca ? fuente : DEFINICIONES[id].fuente, fechaDato: d.caduca ? fecha : null, confirmado: true });
          avisar('ok', `${d.nombre}: guardado.`);
          cerrar();
        } catch (er) {
          setError(mensajeError(er));
        }
      }}
    >
      <label className="field">
        <span className="label">Nuevo valor</span>
        <CampoAdornado pre={d.tipo === 'centavos' ? '$' : undefined} suf={SUFIJO[d.tipo]} value={texto} onChange={(e) => setTexto(e.target.value)} aria-invalid={!!errValor} data-testid={`input-${id}`} autoFocus />
        {errValor && <span className="err">{errValor}</span>}
      </label>
      {d.caduca && (
        <>
          <label className="field">
            <span className="label">Fuente</span>
            <input type="text" value={fuente} onChange={(e) => setFuente(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">Fecha del dato</span>
            <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} required data-testid={`fecha-${id}`} />
          </label>
        </>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="row">
        <button className="btn ghost sm" type="button" onClick={cerrar}>Cancelar</button>
        <button className="btn primary sm" type="submit" disabled={!!errValor} data-testid={`guardar-${id}`}>Guardar</button>
      </div>
    </form>
  );
}
