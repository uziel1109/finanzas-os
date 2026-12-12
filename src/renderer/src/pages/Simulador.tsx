import { useMemo, useState } from 'react';
import { CalendarCheck2, ChartLine, CircleCheck, OctagonAlert, PiggyBank, Plus, RotateCcw, Table2, Trash2, TriangleAlert, Wallet } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { formatoMXN, leerMonto, type Centavos } from '@shared/dinero';
import { clasificarCosto, costoRealAnual, NOMBRE_CLASE, type ClaseDeuda } from '@shared/deudas';
import { hoy, mesDe, nombreMes, sumarMeses } from '@shared/fechas';
import { compararEstrategias, type DeudaPlan, type Estrategia, type ResultadoPlan } from '@shared/planDeudas';
import { Etiqueta } from '../components/Etiqueta';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { SinDeudas } from '../components/Ilustraciones';
import { useDatos } from '../datos';
import { mesCorto } from '../lib/tiempo';

interface Fila {
  id: string;
  nombre: string;
  saldo: string;
  tasa: string;
  iva: boolean;
  minimo: string;
}

const EJEMPLO: Fila[] = [
  { id: 'a', nombre: 'Tarjeta A', saldo: '18,000', tasa: '72', iva: false, minimo: '900' },
  { id: 'app', nombre: 'Préstamo de app', saldo: '6,000', tasa: '95', iva: false, minimo: '600' },
  { id: 'b', nombre: 'Tarjeta B', saldo: '4,000', tasa: '45', iva: false, minimo: '200' },
];

const NOMBRE: Record<Estrategia, string> = { avalancha: 'Avalancha', bolaDeNieve: 'Bola de nieve' };
const DESC: Record<Estrategia, string> = { avalancha: 'Mayor tasa primero', bolaDeNieve: 'Menor saldo primero' };
const COLOR: Record<Estrategia, string> = { avalancha: 'var(--series-1)', bolaDeNieve: 'var(--series-2)' };
const ICONO_CLASE = { toxica: OctagonAlert, cara: TriangleAlert, manejable: CircleCheck };
const CHIP_CLASE: Record<ClaseDeuda, string> = { toxica: 'crit', cara: 'serious', manejable: 'ok' };

