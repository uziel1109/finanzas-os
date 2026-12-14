// Libertad financiera: tu escalera de micro-hitos (lo que gana tu dinero al mes: un café, una comida, un recibo…
// hasta tu sueldo y $100 mil), tu número (el capital que te paga un ingreso sin acabarse), cuánto tardas, la tabla de
// interés compuesto, la transición desde tus deudas (cuándo bajas al 30 %), tu constancia y lo que debes saber.
// Todo en pesos de hoy.
import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Ban, CalendarCheck, CalendarClock, ChartLine, CircleCheck, Compass, Flag, Footprints, Repeat, Scale, ShieldAlert, SlidersHorizontal, Sunrise, Table2, TrendingUp, Workflow } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto, pesos, sumar, type Centavos } from '@shared/dinero';
import { mesesEntre, nombreMes, sumarMeses, type Mes } from '@shared/fechas';
import { rendimientoReal } from '@shared/inversion';
import { calcularPatrimonio } from '@shared/patrimonio';
import { minimoEnMes } from '@shared/planDeudas';
import { rendimientoInstrumento } from '@shared/portafolio';
import {
  acumular, aportadoPorMes, APORTACIONES, capitalParaGanar, capitalParaIngreso, celdaInteres, ESCALONES, gananciaMensual, HITO_ESCALA, HORIZONTES_ANOS,
  mesBajoUmbral, METAS_INGRESO, rachaAportando, RETIROS, TASAS_NOMINALES, type EntradaAcumulacion, type Escalon, type EscenarioRetiro, type PuntoAcumulacion,
} from '@shared/libertad';
import type { Ir } from '../App';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { usePlanSalida } from '../deudas/comun';
import { Encabezado, PideDiagnostico, mayuscula } from '../components/Comun';
import { Cifras, Dato, Seccion } from '../components/Seccion';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { Etiqueta } from '../components/Etiqueta';
import { Medidor } from '../components/Visual';
import { ejeMXN, tipGrafica } from '../components/Grafica';

const CLAVE = 'finanzasos-libertad-2';
const AUMENTOS = [0, 0.03, 0.05, 0.1] as const;
const TASAS_ESCALERA = [0.08, 0.1, 0.12] as const;
const TOPE = 720;

interface Ajustes {
  /** Lo que quieres poder gastar al mes: null = tu sueldo de hoy; 'otra' = metaOtra. */
  meta: Centavos | null | 'otra';
  metaOtra: string;
  aportacion: string;
  tasa: number;
  aumento: number;
  retiro: EscenarioRetiro;
  inicio: 'hoy' | 'umbral';
  /** Al terminar tus deudas, lo que les pagabas se suma a tu aportación. */
  sumarDeudas: boolean;
}

function leerAjustes(): Partial<Ajustes> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Ajustes>;
  } catch {
    return {};
  }
}

