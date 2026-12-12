import { useMemo, useState } from 'react';
import { Plus, RotateCcw, Table2, Trash2, TriangleAlert } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { formatoMXN, leerMonto, type Centavos } from '@shared/dinero';
import { clasificarCosto, costoRealAnual, NOMBRE_CLASE, type ClaseDeuda } from '@shared/deudas';
import { hoy, mesDe, nombreMes, sumarMeses } from '@shared/fechas';
import { valores } from '@shared/parametros';
import { compararEstrategias, type DeudaPlan, type Estrategia, type ResultadoPlan } from '@shared/planDeudas';
import { Etiqueta } from '../components/Etiqueta';
import { Estado, type NivelEstado } from '../components/Estado';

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

const NOMBRE_ESTRATEGIA: Record<Estrategia, string> = { avalancha: 'Avalancha', bolaDeNieve: 'Bola de nieve' };
const DESC_ESTRATEGIA: Record<Estrategia, string> = { avalancha: 'Mayor tasa primero: pagas menos intereses.', bolaDeNieve: 'Menor saldo primero: liquidas deudas antes y ves avance rápido.' };
const NIVEL_CLASE: Record<ClaseDeuda, NivelEstado> = { toxica: 'crit', cara: 'serious', manejable: 'ok' };

function leerTasa(t: string): number | null {
  const s = t.trim().replace('%', '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= 1000 ? n / 100 : null;
}

const compacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });
const ejeY = (c: number) => `$${compacto.format(c / 100)}`;

