// Simulador de inversión: de 6 meses a 20 años, aportaciones semanales, quincenales o mensuales, tres escenarios
// y Monte Carlo (mil caminos posibles): rango probable p10–p90, mediana y lo que aportaste.
import { useMemo, useState } from 'react';
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartLine, Table2 } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto } from '@shared/dinero';
import { NOMBRE_FRECUENCIA, type Frecuencia } from '@shared/frecuencias';
import { HORIZONTES_MESES } from '@shared/inversion';
import { probabilidadMeta, simularMonteCarlo } from '@shared/montecarlo';
import { rendimientoInstrumento } from '@shared/portafolio';
import { useDatos, useTabla } from '../datos';
import { CampoAdornado } from '../components/Campos';
import { Encabezado } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { ejeMXN, tipGrafica } from '../components/Grafica';
import { aTextoPorcentaje, leerPorcentaje } from '../lib/formularios';

type Escenario = 'conservador' | 'base' | 'optimista';
const AJUSTE: Record<Escenario, number> = { conservador: -0.02, base: 0, optimista: 0.02 };
const FRECUENCIAS: Frecuencia[] = ['semanal', 'quincenal', 'mensual'];
const plazoTexto = (m: number) => (m < 12 ? `${m} meses` : `${m / 12} ${m === 12 ? 'año' : 'años'}`);