const leer = (t: string) => {
  try {
    return Math.max(0, leerMonto(t || '0') ?? 0);
  } catch {
    return 0;
  }
};
const redondear100 = (c: Centavos) => Math.round(c / 10_000) * 10_000;
const sinCts = (c: Centavos) => formatoMXN(c, { sinCentavos: true });
const anos = (m: number) => {
  const a = m / 12;
  return a < 1 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${a.toLocaleString('es-MX', { maximumFractionDigits: a < 10 ? 1 : 0 })} años`;
};
const pct = (f: number) => `${Math.round(f * 100)} %`;
const mesesHasta = (puntos: PuntoAcumulacion[], capital: Centavos) => puntos.find((p) => p.capital >= capital)?.mes ?? null;

interface Peldano extends Escalon {
  hito?: 1 | 2;
}

export function Libertad({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { dx, filas, saldos } = useDiagnostico();
  const { plan } = usePlanSalida();
  const inversiones = (useTabla('inversiones').filas ?? []).filter((i) => i.activo);
  const instrumentos = useTabla('instrumentos').filas ?? [];
  const aportes = useTabla('aportaciones').filas ?? [];

  const [a, setA] = useState<Ajustes>(() => {
    const g = leerAjustes();
    return { meta: g.meta ?? null, metaOtra: g.metaOtra ?? '', aportacion: g.aportacion ?? '1000', tasa: g.tasa ?? 0.08, aumento: g.aumento ?? 0.05, retiro: g.retiro ?? 'moderado', inicio: g.inicio ?? 'umbral', sumarDeudas: g.sumarDeudas ?? true };
  });
  useEffect(() => localStorage.setItem(CLAVE, JSON.stringify(a)), [a]);
  const cambiar = (c: Partial<Ajustes>) => setA((x) => ({ ...x, ...c }));

  // ---------- Tu dinero hoy ----------
  const invertido = sumar(inversiones.map((i) => i.valorActual));
  const tasaDe = (id: string | null) => {
    const i = instrumentos.find((x) => x.id === id);
    return i ? rendimientoInstrumento(i, v).netoNominal : a.tasa;
  };
  const tasaHoy = invertido > 0 ? inversiones.reduce((s, i) => s + i.valorActual * tasaDe(i.instrumentoId), 0) / invertido : a.tasa;
  const ganaHoy = gananciaMensual(invertido, tasaHoy);
  const sueldo = dx.ingresoNeto > 0 ? redondear100(dx.ingresoNeto) : 0;

  // ---------- De deudas a inversión: pagos obligatorios mes a mes con tu plan ----------
  const pagosDeuda = dx.indicadores.find((i) => i.id === 'deudaTotal')?.numerador ?? 0;
  const hayDeudas = plan.deudas.length > 0 && !!plan.fechaLibre;
  const pagosPorMes = useMemo(() => {
    const otros = Math.max(0, pagosDeuda - sumar(plan.deudas.map((d) => minimoEnMes(d, 1))));
    const liq = new Map(plan.porDeuda.map((d) => [d.id, d.mesLiquidacion]));
    const n = plan.fechaLibre ? mesesEntre(plan.inicio, plan.fechaLibre) + 2 : 120;
    return Array.from({ length: Math.max(1, n) }, (_, i) => otros + sumar(plan.deudas.filter((d) => { const l = liq.get(d.id); return l == null || i + 1 <= l; }).map((d) => minimoEnMes(d, i + 1))));
  }, [plan, pagosDeuda]);
  const kUmbral = mesBajoUmbral(pagosPorMes, dx.ingresoNeto, v.ind_deuda_total_sano);
  const mesUmbral: Mes | null = kUmbral ? sumarMeses(plan.inicio, kUmbral - 1) : null;
  // Ya estás en el umbral si hoy tus pagos de deuda son a lo más el 30 % (o tu plan llega ahí este mes).
  const yaEnUmbral = (dx.ingresoNeto > 0 && pagosDeuda <= dx.ingresoNeto * v.ind_deuda_total_sano) || kUmbral === 1 || (!!mesUmbral && mesesEntre(dx.mes, mesUmbral) <= 0);
  const puedeEsperar = hayDeudas && !!mesUmbral && !yaEnUmbral;
  const mesSinDeudas: Mes | null = hayDeudas ? sumarMeses(plan.fechaLibre!, 1) : null;

  // ---------- Proyección (pesos de hoy) ----------
  const metaMensual = a.meta === 'otra' ? leer(a.metaOtra) : (a.meta ?? sueldo) || pesos(15000);
  const tasaRetiro = RETIROS[a.retiro];
  const numero = metaMensual > 0 ? capitalParaIngreso(metaMensual, tasaRetiro) : 0;
  const aportacion = leer(a.aportacion);
  const real = rendimientoReal(a.tasa, v.inflacion_anual);
  const aumentoReal = rendimientoReal(a.aumento, v.inflacion_anual);
  const espera = a.inicio === 'umbral' && puedeEsperar ? mesesEntre(dx.mes, mesUmbral!) : 0;
  const mesExtra = a.sumarDeudas && hayDeudas ? Math.max(1, mesesEntre(dx.mes, mesSinDeudas!)) : null;
  const puntos = useMemo(() => {
    const entrada: EntradaAcumulacion = { inicial: invertido, aportacion, tasaAnual: real, aumentoAnual: aumentoReal, espera, extras: mesExtra ? [{ mes: mesExtra, monto: plan.pagoMensual }] : [] };
    return acumular(entrada, TOPE);
  }, [invertido, aportacion, real, aumentoReal, espera, mesExtra, plan.pagoMensual]);
  const meses = numero > 0 ? mesesHasta(puntos, numero) : null;

  // ---------- Escalera ----------
  const peldanos: Peldano[] = [
    ...ESCALONES,
    ...(sueldo > 0 ? [{ id: 'sueldo', nombre: 'Hito 1: tu sueldo', mensual: sueldo, hito: 1 as const }] : []),
    { id: 'escala', nombre: 'Hito 2: $100,000 al mes', mensual: HITO_ESCALA, hito: 2 as const },
  ].sort((x, y) => x.mensual - y.mensual);
  const siguiente = peldanos.find((p) => ganaHoy < p.mensual) ?? null;
  const capSiguiente = siguiente ? capitalParaGanar(siguiente.mensual, a.tasa) : 0;
  const mesSiguiente = siguiente ? mesesHasta(puntos, capSiguiente) : null;

  const cab = <Encabezado icono={Sunrise} grupo="Tu camino" titulo="Libertad financiera" sub="Paso a paso: primero tu dinero gana un café al mes, luego una comida, un recibo… hasta tu sueldo. Todo en pesos de hoy." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Con tu diagnóstico calculo tu escalera y desde cuándo puedes empezar." /></div>;

  return (
    <div className="page">
      {cab}
      <Cifras
        testid="lib-cifras"
        items={[
          siguiente
            ? { etiqueta: 'Siguiente escalón', valor: `${sinCts(siguiente.mensual)}/mes`, pie: `${siguiente.nombre} · ${mesSiguiente === null ? 'sube tu aportación' : mesSiguiente === 0 ? 'ya casi' : mayuscula(nombreMes(sumarMeses(dx.mes, mesSiguiente)))}`, acento: true, testid: 'lib-siguiente', extra: <Medidor valor={invertido} max={capSiguiente} etiqueta="Avance al siguiente escalón" /> }
            : { etiqueta: 'Siguiente escalón', valor: 'Todos', pie: 'Llegaste a la cima', acento: true, testid: 'lib-siguiente' },
          { etiqueta: 'Tu dinero gana', valor: `${formatoMXN(ganaHoy, { sinCentavos: ganaHoy >= pesos(100) })}/mes`, pie: `con ${sinCts(invertido)} invertido`, testid: 'lib-gana' },
          { etiqueta: 'Tu número', valor: sinCts(numero), pie: `para vivir con ${sinCts(metaMensual)}/mes`, testid: 'lib-numero' },
          { etiqueta: 'Vives de ello en', valor: meses === null ? '60+ años' : anos(meses), pie: meses === null ? 'Sube tu aportación' : mayuscula(nombreMes(sumarMeses(dx.mes, meses))), testid: 'lib-llegas' },
        ]}
      />

      <Seccion id="lib-escalera" titulo="Tu escalera" icono={Footprints} abierta resumen={<Dato etiqueta="Subiste" valor={`${peldanos.filter((p) => ganaHoy >= p.mensual).length} de ${peldanos.length}`} acento />}>
        <p className="small muted" style={{ marginBottom: 10 }}>Lo que gana tu dinero al mes a {pct(a.tasa)}, reinvirtiendo todo. Cada escalón es una victoria.</p>
        <ol className="lib-escalera" data-testid="lib-escalera">
          {peldanos.map((p) => {
            const cap = capitalParaGanar(p.mensual, a.tasa);
            const listo = ganaHoy >= p.mensual;
            const esSig = p === siguiente;
            const m = listo ? 0 : mesesHasta(puntos, cap);
            return (
              <li key={p.id} className={`${listo ? 'ok' : ''}${esSig ? ' sig' : ''}${p.hito ? ' hito' : ''}`} data-testid={`escalon-${p.id}`}>
                <span className="lib-esc-ico" aria-hidden="true">{listo ? <CircleCheck size={16} strokeWidth={2.5} /> : p.hito ? <Flag size={15} /> : null}</span>
                <span className="lib-esc-txt">
                  <b>{p.nombre}</b>
                  <span>{sinCts(p.mensual)} al mes · necesitas {ejeMXN(cap)}{p.hito ? ` (para vivir de ello: ${ejeMXN(capitalParaIngreso(p.mensual, tasaRetiro))})` : ''}</span>
                  {esSig && <Medidor valor={invertido} max={cap} etiqueta={`Avance a ${p.nombre}`} />}
                </span>
                <span className={`chip ${listo ? 'ok' : esSig ? 'brand' : ''}`}>{listo ? 'Lo lograste' : esSig ? `Faltan ${ejeMXN(Math.max(0, cap - invertido))}` : m === null ? '60+ años' : mayuscula(nombreMes(sumarMeses(dx.mes, m)))}</span>
              </li>
            );
          })}
        </ol>
      </Seccion>

      <Seccion id="lib-plan" titulo="Tu plan" icono={SlidersHorizontal} abierta resumen={<Dato etiqueta="Empiezas con" valor={`${sinCts(aportacion)}/mes`} />}>
        <div className="stack lib-ajustes" style={{ gap: 14 }}>
          <div className="grid2" style={{ gap: 12 }}>
            <label className="field">
              <span className="label">Para empezar, aporto al mes</span>
              <CampoAdornado pre="$" value={a.aportacion} onChange={(e) => cambiar({ aportacion: e.target.value })} data-testid="lib-aportacion" />
              <span className="hint">Empieza con poco: lo importante es no fallar ningún mes.</span>
            </label>
            {puedeEsperar && (
              <div className="field">
                <span className="label">Empiezo</span>
                <div className="seg sm" role="group" aria-label="Cuándo empiezas">
                  <button aria-pressed={a.inicio === 'umbral'} onClick={() => cambiar({ inicio: 'umbral' })} data-testid="lib-inicio-umbral">Al bajar a {pct(v.ind_deuda_total_sano)}</button>
                  <button aria-pressed={a.inicio === 'hoy'} onClick={() => cambiar({ inicio: 'hoy' })} data-testid="lib-inicio-hoy">Hoy</button>
                </div>
                <span className="hint">Tus pagos de deuda bajan a {pct(v.ind_deuda_total_sano)} de tu ingreso en {nombreMes(mesUmbral!)}.</span>
              </div>
            )}
          </div>
          {hayDeudas && (
            <div className="field">
              <Interruptor activo={a.sumarDeudas} cambiar={(x) => cambiar({ sumarDeudas: x })} texto={`Al terminar mis deudas, sumo lo que les pagaba (${sinCts(plan.pagoMensual)}/mes)`} testid="lib-sumar-deudas" />
              <span className="hint">Desde {nombreMes(mesSinDeudas!)}: mismo dinero, otro destino.</span>
            </div>
          )}
          <div className="field">
            <span className="label">Quiero vivir de mis inversiones con, al mes</span>
            <div className="seg sm" role="group" aria-label="Ingreso al mes" style={{ flexWrap: 'wrap' }}>
              {sueldo > 0 && <button aria-pressed={a.meta === null} onClick={() => cambiar({ meta: null })} data-testid="lib-meta-sueldo">Mi sueldo</button>}
              {METAS_INGRESO.map((m) => <button key={m} aria-pressed={a.meta === pesos(m)} onClick={() => cambiar({ meta: pesos(m) })} data-testid={`lib-meta-${m}`}>{ejeMXN(pesos(m))}</button>)}
              <button aria-pressed={a.meta === 'otra'} onClick={() => cambiar({ meta: 'otra' })} data-testid="lib-meta-otra">Otra</button>
            </div>
            {a.meta === 'otra' && <CampoAdornado pre="$" value={a.metaOtra} onChange={(e) => cambiar({ metaOtra: e.target.value })} placeholder="¿Cuánto al mes?" data-testid="lib-meta-otra-monto" />}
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
              <span className="label">Para vivir de ello, saco al año</span>
              <div className="seg sm" role="group" aria-label="Retiro">
                {(Object.keys(RETIROS) as EscenarioRetiro[]).map((r) => <button key={r} aria-pressed={a.retiro === r} onClick={() => cambiar({ retiro: r })} data-testid={`lib-retiro-${r}`}>{pct(RETIROS[r])}</button>)}
              </div>
              <span className="hint">Lo que sacas sin que se acabe. 4 % es lo usual; 3 % es más seguro.</span>
            </div>
          </div>
        </div>
      </Seccion>

      <Crecimiento puntos={puntos} numero={numero} meses={meses} retiro={tasaRetiro} mes={dx.mes} tasa={a.tasa} inflacion={v.inflacion_anual} />

      <Seccion id="lib-metas" titulo="Cuánto necesitas" icono={Flag} resumen={<Dato etiqueta="Tu sueldo a 10 %" valor={sueldo > 0 ? ejeMXN(capitalParaGanar(sueldo, 0.1)) : '—'} />}>
        <p className="small muted" style={{ marginBottom: 10 }}>Capital para que tu dinero gane cada escalón al mes, según lo que rinda al año.</p>
        <div className="table-wrap">
          <table className="lib-tabla" data-testid="lib-tabla-metas">
            <thead>
              <tr><th>Al mes</th>{TASAS_ESCALERA.map((t) => <th key={t} className={`r${t === a.tasa ? ' sel' : ''}`}>{pct(t)}</th>)}<th className="r">Vivir de ello<small>{pct(tasaRetiro)} real</small></th></tr>
            </thead>
            <tbody>
              {peldanos.map((p) => (
                <tr key={p.id} className={p.hito ? 'sel' : ''}>
                  <td className="num"><span className="lib-txt">{p.hito ? `Hito ${p.hito} · ` : ''}</span>{sinCts(p.mensual)}</td>
                  {TASAS_ESCALERA.map((t) => <td key={t} className={`r num${t === a.tasa ? ' sel' : ''}`}>{ejeMXN(capitalParaGanar(p.mensual, t))}</td>)}
                  <td className="r num">{ejeMXN(capitalParaIngreso(p.mensual, tasaRetiro))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small" style={{ marginTop: 10 }} data-testid="lib-gana-vs-vivir">Ojo: <b>que tu dinero gane tu sueldo no es lo mismo que vivir de él.</b> Si te gastas todo lo que gana, la inflación se come tu capital; para que dure, gasta solo {pct(tasaRetiro)} al año.</p>
        <div style={{ marginTop: 10 }}><Etiqueta tipo="CALCULO" formula="Capital para ganar = al mes × 12 ÷ rendimiento al año. Para vivir de ello = al mes × 12 ÷ retiro." supuestos={['Rendimiento constante, ya sin comisiones ni impuestos.', 'Retiro sostenible: sacar 3 a 5 % al año, ajustado por inflación.']} /></div>
      </Seccion>

      <TablaInteres aportacion={aportacion} tasa={a.tasa} inflacion={v.inflacion_anual} />

      <PuntoDePartida ir={ir} pagosDeuda={pagosDeuda} filas={filas} saldos={saldos} invertido={invertido} mesUmbral={mesUmbral} yaEnUmbral={yaEnUmbral} mesSinDeudas={mesSinDeudas} hayDeudas={hayDeudas} />

      <Constancia ir={ir} aportes={aportes} mes={dx.mes} invertido={invertido} />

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

      <Seccion id="lib-realismo" titulo="Lo que debes saber" icono={ShieldAlert} resumen={<Dato valor="Realismo" />}>
        <ul className="lib-reglas" data-testid="lib-realismo">
          <li><ChartLine size={18} aria-hidden="true" /><span><b>Los rendimientos varían.</b> Hay años negativos; aquí ves un promedio. <button className="link-btn" onClick={() => ir('simInversion')}>Ver rangos posibles</button></span></li>
          <li><TrendingUp size={18} aria-hidden="true" /><span><b>Inflación.</b> Todo está en pesos de hoy ({formatoPorcentaje(v.inflacion_anual)} al año). Si algo rinde menos que eso, en realidad pierdes.</span></li>
          <li><Scale size={18} aria-hidden="true" /><span><b>Impuestos y comisiones.</b> Usa el rendimiento después de ISR y comisiones; los intereses tienen retención de {formatoPorcentaje(v.isr_retencion_intereses, 2)} al año sobre el capital.</span></li>
          <li><CalendarCheck size={18} aria-hidden="true" /><span><b>Liquidez.</b> Tu colchón va aparte, donde lo saques el mismo día. No metas a plazo lo que podrías necesitar.</span></li>
          <li><ShieldAlert size={18} aria-hidden="true" /><span><b>Solo instituciones reguladas.</b> Búscalas en el registro de la CONDUSEF (SIPRES) y desconfía de rendimientos "garantizados" altos.</span></li>
        </ul>
        <p className="small muted" style={{ marginTop: 10 }}>Es una guía con tus números, no asesoría financiera personalizada.</p>
      </Seccion>
    </div>
  );
}

function Crecimiento({ puntos, numero, meses, retiro, mes, tasa, inflacion }: { puntos: PuntoAcumulacion[]; numero: Centavos; meses: number | null; retiro: number; mes: string; tasa: number; inflacion: number }) {
  const [tabla, setTabla] = useState(false);
  const total = Math.min(480, Math.max(120, Math.ceil(((meses ?? 360) + 24) / 12) * 12));
  const datos = puntos.filter((p) => p.mes <= total && p.mes % 12 === 0).map((p) => ({ ano: p.mes / 12, capital: p.capital, aportado: p.aportado, paga: Math.round((p.capital * retiro) / 12) }));
  const fin = meses !== null ? puntos[meses] : puntos[total];
  const interes = Math.max(0, fin.capital - fin.aportado);
  const anoInicio = Number(mes.slice(0, 4));
  const Tip = tipGrafica(
    [
      { clave: 'capital', nombre: 'Tu capital', color: 'var(--brand)' },
      { clave: 'aportado', nombre: 'Lo que pusiste', color: 'var(--ink-3)', punteada: true },
      { clave: 'paga', nombre: 'Para gastar al mes', color: 'transparent' },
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
        <div className="chart chart-salida" role="img" aria-label={`Tu capital llega a ${sinCts(fin.capital)}; pusiste ${sinCts(fin.aportado)} y el interés compuesto puso ${sinCts(interes)}.`} data-testid="lib-grafica">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={datos} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="ano" type="number" domain={[0, total / 12]} tickFormatter={(x: number) => (x === 0 ? 'Hoy' : String(anoInicio + x))} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} minTickGap={18} allowDecimals={false} />
              <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={56} />
              <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} />
              {numero > 0 && <ReferenceLine y={numero} stroke="var(--ink-2)" strokeDasharray="2 4" ifOverflow="extendDomain" />}
              <Area type="monotone" dataKey="capital" stroke="var(--brand)" strokeWidth={2} fill="var(--brand)" fillOpacity={0.1} isAnimationActive={false} />
              <Line type="monotone" dataKey="aportado" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
          <table data-testid="lib-tabla-anos">
            <thead><tr><th>Año</th><th className="r">Pusiste</th><th className="r">Tienes</th><th className="r">Para gastar al mes</th></tr></thead>
            <tbody>{datos.map((d) => <tr key={d.ano}><td>{d.ano === 0 ? 'Hoy' : anoInicio + d.ano}</td><td className="r num">{sinCts(d.aportado)}</td><td className="r num">{sinCts(d.capital)}</td><td className="r num">{sinCts(d.paga)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="lib-datos">
        <Dato etiqueta="Pones" valor={sinCts(fin.aportado)} />
        <Dato etiqueta="El interés pone" valor={sinCts(interes)} acento />
        <Dato etiqueta={meses !== null ? 'Llegas a' : `En ${total / 12} años`} valor={sinCts(fin.capital)} />
      </div>
      <div style={{ marginTop: 10 }}><Etiqueta tipo="ESTIMACION" formula="Mes a mes: interés del mes (tasa real ÷ 12) y luego tu aportación; cada año la aportación sube lo que elegiste y, al terminar tus deudas, se suma lo que les pagabas." supuestos={[`Rendimiento constante de ${pct(tasa)} al año menos inflación de ${formatoPorcentaje(inflacion)}.`, 'En la vida real hay años malos y buenos; mira el simulador de inversión para ver rangos.', 'El pasado no garantiza el futuro.']} /></div>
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
      <p className="small muted" style={{ marginTop: 10 }}>Con {ejeMXN(pesos(filaCercana))}/mes a {pct(tasa)} por {anosH} años pones {sinCts(ref.aportado)} y el interés pone {sinCts(ref.interes)}.</p>
    </Seccion>
  );
}

function PuntoDePartida({ ir, pagosDeuda, filas, saldos, invertido, mesUmbral, yaEnUmbral, mesSinDeudas, hayDeudas }: { ir: Ir; pagosDeuda: Centavos; filas: ReturnType<typeof useDiagnostico>['filas']; saldos: Map<string, Centavos>; invertido: Centavos; mesUmbral: Mes | null; yaEnUmbral: boolean; mesSinDeudas: Mes | null; hayDeudas: boolean }) {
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
  const colchon = dx.indicadores.find((i) => i.id === 'colchon')?.valor ?? 0;
  const listo = dx.etapa.inversionDesbloqueada;
  const cara = [...dx.deudas].filter((d) => !d.totalero && d.saldo > 0).sort((x, y) => y.costo - x.costo)[0];
  const filasInd: { n: string; f: number | null; max: number; marca?: number; pie: string; testid: string }[] = [
    { n: 'Ingreso que va a deudas', f: fPagos, max: 0.6, marca: sano, pie: `Sano: hasta ${pct(sano)}`, testid: 'lib-ind-pagos' },
    { n: 'Deuda vs. ingreso del año', f: fAnual, max: 1, pie: 'Cuánto de un año de sueldo debes', testid: 'lib-ind-anual' },
    { n: 'Deuda vs. lo que tienes', f: fActivos, max: 1.5, marca: 1, pie: 'Arriba de 100 % debes más de lo que tienes', testid: 'lib-ind-activos' },
  ];
  const pasos: { texto: string; ok: boolean; cuando?: string }[] = [
    { texto: 'Colchón mínimo: 1 mes de gastos esenciales', ok: colchon >= 1 },
    { texto: `Pagos de deuda en ${pct(sano)} de tu ingreso o menos`, ok: yaEnUmbral || (fPagos !== null && fPagos <= sano), cuando: mesUmbral && !yaEnUmbral ? nombreMes(mesUmbral) : undefined },
    { texto: 'Empieza con poco y en automático', ok: invertido > 0 },
    ...(hayDeudas ? [{ texto: 'Sin deudas: lo que les pagabas se va a invertir', ok: false, cuando: mesSinDeudas ? nombreMes(mesSinDeudas) : undefined }] : []),
  ];
  return (
    <Seccion id="lib-partida" titulo="De deudas a inversión" icono={Compass} resumen={<span className={`chip ${listo ? 'ok' : 'warn'}`} data-testid="lib-listo">{listo ? 'Listo para invertir' : 'Primero tus deudas'}</span>}>
      <ol className="lib-ruta" data-testid="lib-ruta">
        {pasos.map((x, i) => (
          <li key={x.texto} className={x.ok ? 'ok' : ''}>
            <span className="lib-ruta-n" aria-hidden="true">{x.ok ? <CircleCheck size={15} strokeWidth={2.5} /> : i + 1}</span>
            <span>{x.texto}</span>
            {x.cuando && <span className="chip">{mayuscula(x.cuando)}</span>}
          </li>
        ))}
      </ol>
      <div className="lib-ind" style={{ marginTop: 14 }}>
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
          {cara && cara.costo > 0.15 && (
            <p className="small" data-testid="lib-deuda-cara">Tu deuda más cara ({cara.acreedor}) cuesta <b>{formatoPorcentaje(cara.costo, 0)}</b> al año. Ninguna inversión segura te paga eso: <b>liquidarla es tu mejor inversión.</b> Si al bajar a {pct(sano)} solo te quedan deudas baratas, ya puedes empezar a invertir.</p>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn primary sm" onClick={() => ir('deudas')} data-testid="lib-ir-deudas">Ver mi plan de deudas</button>
            <button className="btn ghost sm" onClick={() => ir('fondo')}>Mi colchón</button>
          </div>
        </div>
      )}
    </Seccion>
  );
}

function Constancia({ ir, aportes, mes, invertido }: { ir: Ir; aportes: readonly { fecha: string; monto: Centavos }[]; mes: Mes; invertido: Centavos }) {
  const racha = rachaAportando(aportes, mes);
  const ultimos = aportadoPorMes(aportes, mes, 12);
  const pusiste = sumar(aportes.map((x) => x.monto));
  const gano = invertido - pusiste;
  return (
    <Seccion id="lib-constancia" titulo="Tu constancia" icono={CalendarCheck} resumen={<Dato etiqueta="Racha" valor={`${racha} ${racha === 1 ? 'mes' : 'meses'}`} acento={racha > 0} />}>
      {aportes.length === 0 ? (
        <p className="small muted" data-testid="lib-constancia-vacia">Cuando empieces, registra cada aportación en Inversiones: aquí verás tu racha de meses seguidos y cuánto ha ganado tu dinero.</p>
      ) : (
        <div className="lib-datos" style={{ marginTop: 0 }} data-testid="lib-constancia">
          <Dato etiqueta="Meses seguidos" valor={String(racha)} acento />
          <Dato etiqueta="Pusiste" valor={sinCts(pusiste)} />
          <Dato etiqueta="Vale hoy" valor={sinCts(invertido)} />
          <Dato etiqueta={gano >= 0 ? 'Ganó' : 'Bajó'} valor={sinCts(Math.abs(gano))} />
        </div>
      )}
      <ol className="lib-habito" aria-label="Aportaciones de los últimos 12 meses">
        {ultimos.map((x) => (
          <li key={x.mes} className={x.monto > 0 ? 'ok' : ''} title={`${mayuscula(nombreMes(x.mes))}: ${x.monto > 0 ? sinCts(x.monto) : 'sin aportación'}`}>
            <i aria-hidden="true" />
            <span>{nombreMes(x.mes).slice(0, 3)}</span>
          </li>
        ))}
      </ol>
      <p className="small muted" style={{ marginTop: 10 }}>Cada mes: aporta, actualiza el valor de tus inversiones en el cierre y mira cuánto ganó. Celebra cada escalón.</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <button className="btn ghost sm" onClick={() => ir('inversiones')} data-testid="lib-registrar">Registrar aportación</button>
        <button className="btn ghost sm" onClick={() => ir('revision')}>Cierre del mes</button>
      </div>
    </Seccion>
  );
}
