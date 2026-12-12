import { useState } from 'react';
import { Check, Info, Pencil, RotateCcw } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { hoy } from '@shared/fechas';
import { DEFINICIONES, IDS_PARAMETROS, revisarParametros, validarParametro, type DefinicionParametro, type GrupoParametro, type ParametroId } from '@shared/parametros';
import { Estado } from '../components/Estado';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';

const GRUPOS: { id: GrupoParametro; nombre: string }[] = [
  { id: 'mercado', nombre: 'Mercado' },
  { id: 'fiscal', nombre: 'Fiscales' },
  { id: 'indicadores', nombre: 'Semáforo de indicadores' },
  { id: 'deudas', nombre: 'Deudas' },
  { id: 'nivelSano', nombre: 'Nivel sano de deuda' },
  { id: 'fondo', nombre: 'Colchón y fondo de emergencia' },
  { id: 'avisos', nombre: 'Avisos' },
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

/** Valor como se escribe en el campo (porcentaje, pesos o número). */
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

const UNIDAD: Record<DefinicionParametro['tipo'], string> = { fraccion: '%', centavos: 'pesos', meses: 'meses', dias: 'días', numero: '' };

export function ParametrosPage() {
  const { params } = useDatos();
  const { filas: guardados } = useTabla('parametros');
  const [editando, setEditando] = useState<ParametroId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avisos = new Map(revisarParametros(params, hoy()).map((a) => [a.id, a]));
  const editados = new Set((guardados ?? []).map((g) => g.id));

  const estado = (id: ParametroId) => {
    const a = avisos.get(id);
    if (a?.motivo === 'porConfirmar') return <Estado nivel="serious" texto="Por confirmar" />;
    if (a?.motivo === 'sinFecha') return <Estado nivel="warn" texto="Sin fecha" />;
    if (a?.motivo === 'vencido') return <Estado nivel="warn" texto={`Hace ${a.dias} días`} />;
    if (params[id].caduca) return <Estado nivel="ok" texto="Al día" />;
    return <Estado nivel="none" texto={editados.has(id) ? 'Regla editada' : 'Regla'} />;
  };

  const confirmar = async (id: ParametroId) => {
    setError(null);
    try {
      await api.guardar('parametros', { id, valor: params[id].valor, fuente: params[id].fuente, fechaDato: hoy(), confirmado: true });
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <div className="page">
      <header>
        <p className="kick">Nada fijo en el código</p>
        <h1>Parámetros</h1>
        <p className="lead">Umbrales, tasas e impuestos que usa el motor. Cada uno tiene fuente y fecha. Los datos de mercado y fiscales avisan cuando llevan más de {params.parametros_caducan_dias.valor} días sin actualizarse.</p>
      </header>
      <div className="notice">
        <Info size={18} aria-hidden="true" />
        <p className="small">
          Los valores de mercado y fiscales empiezan como <b>propuestas por confirmar</b>. Revisa cada uno en su fuente y confírmalo, o escribe el valor actual con la fecha del dato.
        </p>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {GRUPOS.map((g) => {
        const ids = IDS_PARAMETROS.filter((id) => params[id].grupo === g.id);
        return (
          <section key={g.id} className="card" aria-labelledby={`g-${g.id}`}>
            <h2 id={`g-${g.id}`}>{g.nombre}</h2>
            <div className="table-wrap">
              <table data-testid={`param-${g.id}`}>
                <thead>
                  <tr><th>Parámetro</th><th className="r">Valor</th><th>Fuente</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr>
                </thead>
                <tbody>
                  {ids.map((id) => (
                    <FilaParametro
                      key={id}
                      id={id}
                      d={params[id]}
                      estado={estado(id)}
                      editado={editados.has(id)}
                      porRevisar={avisos.has(id)}
                      abierta={editando === id}
                      abrir={() => setEditando(editando === id ? null : id)}
                      cerrar={() => setEditando(null)}
                      confirmar={() => confirmar(id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function FilaParametro(p: {
  id: ParametroId;
  d: DefinicionParametro;
  estado: JSX.Element;
  editado: boolean;
  porRevisar: boolean;
  abierta: boolean;
  abrir: () => void;
  cerrar: () => void;
  confirmar: () => void;
}) {
  const { id, d } = p;
  return (
    <>
      <tr data-testid={`fila-${id}`}>
        <td>
          {d.nombre}
          {d.nota && <div className="small muted">{d.nota}</div>}
        </td>
        <td className="r num" style={{ whiteSpace: 'nowrap' }} data-testid={`valor-${id}`}>{formatoValor(d)}</td>
        <td className="small muted">
          {d.fuente}
          {d.caduca && d.actualizado && <div>Dato del {d.actualizado}</div>}
        </td>
        <td>{p.estado}</td>
        <td>
          <div className="row-actions">
            {p.porRevisar && (
              <button className="btn sm" onClick={p.confirmar} data-testid={`confirmar-${id}`} title="El valor es correcto: lo verifiqué hoy en su fuente">
                <Check size={14} aria-hidden="true" />
                Confirmar
              </button>
            )}
            <button className="btn sm ghost" onClick={p.abrir} aria-expanded={p.abierta} data-testid={`editar-${id}`}>
              <Pencil size={14} aria-hidden="true" />
              Editar
            </button>
            {p.editado && (
              <button className="btn sm ghost" onClick={() => api.borrar('parametros', id)} data-testid={`restablecer-${id}`} title="Volver al valor inicial">
                <RotateCcw size={14} aria-hidden="true" />
                <span className="sr-only">Restablecer</span>
              </button>
            )}
          </div>
        </td>
      </tr>
      {p.abierta && (
        <tr>
          <td colSpan={5}>
            <EditorParametro id={id} d={d} cerrar={p.cerrar} />
          </td>
        </tr>
      )}
    </>
  );
}

function EditorParametro({ id, d, cerrar }: { id: ParametroId; d: DefinicionParametro; cerrar: () => void }) {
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
          cerrar();
        } catch (er) {
          setError(mensajeError(er));
        }
      }}
    >
      <label className="field">
        <span>Valor {UNIDAD[d.tipo] && `(${UNIDAD[d.tipo]})`}</span>
        <input type="text" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} aria-invalid={!!errValor} data-testid={`input-${id}`} autoFocus />
        {errValor && <span className="err">{errValor}</span>}
      </label>
      {d.caduca && (
        <>
          <label className="field">
            <span>Fuente</span>
            <input type="text" value={fuente} onChange={(e) => setFuente(e.target.value)} />
          </label>
          <label className="field">
            <span>Fecha del dato</span>
            <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} required data-testid={`fecha-${id}`} />
          </label>
        </>
      )}
      <div className="row">
        <button className="btn primary sm" type="submit" disabled={!!errValor} data-testid={`guardar-${id}`}>Guardar</button>
        <button className="btn ghost sm" type="button" onClick={cerrar}>Cancelar</button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
    </form>
  );
}