export function SimuladorInversion() {
  const { v } = useDatos();
  const instrumentos = (useTabla('instrumentos', { orden: 'orden' }).filas ?? []).filter((i) => !i.archivado);
  const [inicial, setInicial] = useState('10,000');
  const [aporte, setAporte] = useState('1,000');
  const [frecuencia, setFrecuencia] = useState<Frecuencia>('quincenal');
  const [meses, setMeses] = useState<number>(60);
  const [instrumentoId, setInstrumentoId] = useState('');
  const [tasaTxt, setTasaTxt] = useState(aTextoPorcentaje(0.08));
  const [volTxt, setVolTxt] = useState(aTextoPorcentaje(0.1));
  const [escenario, setEscenario] = useState<Escenario>('base');
  const [metaTxt, setMetaTxt] = useState('');
  const [tabla, setTabla] = useState(false);

  const elegir = (id: string) => {
    setInstrumentoId(id);
    const i = instrumentos.find((x) => x.id === id);
    if (i) {
      setTasaTxt(aTextoPorcentaje(Math.max(0, rendimientoInstrumento(i, v).netoNominal)));
      setVolTxt(aTextoPorcentaje(i.volatilidad));
    }
  };

  const ini = leerMonto(inicial) ?? 0;
  const ap = leerMonto(aporte) ?? 0;
  const tasaBase = leerPorcentaje(tasaTxt, { max: 100, permitirCero: true }) ?? 0;
  const vol = leerPorcentaje(volTxt, { max: 100, permitirCero: true }) ?? 0;
  const tasa = Math.max(0, tasaBase + AJUSTE[escenario]);
  const meta = leerMonto(metaTxt);
  const sim = useMemo(() => simularMonteCarlo({ inicial: Math.max(0, ini), aportacion: Math.max(0, ap), frecuencia, meses, tasaAnual: tasa, volatilidad: vol, inflacion: v.inflacion_anual, trayectorias: 1000, semilla: 2026 }), [ini, ap, frecuencia, meses, tasa, vol, v.inflacion_anual]);
  const fin = sim.puntos.at(-1)!;
  const prob = meta && meta > 0 ? probabilidadMeta(sim.finales, meta) : null;
  const datos = useMemo(() => [{ mes: 0, banda: [Math.max(0, ini), Math.max(0, ini)] as [number, number], p50: Math.max(0, ini), aportado: Math.max(0, ini) }, ...sim.puntos.map((p) => ({ mes: p.mes, banda: [p.p10, p.p90] as [number, number], p50: p.p50, aportado: p.aportado }))], [sim, ini]);
  const separadas = fin.p50 > 0 && (fin.p50 - fin.aportado) / fin.p50 > 0.08;
  const Tip = tipGrafica(
    [
      { clave: 'banda', nombre: 'Rango probable', color: 'var(--series-1)' },
      { clave: 'p50', nombre: 'Escenario medio', color: 'var(--series-1)' },
      { clave: 'aportado', nombre: 'Lo que aportaste', color: 'var(--ink-3)', punteada: true },
    ],
    (l) => `Mes ${l}`,
  );
  const etiquetaFinal = (texto: string) =>
    function EtiquetaFinal(props: { x?: number | string; y?: number | string; index?: number }) {
      if (!separadas || props.index !== datos.length - 1) return <g />;
      return <text x={Number(props.x) + 6} y={Number(props.y) + 4} fill="var(--ink)" fontSize={12} fontWeight={650}>{texto}</text>;
    };

  return (
    <div className="page">
      <Encabezado icono={ChartLine} grupo="Herramientas" titulo="Simulador de inversión" sub="Una sola línea recta engaña: los rendimientos suben y bajan. Aquí ves mil caminos posibles y el rango donde probablemente caerás." />
      <div className="sim">
        <section className="card" aria-labelledby="t-datos-sim">
          <h2 id="t-datos-sim" style={{ fontSize: 17, marginBottom: 12 }}>Tu plan</h2>
          <div className="stack" style={{ gap: 12 }}>
            <label className="field"><span className="label">Monto inicial</span><CampoAdornado pre="$" value={inicial} onChange={(e) => setInicial(e.target.value)} data-testid="si-inicial" /></label>
            <label className="field"><span className="label">Aportación</span><CampoAdornado pre="$" value={aporte} onChange={(e) => setAporte(e.target.value)} data-testid="si-aporte" /></label>
            <div className="seg sm" role="group" aria-label="Frecuencia">
              {FRECUENCIAS.map((f) => <button key={f} aria-pressed={frecuencia === f} onClick={() => setFrecuencia(f)}>{NOMBRE_FRECUENCIA[f]}</button>)}
            </div>
            <div className="field">
              <span className="label">Plazo</span>
              <div className="seg sm" role="group" aria-label="Plazo" style={{ flexWrap: 'wrap' }}>
                {HORIZONTES_MESES.map((m) => <button key={m} aria-pressed={meses === m} onClick={() => setMeses(m)} data-testid={`si-plazo-${m}`}>{plazoTexto(m)}</button>)}
              </div>
            </div>
            <label className="field">
              <span className="label">Instrumento (llena la tasa y la volatilidad)</span>
              <select value={instrumentoId} onChange={(e) => elegir(e.target.value)} data-testid="si-instrumento">
                <option value="">Manual</option>
                {instrumentos.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
              </select>
            </label>
            <div className="grid2" style={{ gap: 10 }}>
              <label className="field"><span className="label">Rendimiento neto anual</span><CampoAdornado suf="%" value={tasaTxt} onChange={(e) => setTasaTxt(e.target.value)} data-testid="si-tasa" /></label>
              <label className="field"><span className="label">Volatilidad anual</span><CampoAdornado suf="%" value={volTxt} onChange={(e) => setVolTxt(e.target.value)} /></label>
            </div>
            <div className="field">
              <span className="label">Escenario</span>
              <div className="seg sm" role="group" aria-label="Escenario">
                {(['conservador', 'base', 'optimista'] as const).map((e) => <button key={e} aria-pressed={escenario === e} onClick={() => setEscenario(e)}>{e === 'conservador' ? 'Conservador (−2 pts)' : e === 'base' ? 'Base' : 'Optimista (+2 pts)'}</button>)}
              </div>
            </div>
            <label className="field"><span className="label">Meta (opcional)</span><CampoAdornado pre="$" value={metaTxt} onChange={(e) => setMetaTxt(e.target.value)} placeholder="¿Cuánto quieres juntar?" data-testid="si-meta" /></label>
          </div>
        </section>
        <div className="sim-right stack">
          <section className="result-hero" aria-live="polite">
            <span className="micro">En {plazoTexto(meses)}, el escenario medio</span>
            <div className="big display" data-testid="si-mediana">{formatoMXN(fin.p50)}</div>
            <p className="lead">Probablemente entre {formatoMXN(fin.p10)} y {formatoMXN(fin.p90)} (8 de cada 10 escenarios). En pesos de hoy: {formatoMXN(fin.p50Real)}.</p>
            <div className="stats">
              <div className="stat"><div className="label">Aportas</div><div className="value">{formatoMXN(fin.aportado)}</div></div>
              <div className="stat"><div className="label">Ganancia media</div><div className="value">{formatoMXN(fin.p50 - fin.aportado)}</div><div className="foot">a {formatoPorcentaje(tasa)} anual</div></div>
              {prob !== null && <div className="stat"><div className="label">Llegas a tu meta</div><div className="value" data-testid="si-probabilidad">{Math.round(prob * 100)} %</div><div className="foot">de los escenarios</div></div>}
            </div>
            <div style={{ marginTop: 12 }}><Etiqueta tipo="ESTIMACION" formula="1,000 caminos: cada mes el rendimiento es aleatorio (normal logarítmica con la media y volatilidad elegidas); se reporta el percentil 10, 50 y 90." supuestos={['Rendimiento neto de comisiones e impuestos.', 'El pasado no garantiza el futuro.', 'Mismo resultado cada vez (semilla fija) para comparar escenarios.']} /></div>
          </section>
          <section className="card" aria-labelledby="t-graf-sim">
            <div className="card-head" style={{ marginBottom: 10 }}>
              <h2 id="t-graf-sim" style={{ fontSize: 17 }}>Cómo podría crecer</h2>
              <button className="btn ghost sm" onClick={() => setTabla(!tabla)}>{tabla ? <ChartLine size={15} aria-hidden="true" /> : <Table2 size={15} aria-hidden="true" />}{tabla ? 'Ver gráfica' : 'Ver tabla'}</button>
            </div>
            <div className="legend" style={{ marginBottom: 8 }}>
              <span><i className="swatch-sq" style={{ background: 'var(--series-1)', opacity: 0.22 }} aria-hidden="true" />Rango probable (p10–p90)</span>
              <span><i className="swatch" style={{ background: 'var(--series-1)' }} aria-hidden="true" />Escenario medio</span>
              <span><i className="swatch" style={{ borderTop: '2px dashed var(--ink-3)', height: 0 }} aria-hidden="true" />Lo que aportaste</span>
            </div>
            {!tabla ? (
              <div className="chart" role="img" aria-label={`En ${plazoTexto(meses)}: escenario medio ${formatoMXN(fin.p50)}, rango probable de ${formatoMXN(fin.p10)} a ${formatoMXN(fin.p90)}, aportado ${formatoMXN(fin.aportado)}.`} data-testid="si-grafica">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={datos} margin={{ top: 14, right: separadas ? 96 : 12, bottom: 4, left: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="mes" type="number" domain={[0, meses]} tickFormatter={(m: number) => (meses >= 24 ? `${Math.round(m / 12)} a` : `${m} m`)} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} />
                    <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={60} />
                    <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1, strokeDasharray: '4 4' }} />
                    <Area type="monotone" dataKey="banda" stroke="none" fill="var(--series-1)" fillOpacity={0.16} isAnimationActive={false} activeDot={false} />
                    <Line type="monotone" dataKey="aportado" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} label={etiquetaFinal('Aportado')} isAnimationActive={false} activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} />
                    <Line type="monotone" dataKey="p50" stroke="var(--series-1)" strokeWidth={2} dot={false} label={etiquetaFinal('Medio')} isAnimationActive={false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="table-wrap">
                <table data-testid="si-tabla">
                  <thead><tr><th>Plazo</th><th className="r">Aportado</th><th className="r">Pesimista (p10)</th><th className="r">Medio (p50)</th><th className="r">Optimista (p90)</th></tr></thead>
                  <tbody>
                    {HORIZONTES_MESES.filter((m) => m <= meses).map((m) => {
                      const p = sim.puntos[m - 1];
                      return <tr key={m}><td>{plazoTexto(m)}</td><td className="r num">{formatoMXN(p.aportado)}</td><td className="r num">{formatoMXN(p.p10)}</td><td className="r num">{formatoMXN(p.p50)}</td><td className="r num">{formatoMXN(p.p90)}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
