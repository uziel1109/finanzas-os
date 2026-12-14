// Libertad financiera: tu número (el capital que te paga un ingreso cada mes sin acabarse), cuánto tardas en
// juntarlo, la tabla de interés compuesto y si ya estás listo para invertir. Todo en pesos de hoy.
import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Ban, CalendarClock, ChartLine, CircleCheck, Compass, Flag, Repeat, Scale, SlidersHorizontal, Sunrise, Table2, TrendingUp, Workflow } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto, pesos, type Centavos } from '@shared/dinero';
import { mesesEntre, nombreMes, sumarMeses } from '@shared/fechas';
import { rendimientoReal } from '@shared/inversion';
import { calcularPatrimonio } from '@shared/patrimonio';
import { acumular, APORTACIONES, capitalParaIngreso, celdaInteres, HORIZONTES_ANOS, mesesParaCapital, METAS_INGRESO, RETIROS, TASAS_NOMINALES, type EscenarioRetiro } from '@shared/libertad';
import type { Ir } from '../App';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { usePlanSalida } from '../deudas/comun';
import { Encabezado, PideDiagnostico, mayuscula } from '../components/Comun';
import { Cifras, Dato, Seccion } from '../components/Seccion';
import { CampoAdornado } from '../components/Campos';
import { Etiqueta } from '../components/Etiqueta';
import { Medidor } from '../components/Visual';
import { ejeMXN, tipGrafica } from '../components/Grafica';

const CLAVE = 'finanzasos-libertad';
const AUMENTOS = [0, 0.03, 0.05, 0.1] as const;
const NOMBRE_RETIRO: Record<EscenarioRetiro, string> = { conservador: 'Conservador', moderado: 'Moderado', agresivo: 'Agresivo' };

interface Ajustes {
  /** Ingreso pasivo que quieres al mes (centavos); null = tu ingreso de hoy. */
  meta: Centavos | null;
  aportacion: string;
  tasa: number;
  aumento: number;
  retiro: EscenarioRetiro;
  /** Empezar a aportar hasta terminar tus deudas. */
  esperar: boolean;
}

function leerAjustes(): Partial<Ajustes> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Ajustes>;
  } catch {
    return {};
  }
}