function leerTasa(t: string): number | null {
  const s = t.trim().replace('%', '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 1000 ? n / 100 : null;
}

const pesosTexto = (c: Centavos) => (c / 100).toLocaleString('es-MX', { maximumFractionDigits: 0 });
const compacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });
const ejeY = (c: number) => `$${compacto.format(c / 100)}`;
const PASO = 10_000; // $100
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Simulador() {
  const { v } = useDatos();
  const [filas, setFilas] = useState<Fila[]>(EJEMPLO);
  const [presupuesto, setPresupuesto] = useState('4,000');
  const [elegida, setElegida] = useState<Estrategia>('avalancha');
  const [verTabla, setVerTabla] = useState(false);
  const inicio = sumarMeses(mesDe(hoy()), 1); // el plan empieza el mes que entra

  const leidas = filas.map((f) => ({ f, saldo: leerMonto(f.saldo), tasa: leerTasa(f.tasa), minimo: leerMonto(f.minimo) }));
  const presupuestoC = leerMonto(presupuesto);
  const validas = filas.length > 0 && leidas.every((x) => x.saldo !== null && x.saldo > 0 && x.tasa !== null && x.minimo !== null && x.minimo >= 0) && presupuestoC !== null && presupuestoC > 0;

  const deudas: DeudaPlan[] = useMemo(
    () => (validas ? leidas.map((x) => ({ id: x.f.id, nombre: x.f.nombre || 'Sin nombre', saldo: x.saldo!, tasaAnual: x.tasa!, cobraIva: x.f.iva, pagoMinimo: x.minimo! })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(filas), validas],
  );
  const res = useMemo(() => (validas ? compararEstrategias(deudas, presupuestoC!, { ivaIntereses: v.iva_intereses, detalle: true }) : null), [deudas, presupuestoC, validas, v.iva_intereses]);
  const sumaMinimos = leidas.reduce((a, x) => a + (x.minimo ?? 0), 0);
  const total = leidas.reduce((a, x) => a + (x.saldo ?? 0), 0);

  // Deslizador: de la suma de mínimos a ~3 veces (o lo que escribas).
  const minR = Math.max(PASO, Math.ceil(sumaMinimos / PASO) * PASO);
  const maxR = Math.max(minR + PASO * 10, Math.ceil(Math.max(sumaMinimos * 3, total / 4) / PASO) * PASO, presupuestoC ?? 0);
  const valorR = Math.min(Math.max(presupuestoC ?? minR, minR), maxR);

  const cambiar = (id: string, campo: keyof Fila, valor: string | boolean) => setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)));
  const agregar = () => setFilas((fs) => [...fs, { id: crypto.randomUUID(), nombre: `Deuda ${fs.length + 1}`, saldo: '', tasa: '', iva: true, minimo: '' }]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow micro"><Wallet size={14} aria-hidden="true" />Herramienta · Módulo 2</span>
          <h1>Simulador de deudas</h1>
          <p className="sub">Escribe tus deudas y cuánto puedes pagar al mes. Compara avalancha y bola de nieve y mira cuándo quedas libre. Aquí nada se guarda.</p>
        </div>
        <button className="btn ghost" onClick={() => setFilas(EJEMPLO)}>
          <RotateCcw size={16} aria-hidden="true" />
          Usar el ejemplo
        </button>
      </header>

      <div className="sim">
        <div className="stack">
          <section className="card budget" aria-labelledby="t-presupuesto">
            <div className="card-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 id="t-presupuesto">Dinero para deudas cada mes</h2>
                <p className="desc">Incluye los mínimos. Lo que sobre va a la deuda prioritaria.</p>
              </div>
            </div>
            <CampoAdornado pre="$" className="budget-input" data-testid="presupuesto" aria-label="Dinero para deudas cada mes" aria-invalid={presupuestoC === null || presupuestoC <= 0} value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} />
            <input
              type="range"
              className="range"
              aria-label="Ajustar el dinero mensual"
              data-testid="presupuesto-slider"
              min={minR}
              max={maxR}
              step={PASO}
              value={valorR}
              style={{ ['--pct' as string]: `${((valorR - minR) / (maxR - minR)) * 100}%`, marginTop: 14 }}
              onChange={(e) => setPresupuesto(pesosTexto(Number(e.target.value)))}
            />
            <div className="range-labels">
              <span>Mínimos ${pesosTexto(minR)}</span>
              <span>${pesosTexto(maxR)}</span>
            </div>
            {presupuestoC !== null && presupuestoC > sumaMinimos && (
              <p className="small muted" style={{ marginTop: 10 }}>
                Pagas <b className="num" style={{ color: 'var(--ink)' }}>{formatoMXN(presupuestoC - sumaMinimos)}</b> extra sobre los mínimos ({formatoMXN(sumaMinimos)}).
              </p>
            )}
            {!validas && filas.length > 0 && <p className="err" style={{ marginTop: 10 }}>Revisa los campos marcados: cada deuda necesita saldo, tasa y pago mínimo.</p>}
          </section>
          <section className="card" aria-labelledby="t-deudas">
            <div className="card-head">
              <div>
                <h2 id="t-deudas">Tus deudas</h2>
                <p className="desc">{filas.length === 0 ? 'Agrega la primera.' : `${filas.length} ${filas.length === 1 ? 'deuda' : 'deudas'} · ${formatoMXN(total)} en total`}</p>
              </div>
            </div>
            <div className="debts">
              {filas.length === 0 && (
                <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '10px 0 4px', textAlign: 'center' }}>
                  <SinDeudas />
                  <p className="muted small">Sin deudas en el simulador. Agrega una para ver tu plan.</p>
                </div>
              )}
              {leidas.map(({ f, saldo, tasa, minimo }, i) => {
                const costo = saldo !== null && saldo > 0 && tasa !== null ? costoRealAnual({ tasaAnual: tasa, cobraIva: f.iva, saldo }, v.iva_intereses) : null;
                const clase = costo !== null ? clasificarCosto(costo, v) : null;
                const IconoClase = clase ? ICONO_CLASE[clase] : null;
                return (
                  <article key={f.id} className={`debt ${clase ?? ''}`} data-testid={`deuda-${i}`}>
                    <div className="debt-head">
                      <input type="text" className="debt-name" aria-label="Nombre de la deuda" value={f.nombre} placeholder="Nombre" onChange={(e) => cambiar(f.id, 'nombre', e.target.value)} />
                      {clase && IconoClase && (
                        <span className={`chip ${CHIP_CLASE[clase]}`}>
                          <IconoClase aria-hidden="true" />
                          {NOMBRE_CLASE[clase]}
                        </span>
                      )}
                      <button className="btn ghost sm icon" aria-label={`Quitar ${f.nombre || 'deuda'}`} onClick={() => setFilas((fs) => fs.filter((x) => x.id !== f.id))}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="debt-grid">
                      <label className="field">
                        <span className="label">Saldo</span>
                        <CampoAdornado pre="$" aria-label="Saldo" aria-invalid={f.saldo !== '' && (saldo === null || saldo <= 0)} value={f.saldo} placeholder="0" onChange={(e) => cambiar(f.id, 'saldo', e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="label">Tasa anual</span>
                        <CampoAdornado suf="%" aria-label="Tasa anual" aria-invalid={f.tasa !== '' && tasa === null} value={f.tasa} placeholder="0" onChange={(e) => cambiar(f.id, 'tasa', e.target.value)} />
                      </label>
                      <label className="field">
                        <span className="label">Pago mínimo</span>
                        <CampoAdornado pre="$" aria-label="Pago mínimo" aria-invalid={f.minimo !== '' && minimo === null} value={f.minimo} placeholder="0" onChange={(e) => cambiar(f.id, 'minimo', e.target.value)} />
                      </label>
                      <div className="field">
                        <span className="label">IVA sobre intereses</span>
                        <Interruptor activo={f.iva} cambiar={(x) => cambiar(f.id, 'iva', x)} texto={f.iva ? 'Sí cobra' : 'No cobra'} />
                      </div>
                    </div>
                    <div className="debt-foot">
                      <span>{costo !== null ? <>Costo real <b className="num" style={{ color: 'var(--ink)' }}>{(costo * 100).toLocaleString('es-MX', { maximumFractionDigits: 1 })} %</b> al año</> : 'Completa saldo y tasa'}</span>
                    </div>
                  </article>
                );
              })}
              <button className="add-debt" onClick={agregar} data-testid="agregar-deuda">
                <Plus size={18} aria-hidden="true" />
                Agregar deuda
              </button>
            </div>
            <p className="small faint" style={{ marginTop: 12 }}>
              Clase por costo real anual (tasa × {(1 + v.iva_intereses).toLocaleString('es-MX')} si cobra IVA): tóxica más de {Math.round(v.deuda_toxica_mas_de * 100)} %, cara más de {Math.round(v.deuda_cara_mas_de * 100)} %.
            </p>
          </section>

        </div>

        <div className="sim-right" id="resultado-plan">
          {res ? (
            <Resultados res={res} elegida={elegida} setElegida={setElegida} inicio={inicio} presupuesto={presupuestoC!} minimos={sumaMinimos} total={total} verTabla={verTabla} setVerTabla={setVerTabla} />
          ) : (
            <section className="card" style={{ textAlign: 'center', padding: 40 }}>
              <SinDeudas size={140} />
              <h2 style={{ marginTop: 12 }}>Tu plan aparecerá aquí</h2>
              <p className="muted small" style={{ marginTop: 6 }}>Completa tus deudas y el dinero mensual.</p>
            </section>
          )}
        </div>
      </div>
      {res && (
        <button className="sim-summary" onClick={() => document.getElementById('resultado-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} aria-label="Ver tu plan">
          <span className="swatch" style={{ background: COLOR[elegida] }} aria-hidden="true" />
          <span>
            <b>{res[elegida].meses !== null ? `Libre en ${nombreMes(sumarMeses(inicio, res[elegida].meses! - 1))}` : 'No se liquida'}</b>
            <span className="small muted">{res[elegida].meses !== null ? ` · ${formatoMXN(res[elegida].costoFinanciero)} de intereses` : ' · sube el dinero mensual'}</span>
          </span>
          <span className="chip brand">Ver plan</span>
        </button>
      )}
    </div>
  );
}

interface PropsResultados {
  res: ReturnType<typeof compararEstrategias>;
  elegida: Estrategia;
  setElegida: (e: Estrategia) => void;
  inicio: string;
  presupuesto: Centavos;
  minimos: Centavos;
  total: Centavos;
  verTabla: boolean;
  setVerTabla: (x: boolean) => void;
}

function Resultados({ res, elegida, setElegida, inicio, presupuesto, minimos, total, verTabla, setVerTabla }: PropsResultados) {
  const r = res[elegida];
  const fin = r.meses !== null ? sumarMeses(inicio, r.meses - 1) : null;
  const barata: Estrategia | null = res.ahorroAvalancha > 0 ? 'avalancha' : res.ahorroAvalancha < 0 ? 'bolaDeNieve' : null;
  const ambas = res.avalancha.meses !== null && res.bolaDeNieve.meses !== null;
  return (
    <>
      {res.avalancha.advertencias.includes('presupuestoMenorQueMinimos') && (
        <div className="notice crit" role="alert">
          <OctagonAlert size={18} color="var(--crit-ink)" aria-hidden="true" />
          <div>
            <b>El dinero mensual no alcanza para los mínimos ({formatoMXN(minimos)}).</b>
            <p className="small muted">Primero hay que cerrar el déficit (etapa 1): recortar gastos fijos o fugas, o negociar con el banco.</p>
          </div>
        </div>
      )}

      <section className={`result-hero${elegida === 'bolaDeNieve' ? ' blue' : ''}`} aria-labelledby="t-resultado" aria-live="polite">
        <span className="micro">Con {NOMBRE[elegida].toLowerCase()} quedas libre de deudas en</span>
        {fin ? (
          <>
            <div className="big" id="t-resultado">{mayuscula(nombreMes(fin))}</div>
            <p className="lead">
              {r.meses} meses pagando {formatoMXN(presupuesto)} al mes.
            </p>
            <div className="stats">
              <div className="stat">
                <div className="label">Intereses{r.iva > 0 ? ' + IVA' : ''}</div>
                <div className="value">{formatoMXN(r.costoFinanciero)}</div>
                <div className="foot">{Math.round((r.costoFinanciero / total) * 100)} % de lo que debes</div>
              </div>
              <div className="stat">
                <div className="label">Total pagado</div>
                <div className="value">{formatoMXN(r.totalPagado)}</div>
                <div className="foot">Deuda + intereses</div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="big" id="t-resultado">Nunca</div>
            <p className="lead">Con este pago los intereses crecen más rápido que lo que abonas. Sube el dinero mensual.</p>
          </>
        )}
      </section>

      <div className="compare" role="group" aria-label="Elige una estrategia">
        {(['avalancha', 'bolaDeNieve'] as const).map((e) => {
          const p = res[e];
          return (
            <button key={e} className="plan" aria-pressed={elegida === e} onClick={() => setElegida(e)} data-testid={`plan-${e}`}>
              <span className="plan-name">
                <span className="swatch" style={{ background: COLOR[e] }} aria-hidden="true" />
                {NOMBRE[e]}
                {barata === e && <span className="chip ok" style={{ marginLeft: 'auto', height: 22, fontSize: 11.5 }}>Más barata</span>}
              </span>
              <span className="small faint">{DESC[e]}</span>
              <span className="plan-v" data-testid={`meses-${e}`}>{p.meses !== null ? `${p.meses} meses` : 'No se liquida'}</span>
              <span className="plan-s">{p.meses !== null ? <><span data-testid={`costo-${e}`}>{formatoMXN(p.costoFinanciero)}</span> de intereses</> : 'Los intereses superan tus pagos'}</span>
            </button>
          );
        })}
      </div>

      {ambas && res.ahorroAvalancha !== 0 && (
        <div className="savings" data-testid="diferencia">
          <PiggyBank size={22} aria-hidden="true" />
          <span>
            {res.ahorroAvalancha > 0 ? (
              <>Avalancha te ahorra <b>{formatoMXN(res.ahorroAvalancha)}</b> de intereses. Bola de nieve cuesta más, pero liquida deudas antes y motiva: tú eliges.</>
            ) : (
              <>Con estas deudas, bola de nieve cuesta <b>{formatoMXN(-res.ahorroAvalancha)}</b> menos que avalancha.</>
            )}
          </span>
        </div>
      )}

      <Etiqueta
        tipo="CALCULO"
        formula="Cada mes: interés = saldo al inicio × tasa anual ÷ 12 (× 1.16 si cobra IVA). Luego se pagan los mínimos y el resto va a la deuda prioritaria; lo que sobra al liquidarla pasa a la siguiente ese mismo mes."
        supuestos={['Tasas y mínimos fijos durante el plan.', 'No se usan las tarjetas para compras nuevas.', 'Precisión de millonésimas de centavo; el banco redondea cada mes, así que tu estado de cuenta puede variar por centavos.']}
      />

      {r.meses !== null && <Calendario r={r} inicio={inicio} color={COLOR[elegida]} />}
      <Grafica a={res.avalancha} b={res.bolaDeNieve} total={total} inicio={inicio} verTabla={verTabla} setVerTabla={setVerTabla} />
    </>
  );
}

/** Cuándo se liquida cada deuda con la estrategia elegida (una sola serie: no necesita leyenda). */
function Calendario({ r, inicio, color }: { r: ResultadoPlan; inicio: string; color: string }) {
  const n = r.meses!;
  return (
    <section className="card" aria-labelledby="t-cal">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><CalendarCheck2 size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-cal">Cuándo liquidas cada deuda</h2>
            <p className="desc">En orden; al terminar una, su pago pasa a la siguiente.</p>
          </div>
        </div>
      </div>
      <div className="timeline" role="list">
        {r.ordenLiquidacion.map((id) => {
          const d = r.porDeuda.find((x) => x.id === id)!;
          const pct = (d.mesLiquidacion! / n) * 100;
          const dentro = pct > 55;
          return (
            <div className="tl-row" key={id} role="listitem" aria-label={`${d.nombre}: se liquida en el mes ${d.mesLiquidacion}, ${nombreMes(sumarMeses(inicio, d.mesLiquidacion! - 1))}`}>
              <span className="tl-name" title={d.nombre}>{d.nombre}</span>
              <div className="tl-track">
                <div className="tl-bar" style={{ width: `${pct}%`, ['--series' as string]: color }} />
                <span className={`tl-end${dentro ? ' inside' : ''}`} style={{ left: `${pct}%` }}>
                  mes {d.mesLiquidacion} · {mesCorto(sumarMeses(inicio, d.mesLiquidacion! - 1))}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="tl-axis" aria-hidden="true">
        <span>Hoy</span>
        <span>{mesCorto(sumarMeses(inicio, n - 1))}</span>
      </div>
    </section>
  );
}

interface Punto {
  mes: number;
  avalancha: Centavos;
  bolaDeNieve: Centavos;
}

function Grafica({ a, b, total, inicio, verTabla, setVerTabla }: { a: ResultadoPlan; b: ResultadoPlan; total: Centavos; inicio: string; verTabla: boolean; setVerTabla: (x: boolean) => void }) {
  const n = Math.max(a.detalle?.length ?? 0, b.detalle?.length ?? 0);
  const datos: Punto[] = [{ mes: 0, avalancha: total, bolaDeNieve: total }];
  for (let i = 0; i < n; i++) datos.push({ mes: i + 1, avalancha: a.detalle?.[i]?.saldoTotal ?? 0, bolaDeNieve: b.detalle?.[i]?.saldoTotal ?? 0 });
  const etiquetaMes = (m: number) => (m === 0 ? 'Hoy' : nombreMes(sumarMeses(inicio, m - 1)));
  // Etiquetas directas en el mes de mayor separación entre las líneas (solo si se separan lo suficiente).
  let k = -1;
  let sep = 0;
  datos.forEach((d, i) => {
    const x = Math.abs(d.avalancha - d.bolaDeNieve);
    if (x > sep) [sep, k] = [x, i];
  });
  const separadas = k > 0 && sep >= total * 0.04;
  const etiquetaDirecta = (serie: Estrategia) =>
    function EtiquetaLinea(props: { x?: number | string; y?: number | string; index?: number }) {
      if (!separadas || props.index !== k) return <g />;
      const otra = serie === 'avalancha' ? datos[k].bolaDeNieve : datos[k].avalancha;
      const arriba = datos[k][serie] >= otra;
      return (
        <text x={Number(props.x)} y={Number(props.y) + (arriba ? -12 : 20)} textAnchor="middle" fill="var(--ink)" fontSize={12} fontWeight={650}>
          {NOMBRE[serie]}
        </text>
      );
    };

  const Tip = ({ active, payload, label }: TooltipProps<number, string>) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="tt">
        <b>{label === 0 ? 'Hoy' : `Mes ${label} · ${etiquetaMes(Number(label))}`}</b>
        {payload.map((p) => (
          <div key={p.dataKey as string}>
            <span><span className="swatch" style={{ background: p.color }} /> {NOMBRE[p.dataKey as Estrategia]}</span>
            <span className="num">{formatoMXN(Number(p.value))}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <section className="card" aria-labelledby="t-grafica">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><ChartLine size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="t-grafica">Saldo total, mes a mes</h2>
            <p className="desc">{nombreMes(inicio)} es el mes 1.</p>
          </div>
        </div>
        <button className="btn ghost sm" aria-pressed={verTabla} onClick={() => setVerTabla(!verTabla)}>
          <Table2 size={15} aria-hidden="true" />
          {verTabla ? 'Ver gráfica' : 'Ver tabla'}
        </button>
      </div>
      {!verTabla ? (
        <>
          <div className="legend">
            <span><span className="swatch" style={{ background: 'var(--series-1)' }} />Avalancha</span>
            <span><span className="swatch" style={{ background: 'var(--series-2)' }} />Bola de nieve</span>
          </div>
          <div className="chart" role="img" aria-label={`Saldo total por mes. Avalancha: ${a.meses !== null ? `termina en ${a.meses} meses` : 'no se liquida'}; bola de nieve: ${b.meses !== null ? `termina en ${b.meses} meses` : 'no se liquida'}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={datos} margin={{ top: 14, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="mes" tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} />
                <YAxis tickFormatter={ejeY} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={60} />
                <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1, strokeDasharray: '4 4' }} />
                <Line type="linear" dataKey="avalancha" stroke="var(--series-1)" strokeWidth={2} dot={false} label={etiquetaDirecta('avalancha')} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
                <Line type="linear" dataKey="bolaDeNieve" stroke="var(--series-2)" strokeWidth={2} dot={false} label={etiquetaDirecta('bolaDeNieve')} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 360 }}>
          <table data-testid="tabla-saldos">
            <thead>
              <tr><th>Mes</th><th className="r">Avalancha</th><th className="r">Bola de nieve</th></tr>
            </thead>
            <tbody>
              {datos.map((d) => (
                <tr key={d.mes}>
                  <td>{d.mes === 0 ? 'Hoy' : `${d.mes} · ${etiquetaMes(d.mes)}`}</td>
                  <td className="r num">{formatoMXN(d.avalancha)}</td>
                  <td className="r num">{formatoMXN(d.bolaDeNieve)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
