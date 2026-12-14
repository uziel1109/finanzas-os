// "Así baja lo que debes": el total de tus deudas mes a mes con tu plan, con un punto cada vez que liquidas una.
// Una sola serie (área tenue + línea), tooltip con el mes, lo que debes y lo que liquidas; vista de tabla.
import { useState } from 'react';
import { Area, ComposedChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { ChartLine, Table2, TrendingDown } from 'lucide-react';
import { formatoMXN, sumar } from '@shared/dinero';
import { nombreMes, sumarMeses } from '@shared/fechas';
import type { PlanSalida } from '@shared/salida';
import { ejeMXN } from '../components/Grafica';
import { mayuscula } from '../components/Comun';

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const corto = (m: string) => `${MES_CORTO[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

interface Punto {
  i: number;
  mes: string;
  debes: number;
  liquidas: string[];
}

export function puntosSalida(plan: PlanSalida): Punto[] {
  const det = plan.elegido.detalle ?? [];
  const hoy = sumar(plan.deudas.map((d) => d.saldo));
  const porMes = new Map<number, string[]>();
  for (const d of plan.porDeuda) if (d.mesLiquidacion) porMes.set(d.mesLiquidacion, [...(porMes.get(d.mesLiquidacion) ?? []), d.nombre]);
  // Punto 0 = hoy (antes del primer pago); el mes i es el saldo al terminar ese mes.
  return [{ i: 0, mes: sumarMeses(plan.inicio, -1), debes: hoy, liquidas: [] }, ...det.map((m) => ({ i: m.mes, mes: sumarMeses(plan.inicio, m.mes - 1), debes: m.saldoTotal, liquidas: porMes.get(m.mes) ?? [] }))];
}

function Tip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Punto;
  return (
    <div className="tt">
      <b>{p.i === 0 ? 'Hoy' : mayuscula(nombreMes(p.mes))}</b>
      <div><span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: 'var(--brand)' }} aria-hidden="true" />Debes</span><span className="num" style={{ fontWeight: 700 }}>{formatoMXN(p.debes)}</span></div>
      {p.liquidas.length > 0 && <div style={{ display: 'block', marginTop: 4, color: 'var(--ink-2)' }}>Liquidas: {p.liquidas.join(', ')}</div>}
    </div>
  );
}

export function GraficaSalida({ plan, compacta = false }: { plan: PlanSalida; compacta?: boolean }) {
  const [tabla, setTabla] = useState(false);
  const datos = puntosSalida(plan);
  if (datos.length < 2) return null;
  const hoy = datos[0].debes;
  const fin = plan.fechaLibre;
  const n = datos.length - 1;
  // Marca de cada liquidación: un punto con anillo del color de la superficie.
  const Marca = (props: { cx?: number; cy?: number; payload?: Punto }) =>
    props.payload?.liquidas.length ? <circle cx={props.cx} cy={props.cy} r={5} fill="var(--brand)" stroke="var(--surface)" strokeWidth={2} /> : <g />;
  return (
    <section className="card" aria-labelledby="t-graf-salida" data-testid="grafica-salida">
      <div className="card-head" style={{ marginBottom: 8 }}>
        {compacta ? (
          <span className="small muted" id="t-graf-salida">Cada punto es una deuda que terminas.</span>
        ) : (
          <div className="card-title">
            <span className="icon-badge brand"><TrendingDown size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="t-graf-salida">Así baja lo que debes</h2>
              <p className="desc desc-dato">Hoy debes <b>{formatoMXN(hoy)}</b>{fin ? <>; con tu plan llegas a <b>$0</b> en {nombreMes(fin)}</> : null}. Cada punto es una deuda que terminas.</p>
            </div>
          </div>
        )}
        <button className="btn ghost sm" onClick={() => setTabla(!tabla)} data-testid="salida-ver-tabla">{tabla ? <ChartLine size={15} aria-hidden="true" /> : <Table2 size={15} aria-hidden="true" />}{tabla ? 'Ver gráfica' : 'Ver tabla'}</button>
      </div>
      {!tabla ? (
        <div className="chart chart-salida" role="img" aria-label={`Hoy debes ${formatoMXN(hoy)}. ${fin ? `Llegas a cero en ${nombreMes(fin)}.` : 'Con este pago no llegas a cero.'} ${plan.porDeuda.filter((d) => d.fecha).map((d) => `${d.nombre}: ${nombreMes(d.fecha!)}`).join('. ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={datos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="i" type="number" domain={[0, n]} tickFormatter={(i: number) => (i === 0 ? 'Hoy' : corto(datos[Math.round(i)]?.mes ?? datos[n].mes))} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} minTickGap={18} allowDecimals={false} />
              <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={56} />
              <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} />
              <Area type="linear" dataKey="debes" stroke="var(--brand)" strokeWidth={2} fill="var(--brand)" fillOpacity={0.1} dot={<Marca />} activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2, fill: 'var(--brand)' }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
          <table data-testid="salida-tabla">
            <thead><tr><th>Mes</th><th className="r">Debes</th><th>Terminas</th></tr></thead>
            <tbody>
              {datos.map((p) => <tr key={p.i}><td>{p.i === 0 ? 'Hoy' : mayuscula(nombreMes(p.mes))}</td><td className="r num">{formatoMXN(p.debes)}</td><td>{p.liquidas.join(', ') || '—'}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