const redondear100 = (c: Centavos) => Math.round(c / 10_000) * 10_000;
const anos = (m: number) => {
  const a = m / 12;
  return a < 1 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${a.toLocaleString('es-MX', { maximumFractionDigits: a < 10 ? 1 : 0 })} años`;
};
const pct = (f: number) => `${Math.round(f * 100)} %`;

export function Libertad({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { dx, filas, saldos } = useDiagnostico();
  const { plan } = usePlanSalida();
  const inversiones = (useTabla('inversiones').filas ?? []).filter((i) => i.activo);

  const pagosDeuda = dx.indicadores.find((i) => i.id === 'deudaTotal')?.numerador ?? 0;
  const hayDeudas = plan.deudas.length > 0 && !!plan.fechaLibre;
  // Sugerencia: cuando termines tus deudas, lo que hoy les pagas se va a invertir; sin deudas, lo que te sobra.
  const sugerida = redondear100(Math.max(pesos(1000), hayDeudas ? plan.pagoMensual : Math.max(0, dx.superavit)));

  const [a, setA] = useState<Ajustes>(() => {
    const g = leerAjustes();
    return { meta: g.meta ?? null, aportacion: g.aportacion ?? String(sugerida / 100), tasa: g.tasa ?? 0.08, aumento: g.aumento ?? 0.05, retiro: g.retiro ?? 'moderado', esperar: g.esperar ?? true };
  });
  useEffect(() => localStorage.setItem(CLAVE, JSON.stringify(a)), [a]);
  const cambiar = (c: Partial<Ajustes>) => setA((x) => ({ ...x, ...c }));

  const metaMensual = a.meta ?? (dx.ingresoNeto > 0 ? redondear100(dx.ingresoNeto) : pesos(17500));
  const tasaRetiro = RETIROS[a.retiro];
  const numero = capitalParaIngreso(metaMensual, tasaRetiro);
  const aportacion = (() => {
    try {
      return Math.max(0, leerMonto(a.aportacion || '0') ?? 0);
    } catch {
      return 0;
    }
  })();
  const real = rendimientoReal(a.tasa, v.inflacion_anual);
  const aumentoReal = rendimientoReal(a.aumento, v.inflacion_anual);
  const invertido = inversiones.reduce((s, i) => s + i.valorActual, 0);
  const espera = a.esperar && hayDeudas ? Math.max(0, mesesEntre(dx.mes, plan.fechaLibre!) + 1) : 0;
  const entrada = { inicial: invertido, aportacion, tasaAnual: real, aumentoAnual: aumentoReal, espera };
  const meses = useMemo(() => mesesParaCapital(entrada, numero, 720), [invertido, aportacion, real, aumentoReal, espera, numero]);
  const avance = numero > 0 ? invertido / numero : 0;
  const teDaHoy = Math.round((invertido * tasaRetiro) / 12);

  const cab = <Encabezado icono={Sunrise} grupo="Tu camino" titulo="Libertad financiera" sub="Cuánto necesitas invertido para que tu dinero te pague cada mes, y cuánto tardas en juntarlo. Todo en pesos de hoy." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Con tu diagnóstico calculo tu número y desde cuándo puedes empezar." /></div>;

  return (
    <div className="page">
      {cab}
      <Cifras
        testid="lib-cifras"
        items={[
          { etiqueta: 'Tu número', valor: formatoMXN(numero, { sinCentavos: true }), pie: `para recibir ${formatoMXN(metaMensual, { sinCentavos: true })}/mes`, acento: true, testid: 'lib-numero' },
          { etiqueta: 'Tienes invertido', valor: formatoMXN(invertido, { sinCentavos: true }), pie: `${formatoPorcentaje(avance)} del camino`, testid: 'lib-invertido', extra: <Medidor valor={invertido} max={numero} etiqueta="Avance hacia tu número" /> },
          { etiqueta: 'Llegas en', valor: meses === null ? 'Más de 60 años' : anos(meses), pie: meses === null ? 'Sube tu aportación' : `${nombreMes(sumarMeses(dx.mes, meses))}`, testid: 'lib-llegas' },
          { etiqueta: 'Hoy te pagaría', valor: `${formatoMXN(teDaHoy, { sinCentavos: true })}/mes`, pie: 'con lo invertido', testid: 'lib-hoy' },
        ]}
      />

      <Seccion id="lib-plan" titulo="Tu plan" icono={SlidersHorizontal} abierta resumen={<Dato etiqueta="Aportas" valor={`${formatoMXN(aportacion, { sinCentavos: true })}/mes`} />}>
        <div className="stack lib-ajustes" style={{ gap: 14 }}>
          <div className="field">
            <span className="label">Quiero recibir al mes</span>
            <div className="seg sm" role="group" aria-label="Ingreso al mes" style={{ flexWrap: 'wrap' }}>
              {dx.ingresoNeto > 0 && <button aria-pressed={a.meta === null} onClick={() => cambiar({ meta: null })} data-testid="lib-meta-ingreso">Lo que ganas hoy</button>}
              {METAS_INGRESO.map((m) => <button key={m} aria-pressed={a.meta === pesos(m)} onClick={() => cambiar({ meta: pesos(m) })} data-testid={`lib-meta-${m}`}>{ejeMXN(pesos(m))}</button>)}
            </div>
          </div>
          <div className="grid2" style={{ gap: 12 }}>
            <label className="field">
              <span className="label">Aporto al mes</span>
              <CampoAdornado pre="$" value={a.aportacion} onChange={(e) => cambiar({ aportacion: e.target.value })} data-testid="lib-aportacion" />
              <span className="hint">{hayDeudas ? `Sugerido: lo que hoy pagas de deudas (${formatoMXN(plan.pagoMensual, { sinCentavos: true })}).` : 'Sugerido: lo que te sobra al mes.'}</span>
            </label>
            {hayDeudas && (
              <div className="field">
                <span className="label">Empiezo</span>
                <div className="seg sm" role="group" aria-label="Cuándo empiezas">
                  <button aria-pressed={a.esperar} onClick={() => cambiar({ esperar: true })} data-testid="lib-esperar">Al terminar deudas</button>
                  <button aria-pressed={!a.esperar} onClick={() => cambiar({ esperar: false })} data-testid="lib-hoy-empiezo">Hoy</button>
                </div>
                {a.esperar && <span className="hint">{mayuscula(nombreMes(sumarMeses(plan.fechaLibre!, 1)))}.</span>}
              </div>
            )}
          </div>
          <div className="field">
            <span className="label">Rendimiento al año (ya sin comisiones ni impuestos)</span>
            <div className="seg sm" role="group" aria-label="Rendimiento" style={{ flexWrap: 'wrap' }}>
              {TASAS_NOMINALES.map((t) => <button key={t} aria-pressed={a.tasa === t} onClick={() => cambiar({ tasa: t })} data-testid={`lib-tasa-${Math.round(t * 100)}`}>{pct(t)}</button>)}
            </div>
            <span className="hint">≈ {formatoPorcentaje(real)} real, con inflación de {formatoPorcentaje(v.inflacion_anual)}.</span>
          </div>
          <div className="grid2" style={{ gap: 12 }}>
            <div className="field">
              <span className="label">Subo mi aportación cada año</span>
              <div className="seg sm" role="group" aria-label="Aumento anual">
                {AUMENTOS.map((x) => <button key={x} aria-pressed={a.aumento === x} onClick={() => cambiar({ aumento: x })} data-testid={`lib-aumento-${Math.round(x * 100)}`}>{x === 0 ? 'No' : pct(x)}</button>)}
              </div>
            </div>
            <div className="field">
              <span className="label">Retiro al año</span>
              <div className="seg sm" role="group" aria-label="Retiro">
                {(Object.keys(RETIROS) as EscenarioRetiro[]).map((r) => <button key={r} aria-pressed={a.retiro === r} onClick={() => cambiar({ retiro: r })} data-testid={`lib-retiro-${r}`}>{pct(RETIROS[r])}</button>)}
              </div>
              <span className="hint">Lo que sacas sin que se acabe. 4 % es lo usual; 3 % es más seguro.</span>
            </div>
          </div>
        </div>
      </Seccion>

      <Crecimiento entrada={entrada} numero={numero} meses={meses} retiro={tasaRetiro} mes={dx.mes} tasa={a.tasa} inflacion={v.inflacion_anual} />

      <Seccion id="lib-metas" titulo="Cuánto necesitas" icono={Flag} resumen={<Dato etiqueta={`${formatoMXN(metaMensual, { sinCentavos: true })}/mes`} valor={ejeMXN(numero)} acento />}>
        <p className="small muted" style={{ marginBottom: 10 }}>Capital que te paga cada mes sin acabarse. A menor retiro, más capital y más seguro.</p>
        <div className="table-wrap">
          <table className="lib-tabla" data-testid="lib-tabla-metas">
            <thead>
              <tr><th>Al mes</th><th className="r">Llegas en</th>{(Object.keys(RETIROS) as EscenarioRetiro[]).map((r) => <th key={r} className={`r${r === a.retiro ? ' sel' : ''}`}><span className="lib-txt">{NOMBRE_RETIRO[r]} </span>{pct(RETIROS[r])}</th>)}</tr>
            </thead>
            <tbody>
              {[...new Set([...METAS_INGRESO.map((m) => pesos(m)), metaMensual])].sort((x, y) => x - y).map((m) => {
                const n = mesesParaCapital(entrada, capitalParaIngreso(m, tasaRetiro), 720);
                return (
                  <tr key={m} className={m === metaMensual ? 'sel' : ''}>
                    <td className="num">{formatoMXN(m, { sinCentavos: true })}</td>
                    <td className="r num">{n === null ? '60+ años' : anos(n)}</td>
                    {(Object.keys(RETIROS) as EscenarioRetiro[]).map((r) => <td key={r} className={`r num${r === a.retiro ? ' sel' : ''}`}>{ejeMXN(capitalParaIngreso(m, RETIROS[r]))}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: 10 }}><Etiqueta tipo="CALCULO" formula="Capital = ingreso al mes × 12 ÷ retiro al año. 'Llegas en' usa tu plan de arriba." supuestos={['Retiro sostenible: sacar 3 a 5 % al año del capital, ajustado por inflación.', 'No es una garantía: depende de los mercados.']} /></div>
      </Seccion>

      <TablaInteres aportacion={aportacion} tasa={a.tasa} inflacion={v.inflacion_anual} />

      <PuntoDePartida ir={ir} pagosDeuda={pagosDeuda} filas={filas} saldos={saldos} invertido={invertido} />

      <Seccion id="lib-sistema" titulo="Tu sistema" icono={Workflow} resumen={<Dato valor="6 reglas" />}>
        <ul className="lib-reglas" data-testid="lib-reglas">
          <li><CalendarClock size={18} aria-hidden="true" /><span><b>Automático.</b> Aporta el día que te pagan, antes de gastar.</span></li>
          <li><Repeat size={18} aria-hidden="true" /><span><b>Reinvierte todo.</b> Intereses y dividendos se quedan adentro: eso es el interés compuesto.</span></li>
          <li><TrendingUp size={18} aria-hidden="true" /><span><b>Cada aumento de sueldo,</b> sube tu aportación antes de subir tus gastos.</span></li>
          <li><CircleCheck size={18} aria-hidden="true" /><span><b>Cada deuda que liquidas,</b> su pago se va a invertir.</span></li>
          <li><Scale size={18} aria-hidden="true" /><span><b>Rebalancea una vez al año</b> para volver a tu mezcla.</span></li>
          <li><Ban size={18} aria-hidden="true" /><span><b>Sin trading ni promesas altas.</b> Revisa una vez al mes, no todos los días.</span></li>
        </ul>
        <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>
          <Etiqueta tipo="RECOMENDACION" formula="Reglas de inversión a largo plazo: aportar en automático, reinvertir, subir la aportación con el ingreso y rebalancear." />
          <button className="btn ghost sm" onClick={() => ir('inversiones')} data-testid="lib-ir-inversiones">Dónde invertir</button>
        </div>
      </Seccion>
    </div>
  );
}

function Crecimiento({ entrada, numero, meses, retiro, mes, tasa, inflacion }: { entrada: Parameters<typeof acumular>[0]; numero: Centavos; meses: number | null; retiro: number; mes: string; tasa: number; inflacion: number }) {
  const [tabla, setTabla] = useState(false);
  const total = Math.min(480, Math.max(120, Math.ceil(((meses ?? 360) + 24) / 12) * 12));
  const puntos = useMemo(() => acumular(entrada, total), [entrada.inicial, entrada.aportacion, entrada.tasaAnual, entrada.aumentoAnual, entrada.espera, total]);
  const datos = puntos.filter((p) => p.mes % 12 === 0).map((p) => ({ ano: p.mes / 12, capital: p.capital, aportado: p.aportado, paga: Math.round((p.capital * retiro) / 12) }));
  const fin = meses !== null ? puntos[Math.min(meses, puntos.length - 1)] : puntos.at(-1)!;
  const interes = Math.max(0, fin.capital - fin.aportado);
  const anoInicio = Number(mes.slice(0, 4));
  const Tip = tipGrafica(
    [
      { clave: 'capital', nombre: 'Tu capital', color: 'var(--brand)' },
      { clave: 'aportado', nombre: 'Lo que pusiste', color: 'var(--ink-3)', punteada: true },
      { clave: 'paga', nombre: 'Te pagaría al mes', color: 'transparent' },
    ],
    (l) => `Año ${l} · ${anoInicio + Number(l)}`,
  );
  return (
    <Seccion id="lib-crece" titulo="Cómo crece" icono={ChartLine} abierta resumen={<Dato etiqueta="El interés pone" valor={fin.capital > 0 ? pct(interes / fin.capital) : '0 %'} />}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div className="legend">
          <span><i className="swatch" style={{ background: 'var(--brand)' }} aria-hidden="true" />Tu capital</span>
          <span><i className="swatch" style={{ borderTop: '2px dashed var(--ink-3)', height: 0 }} aria-hidden="true" />Lo que pusiste</span>
          <span><i className="swatch" style={{ borderTop: '2px dotted var(--ink-2)', height: 0 }} aria-hidden="true" />Tu número</span>
        </div>
        <button className="btn ghost sm" onClick={() => setTabla(!tabla)} data-testid="lib-ver-tabla">{tabla ? <ChartLine size={15} aria-hidden="true" /> : <Table2 size={15} aria-hidden="true" />}{tabla ? 'Ver gráfica' : 'Ver tabla'}</button>
      </div>
      {!tabla ? (
        <div className="chart chart-salida" role="img" aria-label={`Tu capital llega a ${formatoMXN(fin.capital, { sinCentavos: true })}; pusiste ${formatoMXN(fin.aportado, { sinCentavos: true })} y el interés compuesto puso ${formatoMXN(interes, { sinCentavos: true })}.`} data-testid="lib-grafica">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={datos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="ano" type="number" domain={[0, total / 12]} tickFormatter={(x: number) => (x === 0 ? 'Hoy' : String(anoInicio + x))} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} minTickGap={18} allowDecimals={false} />
              <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={56} />
              <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} />
              <ReferenceLine y={numero} stroke="var(--ink-2)" strokeDasharray="2 4" ifOverflow="extendDomain" />
              <Area type="monotone" dataKey="capital" stroke="var(--brand)" strokeWidth={2} fill="var(--brand)" fillOpacity={0.1} isAnimationActive={false} />
              <Line type="monotone" dataKey="aportado" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
          <table data-testid="lib-tabla-anos">
            <thead><tr><th>Año</th><th className="r">Pusiste</th><th className="r">Tienes</th><th className="r">Te pagaría al mes</th></tr></thead>
            <tbody>{datos.map((d) => <tr key={d.ano}><td>{d.ano === 0 ? 'Hoy' : anoInicio + d.ano}</td><td className="r num">{formatoMXN(d.aportado, { sinCentavos: true })}</td><td className="r num">{formatoMXN(d.capital, { sinCentavos: true })}</td><td className="r num">{formatoMXN(d.paga, { sinCentavos: true })}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="lib-datos">
        <Dato etiqueta="Pones" valor={formatoMXN(fin.aportado, { sinCentavos: true })} />
        <Dato etiqueta="El interés pone" valor={formatoMXN(interes, { sinCentavos: true })} acento />
        <Dato etiqueta={meses !== null ? 'Llegas a' : `En ${total / 12} años`} valor={formatoMXN(fin.capital, { sinCentavos: true })} />
      </div>
      <div style={{ marginTop: 10 }}><Etiqueta tipo="ESTIMACION" formula="Mes a mes: interés del mes (tasa real ÷ 12) y luego tu aportación; cada año la aportación sube lo que elegiste." supuestos={[`Rendimiento constante de ${pct(tasa)} al año menos inflación de ${formatoPorcentaje(inflacion)}.`, 'En la vida real hay años malos y buenos; mira el simulador de inversión para ver rangos.', 'El pasado no garantiza el futuro.']} /></div>
    </Seccion>
  );
}

function TablaInteres({ aportacion, tasa, inflacion }: { aportacion: Centavos; tasa: number; inflacion: number }) {
  const [anosH, setAnos] = useState<number>(20);
  const filaCercana = APORTACIONES.reduce((m, x) => (Math.abs(pesos(x) - aportacion) < Math.abs(pesos(m) - aportacion) ? x : m), APORTACIONES[0]);
  const ref = celdaInteres(pesos(filaCercana), rendimientoReal(tasa, inflacion), anosH);
  return (
    <Seccion id="lib-interes" titulo="Tabla de interés compuesto" icono={TrendingUp} resumen={<Dato etiqueta={`${ejeMXN(pesos(filaCercana))} · ${anosH} años`} valor={ejeMXN(ref.capital)} />}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <span className="small muted">Aportación al mes × rendimiento al año. Abajo, cuánto pone el interés. En pesos de hoy.</span>
        <div className="seg sm" role="group" aria-label="Años">
          {HORIZONTES_ANOS.map((h) => <button key={h} aria-pressed={anosH === h} onClick={() => setAnos(h)} data-testid={`lib-anos-${h}`}>{h} años</button>)}
        </div>
      </div>
      <div className="table-wrap">
        <table className="lib-tabla lib-interes" data-testid="lib-tabla-interes">
          <thead><tr><th>Al mes</th>{TASAS_NOMINALES.map((t) => <th key={t} className={`r${t === tasa ? ' sel' : ''}`}>{pct(t)}<small>{formatoPorcentaje(rendimientoReal(t, inflacion))} real</small></th>)}</tr></thead>
          <tbody>
            {APORTACIONES.map((ap) => (
              <tr key={ap} className={ap === filaCercana ? 'sel' : ''}>
                <td className="num">{ejeMXN(pesos(ap))}</td>
                {TASAS_NOMINALES.map((t) => {
                  const c = celdaInteres(pesos(ap), rendimientoReal(t, inflacion), anosH);
                  return <td key={t} className={`r num${t === tasa ? ' sel' : ''}`}><b>{ejeMXN(c.capital)}</b><small>{pct(c.fraccionInteres)}<span className="lib-txt"> interés</span></small></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 10 }}>Con {ejeMXN(pesos(filaCercana))}/mes a {pct(tasa)} por {anosH} años pones {formatoMXN(ref.aportado, { sinCentavos: true })} y el interés pone {formatoMXN(ref.interes, { sinCentavos: true })}.</p>
    </Seccion>
  );
}

function PuntoDePartida({ ir, pagosDeuda, filas, saldos, invertido }: { ir: Ir; pagosDeuda: Centavos; filas: ReturnType<typeof useDiagnostico>['filas']; saldos: Map<string, Centavos>; invertido: Centavos }) {
  const { v } = useDatos();
  const { dx } = useDiagnostico();
  const p = calcularPatrimonio({
    cuentas: filas.cuentas.filter((c) => !c.archivada).map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldo: saldos.get(c.id) ?? 0, ambito: c.ambito })),
    inversiones: [{ nombre: 'Inversiones', valor: invertido, clase: 'inversion' }],
    deudas: filas.deudas.filter((d) => !d.liquidada && d.ambito === 'personal').map((d) => ({ acreedor: d.acreedor, saldo: d.saldo })),
  });
  const ingreso = dx.ingresoNeto;
  const sano = v.ind_deuda_total_sano;
  const fPagos = ingreso > 0 ? pagosDeuda / ingreso : null;
  const fAnual = ingreso > 0 ? dx.totalDeuda / (ingreso * 12) : null;
  const fActivos = p.activos > 0 ? p.pasivos / p.activos : null;
  const listo = dx.etapa.inversionDesbloqueada;
  const cara = [...dx.deudas].filter((d) => !d.totalero && d.saldo > 0).sort((x, y) => y.costo - x.costo)[0];
  const filasInd: { n: string; f: number | null; max: number; marca?: number; pie: string; testid: string }[] = [
    { n: 'Ingreso que va a deudas', f: fPagos, max: 0.6, marca: sano, pie: `Sano: hasta ${pct(sano)}`, testid: 'lib-ind-pagos' },
    { n: 'Deuda vs. ingreso del año', f: fAnual, max: 1, pie: 'Cuánto de un año de sueldo debes', testid: 'lib-ind-anual' },
    { n: 'Deuda vs. lo que tienes', f: fActivos, max: 1.5, marca: 1, pie: 'Arriba de 100 % debes más de lo que tienes', testid: 'lib-ind-activos' },
  ];
  return (
    <Seccion id="lib-partida" titulo="Tu punto de partida" icono={Compass} resumen={<span className={`chip ${listo ? 'ok' : 'warn'}`} data-testid="lib-listo">{listo ? 'Listo para invertir' : 'Primero tus deudas'}</span>}>
      <div className="lib-ind">
        {filasInd.map((x) => (
          <div key={x.n} className="lib-ind-fila" data-testid={x.testid}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><span>{x.n}</span><b className="num">{x.f === null ? '—' : formatoPorcentaje(x.f, 0)}</b></div>
            <Medidor valor={Math.min(x.f ?? 0, x.max)} max={x.max} etiqueta={x.n} css={x.f !== null && x.marca !== undefined && x.f > x.marca ? 'var(--warn)' : undefined} marcas={x.marca !== undefined ? [x.marca] : undefined} />
            <span className="small muted">{x.pie}</span>
          </div>
        ))}
      </div>
      {listo ? (
        <div className="notice ok" style={{ marginTop: 14 }}>
          <CircleCheck size={18} aria-hidden="true" color="var(--ok-ink)" />
          <p className="small">Ya puedes invertir: aporta cada mes y deja que el tiempo haga su parte. <button className="btn ghost sm" onClick={() => ir('inversiones')}>Dónde invertir</button></p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 10, marginTop: 14 }}>
          <ul className="checklist">
            {dx.etapa.requisitosSiguiente.map((r) => <li key={r.texto} className={r.cumple ? 'ok' : ''}><span className="check-ico" aria-hidden="true"><CircleCheck size={13} strokeWidth={3} /></span><span>{r.texto}</span></li>)}
          </ul>
          {cara && cara.costo > 0 && (
            <p className="small" data-testid="lib-deuda-cara">Tu deuda más cara ({cara.acreedor}) cuesta <b>{formatoPorcentaje(cara.costo, 0)}</b> al año. Ninguna inversión segura te paga eso: <b>liquidarla es tu mejor inversión.</b></p>
          )}
          <div><button className="btn primary sm" onClick={() => ir('deudas')} data-testid="lib-ir-deudas">Ver mi plan de deudas</button></div>
        </div>
      )}
    </Seccion>
  );
}
