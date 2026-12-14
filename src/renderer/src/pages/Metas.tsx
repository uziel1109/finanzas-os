// Metas: cuánto, para cuándo, cuánto llevas, cuánto aportar al mes y la probabilidad de llegar (Monte Carlo con semilla).
import { useMemo, useState } from 'react';
import { CirclePlus, Plus, Target, Trash2 } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto } from '@shared/dinero';
import { diasEntre, formatoFecha, hoy, nombreMes, sumarMeses, mesDe } from '@shared/fechas';
import { aportacionNecesaria, probabilidadMeta, simularMonteCarlo } from '@shared/montecarlo';
import { TIPOS_OBJETIVO, type Fila } from '@shared/db/esquema';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado } from '../components/Campos';
import { Avance, Encabezado, mayuscula, Vacio } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { aTextoPorcentaje, leerPorcentaje } from '../lib/formularios';

const NOMBRE_TIPO: Record<(typeof TIPOS_OBJETIVO)[number], string> = { deudas: 'Salir de deudas', fondo: 'Fondo de emergencia', inversion: 'Inversión', independencia: 'Independencia financiera', auto: 'Auto', vivienda: 'Vivienda', otro: 'Otra' };

export function Metas() {
  const metas = (useTabla('objetivos').filas ?? []).filter((m) => m.activo);
  const [nueva, setNueva] = useState(false);
  return (
    <div className="page">
      <Encabezado icono={Target} grupo="Tu camino" titulo="Metas" sub="Ponle número y fecha a lo que quieres. Te digo cuánto apartar al mes y qué tan probable es llegar.">
        <button className="btn primary" onClick={() => setNueva(true)} data-testid="nueva-meta"><Plus size={16} aria-hidden="true" />Nueva meta</button>
      </Encabezado>
      {nueva && <NuevaMeta cerrar={() => setNueva(false)} />}
      {metas.length === 0 && !nueva ? (
        <Vacio icono={Target} titulo="Aún no tienes metas" texto="Un enganche, un viaje, tu retiro… Una meta con fecha es mucho más fácil de cumplir."><button className="btn" onClick={() => setNueva(true)}><CirclePlus size={16} aria-hidden="true" />Crear mi primera meta</button></Vacio>
      ) : (
        <div className="stack">{metas.map((m) => <TarjetaMeta key={m.id} m={m} />)}</div>
      )}
    </div>
  );
}

function NuevaMeta({ cerrar }: { cerrar: () => void }) {
  const { v } = useDatos();
  const avisar = useAvisar();
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<(typeof TIPOS_OBJETIVO)[number]>('otro');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(`${sumarMeses(mesDe(hoy()), 12)}-01`);
  const [aportado, setAportado] = useState('');
  const [tasa, setTasa] = useState(aTextoPorcentaje(v.tasa_cetes_28 - v.isr_retencion_intereses));
  const guardar = async () => {
    const m = leerMonto(monto);
    const a = aportado.trim() ? leerMonto(aportado) : 0;
    const t = leerPorcentaje(tasa, { max: 100, permitirCero: true });
    if (!nombre.trim() || m === null || m <= 0 || a === null || t === null) return avisar('error', 'Revisa el nombre, el monto y la tasa.');
    try {
      await api.guardar('objetivos', { nombre: nombre.trim(), tipo, montoObjetivo: m, fechaObjetivo: fecha || null, aportado: a, tasaAnual: t, volatilidad: t > 0.09 ? 0.12 : 0.02 });
      avisar('ok', 'Meta creada.');
      cerrar();
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <section className="card" aria-labelledby="t-nueva">
      <h2 id="t-nueva" style={{ fontSize: 17 }}>Nueva meta</h2>
      <div className="form-grid">
        <label className="field"><span className="label">¿Qué quieres lograr?</span><input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Enganche, viaje, retiro…" data-testid="meta-nombre" autoFocus /></label>
        <label className="field"><span className="label">Tipo</span><select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>{TIPOS_OBJETIVO.map((t) => <option key={t} value={t}>{NOMBRE_TIPO[t]}</option>)}</select></label>
        <label className="field"><span className="label">¿Cuánto necesitas?</span><CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} data-testid="meta-monto" /></label>
        <label className="field"><span className="label">¿Para cuándo?</span><input type="date" value={fecha} min={hoy()} onChange={(e) => setFecha(e.target.value)} data-testid="meta-fecha" /></label>
        <label className="field"><span className="label">¿Cuánto llevas?</span><CampoAdornado pre="$" value={aportado} onChange={(e) => setAportado(e.target.value)} placeholder="0" /></label>
        <label className="field"><span className="label">Rendimiento anual esperado</span><CampoAdornado suf="%" value={tasa} onChange={(e) => setTasa(e.target.value)} /></label>
      </div>
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={guardar} data-testid="meta-guardar">Guardar meta</button><button className="btn ghost" onClick={cerrar}>Cancelar</button></div>
    </section>
  );
}