export function Simulador() {
  const v = valores();
  const [filas, setFilas] = useState<Fila[]>(EJEMPLO);
  const [presupuesto, setPresupuesto] = useState('4,000');
  const [elegida, setElegida] = useState<Estrategia>('avalancha');
  const [verTabla, setVerTabla] = useState(false);
  const inicio = sumarMeses(mesDe(hoy()), 1); // el plan empieza el mes que entra

  const leidas = filas.map((f) => ({ f, saldo: leerMonto(f.saldo), tasa: leerTasa(f.tasa), minimo: leerMonto(f.minimo) }));
  const presupuestoC = leerMonto(presupuesto);
  const validas = leidas.every((x) => x.saldo !== null && x.saldo > 0 && x.tasa !== null && x.minimo !== null && x.minimo >= 0) && presupuestoC !== null && presupuestoC > 0 && filas.length > 0;

  const deudas: DeudaPlan[] = useMemo(
    () => (validas ? leidas.map((x) => ({ id: x.f.id, nombre: x.f.nombre || 'Sin nombre', saldo: x.saldo!, tasaAnual: x.tasa!, cobraIva: x.f.iva, pagoMinimo: x.minimo! })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(filas), validas],
  );
  const res = useMemo(() => (validas ? compararEstrategias(deudas, presupuestoC!, { ivaIntereses: v.iva_intereses, detalle: true }) : null), [deudas, presupuestoC, validas, v.iva_intereses]);
  const sumaMinimos = validas ? deudas.reduce((a, d) => a + d.pagoMinimo, 0) : 0;

  const cambiar = (id: string, campo: keyof Fila, valor: string | boolean) => setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)));
  const agregar = () => setFilas((fs) => [...fs, { id: crypto.randomUUID(), nombre: '', saldo: '', tasa: '', iva: true, minimo: '' }]);

  return (
    <div className="page">
      <header>
        <p className="kick">Módulo 2 · Deudas: plan de salida</p>
        <h1>Simulador de deudas</h1>
        <p className="lead">Compara avalancha y bola de nieve con tus deudas y el dinero que puedes destinar cada mes. Nada de lo que escribas aquí se guarda todavía.</p>
      </header>

      <section className="card" aria-labelledby="t-deudas">
        <div className="plan-head">
          <h2 id="t-deudas">Tus deudas</h2>
          <div className="row">
            <button className="btn ghost" onClick={() => setFilas(EJEMPLO)}><RotateCcw size={16} aria-hidden="true" />Usar el ejemplo</button>
            <button className="btn" onClick={agregar} data-testid="agregar-deuda"><Plus size={16} aria-hidden="true" />Agregar deuda</button>
          </div>
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Saldo</th>
                <th>Tasa anual (%)</th>
                <th>IVA sobre intereses</th>
                <th>Pago mínimo</th>
                <th>Costo real y clase</th>
                <th><span className="sr-only">Quitar</span></th>
              </tr>
            </thead>
            <tbody>
              {leidas.map(({ f, saldo, tasa, minimo }, i) => {
                const costo = saldo !== null && tasa !== null ? costoRealAnual({ tasaAnual: tasa, cobraIva: f.iva, saldo }, v.iva_intereses) : null;
                const clase = costo !== null ? clasificarCosto(costo, v) : null;
                return (
                  <tr key={f.id} data-testid={`deuda-${i}`}>
                    <td><input type="text" aria-label="Nombre" value={f.nombre} placeholder="Ej. Tarjeta" onChange={(e) => cambiar(f.id, 'nombre', e.target.value)} /></td>
                    <td><input type="text" inputMode="decimal" aria-label="Saldo" aria-invalid={f.saldo !== '' && (saldo === null || saldo <= 0)} value={f.saldo} placeholder="$0" onChange={(e) => cambiar(f.id, 'saldo', e.target.value)} /></td>
                    <td><input type="text" inputMode="decimal" aria-label="Tasa anual" aria-invalid={f.tasa !== '' && tasa === null} value={f.tasa} placeholder="0" onChange={(e) => cambiar(f.id, 'tasa', e.target.value)} /></td>
                    <td><label className="check"><input type="checkbox" checked={f.iva} onChange={(e) => cambiar(f.id, 'iva', e.target.checked)} />{f.iva ? 'Sí' : 'No'}</label></td>
                    <td><input type="text" inputMode="decimal" aria-label="Pago mínimo" aria-invalid={f.minimo !== '' && minimo === null} value={f.minimo} placeholder="$0" onChange={(e) => cambiar(f.id, 'minimo', e.target.value)} /></td>
                    <td>
                      {clase ? (
                        <span className="row" style={{ gap: 6 }}>
                          <span className="num">{(costo! * 100).toLocaleString('es-MX', { maximumFractionDigits: 1 })} %</span>
                          <Estado nivel={NIVEL_CLASE[clase]} texto={NOMBRE_CLASE[clase]} />
                        </span>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                    <td><button className="btn icon ghost" aria-label={`Quitar ${f.nombre || 'deuda'}`} onClick={() => setFilas((fs) => fs.filter((x) => x.id !== f.id))}><Trash2 size={16} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ marginTop: 16, alignItems: 'flex-end' }}>
          <label className="field" style={{ width: 240 }}>
            <span>Dinero para deudas cada mes (incluye mínimos)</span>
            <input type="text" inputMode="decimal" data-testid="presupuesto" aria-invalid={presupuestoC === null || presupuestoC <= 0} value={presupuesto} onChange={(e) => setPresupuesto(e.target.value)} />
          </label>
          {validas && <p className="small muted">Suma de mínimos: {formatoMXN(sumaMinimos)}. Lo que pase de ahí va a la deuda prioritaria.</p>}
        </div>
        {!validas && <p className="err" style={{ marginTop: 10 }}>Revisa los campos marcados: cada deuda necesita saldo, tasa y pago mínimo válidos.</p>}
        <p className="small muted" style={{ marginTop: 10 }}>
          Clase por costo real anual (tasa × 1.16 si cobra IVA): tóxica más de {Math.round(v.deuda_toxica_mas_de * 100)} %, cara más de {Math.round(v.deuda_cara_mas_de * 100)} %, manejable el resto.
        </p>
      </section>

      {res && (
        <>
          {res.avalancha.advertencias.includes('presupuestoMenorQueMinimos') && (
            <div className="notice" role="alert"><TriangleAlert size={18} color="var(--crit)" aria-hidden="true" /><div><b>El dinero mensual no alcanza para los mínimos.</b><p className="small muted">Primero hay que cerrar el déficit (etapa 1): recortar gastos fijos o fugas, o negociar con el banco.</p></div></div>
          )}
          <div className="grid2">
            {(['avalancha', 'bolaDeNieve'] as const).map((e) => (
              <ResultadoCard key={e} r={res[e]} inicio={inicio} elegida={elegida === e} elegir={() => setElegida(e)} color={e === 'avalancha' ? 'var(--series-1)' : 'var(--series-2)'} />
            ))}
          </div>
          {res.ahorroAvalancha !== 0 && res.avalancha.meses !== null && res.bolaDeNieve.meses !== null && (
            <p data-testid="diferencia">
              {res.ahorroAvalancha > 0 ? (
                <>Avalancha te ahorra <b className="num">{formatoMXN(res.ahorroAvalancha)}</b> de intereses frente a bola de nieve. Bola de nieve cuesta más, pero liquida deudas antes; tú eliges.</>
              ) : (
                <>Con estas deudas, bola de nieve cuesta <b className="num">{formatoMXN(-res.ahorroAvalancha)}</b> menos que avalancha.</>
              )}
            </p>
          )}
          <Grafica a={res.avalancha} b={res.bolaDeNieve} total={deudas.reduce((s, d) => s + d.saldo, 0)} inicio={inicio} verTabla={verTabla} setVerTabla={setVerTabla} />
        </>
      )}
    </div>
  );
}

function ResultadoCard({ r, inicio, elegida, elegir, color }: { r: ResultadoPlan; inicio: string; elegida: boolean; elegir: () => void; color: string }) {
  const fin = r.meses !== null ? nombreMes(sumarMeses(inicio, r.meses - 1)) : null;
  return (
    <section className={`card plan${elegida ? ' chosen' : ''}`} data-testid={`plan-${r.estrategia}`} aria-labelledby={`t-${r.estrategia}`}>
      <div className="plan-head">
        <h2 id={`t-${r.estrategia}`}><span className="swatch" style={{ background: color, width: 18, marginRight: 8 }} aria-hidden="true" />{NOMBRE_ESTRATEGIA[r.estrategia]}</h2>
        <label className="check"><input type="radio" name="estrategia" checked={elegida} onChange={elegir} />{elegida ? 'Elegida' : 'Elegir'}</label>
      </div>
      <p className="small muted">{DESC_ESTRATEGIA[r.estrategia]}</p>
      {r.meses === null ? (
        <div className="notice"><TriangleAlert size={18} color="var(--crit)" aria-hidden="true" /><p>Con este pago la deuda no se liquida en 50 años: los intereses crecen más rápido que los pagos.</p></div>
      ) : (
        <>
          <div className="kv">
            <div><span>Libre de deudas</span><b data-testid={`meses-${r.estrategia}`}>{r.meses} meses</b><span>{fin}</span></div>
            <div><span>Intereses{r.iva > 0 ? ' + IVA' : ''}</span><b data-testid={`costo-${r.estrategia}`}>{formatoMXN(r.costoFinanciero)}</b></div>
            <div><span>Total pagado</span><b>{formatoMXN(r.totalPagado)}</b></div>
          </div>
          <div>
            <Etiqueta
              tipo="CALCULO"
              formula="Cada mes: interés = saldo al inicio × tasa anual ÷ 12 (× 1.16 si cobra IVA). Luego se pagan los mínimos y el resto va a la deuda prioritaria; lo que sobra al liquidarla pasa a la siguiente ese mismo mes."
              supuestos={['Tasas y mínimos fijos durante el plan.', 'No se usan las tarjetas para compras nuevas.', 'Precisión de millonésimas de centavo; el banco redondea cada mes, así que tu estado de cuenta puede variar por centavos.']}
            />
          </div>
          <h3>Orden de liquidación</h3>
          <ol className="liq">
            {r.ordenLiquidacion.map((id) => {
              const d = r.porDeuda.find((x) => x.id === id)!;
              return (
                <li key={id}>
                  <span>{d.nombre}</span>
                  <span className="when num">mes {d.mesLiquidacion} · {nombreMes(sumarMeses(inicio, d.mesLiquidacion! - 1))}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}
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
  // Etiquetas directas en el mes de mayor separación entre las líneas (si se separan lo suficiente).
  let k = -1;
  let sep = 0;
  datos.forEach((d, i) => {
    const s = Math.abs(d.avalancha - d.bolaDeNieve);
    if (s > sep) [sep, k] = [s, i];
  });
  const separadas = k > 0 && sep >= total * 0.04;
  const etiquetaDirecta = (serie: Estrategia) =>
    function EtiquetaLinea(props: { x?: number | string; y?: number | string; index?: number }) {
      if (!separadas || props.index !== k) return <g />;
      const otra = serie === 'avalancha' ? datos[k].bolaDeNieve : datos[k].avalancha;
      const arriba = datos[k][serie] >= otra;
      return (
        <text x={Number(props.x)} y={Number(props.y) + (arriba ? -10 : 18)} textAnchor="middle" fill="var(--ink)" fontSize={12} fontWeight={600}>
          {NOMBRE_ESTRATEGIA[serie]}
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
            <span><span className="swatch" style={{ background: p.color }} /> {NOMBRE_ESTRATEGIA[p.dataKey as Estrategia]}</span>
            <span className="num">{formatoMXN(Number(p.value))}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <section className="card" aria-labelledby="t-grafica">
      <div className="plan-head">
        <h2 id="t-grafica">Saldo total de tus deudas, mes a mes</h2>
        <button className="btn ghost" aria-pressed={verTabla} onClick={() => setVerTabla(!verTabla)}><Table2 size={16} aria-hidden="true" />{verTabla ? 'Ver gráfica' : 'Ver tabla'}</button>
      </div>
      {!verTabla ? (
        <>
          <div className="legend" style={{ marginTop: 10 }}>
            <span><span className="swatch" style={{ background: 'var(--series-1)' }} />Avalancha</span>
            <span><span className="swatch" style={{ background: 'var(--series-2)' }} />Bola de nieve</span>
          </div>
          <div className="chart" role="img" aria-label={`Saldo total por mes. Avalancha termina en ${a.meses ?? 'más de 600'} meses; bola de nieve en ${b.meses ?? 'más de 600'}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={datos} margin={{ top: 16, right: 16, bottom: 4, left: 4 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="mes" tick={{ fill: 'var(--soft)', fontSize: 12 }} stroke="var(--axis)" tickLine={false} />
                <YAxis tickFormatter={ejeY} tick={{ fill: 'var(--soft)', fontSize: 12 }} stroke="var(--axis)" tickLine={false} axisLine={false} width={64} />
                <Tooltip content={<Tip />} cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }} />
                <Line type="linear" dataKey="avalancha" stroke="var(--series-1)" strokeWidth={2} dot={false} label={etiquetaDirecta('avalancha')} activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={false} />
                <Line type="linear" dataKey="bolaDeNieve" stroke="var(--series-2)" strokeWidth={2} dot={false} label={etiquetaDirecta('bolaDeNieve')} activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="small muted">Eje horizontal: meses desde que empiezas el plan ({nombreMes(inicio)} es el mes 1).</p>
        </>
      ) : (
        <div className="table-wrap" style={{ marginTop: 10, maxHeight: 360 }}>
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