function TarjetaMeta({ m }: { m: Fila<'objetivos'> }) {
  const { v } = useDatos();
  const avisar = useAvisar();
  const [abono, setAbono] = useState('');
  const h = hoy();
  const meses = m.fechaObjetivo ? Math.max(1, Math.round(diasEntre(h, m.fechaObjetivo) / 30.44)) : null;
  const tasa = m.tasaAnual ?? v.tasa_cetes_28 - v.isr_retencion_intereses;
  const necesaria = meses ? aportacionNecesaria(m.montoObjetivo, m.aportado, meses, tasa) : null;
  const plan = m.aportacionMensual ?? necesaria ?? 0;
  const prob = useMemo(() => {
    if (!meses || m.aportado >= m.montoObjetivo) return m.aportado >= m.montoObjetivo ? 1 : null;
    const sim = simularMonteCarlo({ inicial: m.aportado, aportacion: plan, frecuencia: 'mensual', meses: Math.min(meses, 600), tasaAnual: tasa, volatilidad: m.volatilidad ?? 0.02, inflacion: v.inflacion_anual, trayectorias: 400, semilla: 42 });
    return probabilidadMeta(sim.finales, m.montoObjetivo);
  }, [meses, m.aportado, m.montoObjetivo, plan, tasa, m.volatilidad, v.inflacion_anual]);
  const avance = m.aportado / m.montoObjetivo;
  const act = async (f: () => Promise<unknown>, ok: string) => {
    try {
      await f();
      avisar('ok', ok);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <article className="card" data-testid={`meta-${m.nombre}`}>
      <div className="card-head">
        <div><h2 style={{ fontSize: 19 }}>{m.nombre}</h2><p className="desc desc-dato">{NOMBRE_TIPO[m.tipo]}{m.fechaObjetivo ? ` · para ${mayuscula(nombreMes(m.fechaObjetivo.slice(0, 7)))} (${formatoFecha(m.fechaObjetivo)})` : ''}</p></div>
        {prob !== null && <span className={`chip ${prob >= 0.8 ? 'ok' : prob >= 0.5 ? 'warn' : 'crit'}`} data-testid="meta-probabilidad">{prob >= 1 ? '¡Lograda!' : `${Math.round(prob * 100)} % probable`}</span>}
      </div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><span className="small">{formatoMXN(m.aportado)} de {formatoMXN(m.montoObjetivo)}</span><b className="small num">{Math.round(avance * 100)} %</b></div>
      <Avance valor={avance} estado={avance >= 1 ? 'ok' : 'brand'} etiqueta={`Avance de ${m.nombre}`} />
      <div className="stats" style={{ marginTop: 14 }}>
        <div className="stat"><div className="label">Aporta al mes</div><div className="value" data-testid="meta-necesaria">{necesaria !== null ? formatoMXN(necesaria) : '—'}</div><div className="foot">{meses ? `${meses} meses, a ${formatoPorcentaje(tasa)} anual` : 'Ponle fecha para calcularlo'}</div></div>
        <div className="stat"><div className="label">Te falta</div><div className="value">{formatoMXN(Math.max(0, m.montoObjetivo - m.aportado))}</div></div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <div style={{ width: 150 }}><CampoAdornado pre="$" value={abono} onChange={(e) => setAbono(e.target.value)} placeholder="Abonar" aria-label="Abonar a la meta" data-testid="meta-abono" /></div>
        <button className="btn sm" onClick={() => { const a = leerMonto(abono); if (a !== null && a > 0) void act(() => api.guardar('objetivos', { id: m.id, aportado: m.aportado + a }), `Abonaste ${formatoMXN(a)}.`).then(() => setAbono('')); }} data-testid="meta-abonar"><Plus size={14} aria-hidden="true" />Abonar</button>
        <button className="btn ghost sm icon" aria-label="Archivar meta" onClick={() => void act(() => api.guardar('objetivos', { id: m.id, activo: false }), 'Meta archivada.')}><Trash2 size={15} /></button>
        <span style={{ marginLeft: 'auto' }}><Etiqueta tipo="ESTIMACION" formula="Aportación = lo que falta tras crecer lo que ya tienes, repartido en los meses que quedan con interés compuesto. Probabilidad: 400 escenarios con rendimientos que suben y bajan." supuestos={[`Volatilidad anual de ${formatoPorcentaje(m.volatilidad ?? 0.02)}.`]} /></span>
      </div>
    </article>
  );
}
