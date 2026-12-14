import { useState } from 'react';
import { CalendarClock, CalendarDays, CircleCheck, CreditCard, ListChecks, Pencil, PiggyBank, Stethoscope, Wrench } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { evaluarNivelSano, type FotoMes } from '@shared/nivelSano';
import { nombreMes } from '@shared/fechas';
import type { Pagina } from '../App';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { Etiqueta } from '../components/Etiqueta';
import { SinDeudas } from '../components/Ilustraciones';
import { useGuardarPerfil, usePlanSalida } from '../deudas/comun';
import { TusDeudas } from '../deudas/TusDeudas';
import { Herramientas } from '../deudas/Herramientas';
import { Recordatorios } from '../deudas/Recordatorios';
import { Liquidadas, QueHacer } from '../deudas/QueHacer';
import { GraficaSalida } from '../deudas/GraficaSalida';

type Pestana = 'plan' | 'deudas' | 'herramientas' | 'recordatorios';
const PESTANAS: { id: Pestana; nombre: string; icono: typeof ListChecks }[] = [
  { id: 'plan', nombre: 'Tu plan', icono: ListChecks },
  { id: 'deudas', nombre: 'Tus deudas', icono: CreditCard },
  { id: 'herramientas', nombre: 'Herramientas', icono: Wrench },
  { id: 'recordatorios', nombre: 'Recordatorios', icono: CalendarDays },
];
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Deudas({ ir }: { ir: (p: Pagina, paso?: number | null) => void }) {
  const { perfil } = useDatos();
  const { dx } = useDiagnostico();
  const [pestana, setPestana] = useState<Pestana>('plan');
  const editar = () => ir('diagnostico', 4);

  const encabezado = (
    <header className="page-head">
      <div>
        <span className="eyebrow micro"><CreditCard size={14} aria-hidden="true" />Tu camino · Etapa 2</span>
        <h1>Plan de salida de deudas</h1>
        <p className="sub">Primero las que más cuestan. Cuando una se liquida, su pago pasa a la siguiente; al terminar, ese dinero va a tu fondo de emergencia y después a invertir.</p>
      </div>
      {perfil.diagnosticoCompleto && (
        <button className="btn" onClick={editar} data-testid="editar-deudas">
          <Pencil size={16} aria-hidden="true" />
          Editar deudas
        </button>
      )}
    </header>
  );

  if (!perfil.diagnosticoCompleto) {
    return (
      <div className="page">
        {encabezado}
        <section className="card" style={{ textAlign: 'center', padding: 40 }}>
          <SinDeudas size={130} />
          <h2 style={{ marginTop: 10 }}>Primero, tu diagnóstico</h2>
          <p className="muted" style={{ marginTop: 6 }}>Con tus deudas capturadas armamos tu plan con fechas.</p>
          <button className="btn primary" style={{ marginTop: 16 }} onClick={() => ir('diagnostico')}><Stethoscope size={17} aria-hidden="true" />Comenzar mi diagnóstico</button>
        </section>
      </div>
    );
  }
  if (dx.deudas.filter((d) => d.tipo !== 'hipotecario').length === 0) {
    return (
      <div className="page">
        {encabezado}
        <section className="card" style={{ textAlign: 'center', padding: 40 }} data-testid="sin-deudas">
          <SinDeudas size={130} />
          <h2 style={{ marginTop: 10 }}>Sin deudas de consumo</h2>
          <p className="muted" style={{ marginTop: 6 }}>Tu siguiente paso es el colchón y el fondo de emergencia.</p>
          <div style={{ textAlign: 'left', marginTop: 16 }}><Liquidadas /></div>
        </section>
      </div>
    );
  }

  return (
    <div className="page">
      {encabezado}
      <div className="seg tabs" role="tablist" aria-label="Secciones del plan">
        {PESTANAS.map((p) => (
          <button key={p.id} role="tab" aria-selected={pestana === p.id} aria-pressed={pestana === p.id} onClick={() => setPestana(p.id)} data-testid={`tab-deudas-${p.id}`}>
            <p.icono size={16} aria-hidden="true" />
            {p.nombre}
          </button>
        ))}
      </div>
      {pestana === 'plan' && (
        <>
          <GraficaPlan />
          <QueHacer ir={ir} />
          <TuPlan />
        </>
      )}
      {pestana === 'deudas' && <TusDeudas />}
      {pestana === 'herramientas' && <Herramientas />}
      {pestana === 'recordatorios' && <Recordatorios editar={editar} />}
    </div>
  );
}

function GraficaPlan() {
  const { plan } = usePlanSalida();
  return <GraficaSalida plan={plan} />;
}

function TuPlan() {
  const { perfil, v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const { plan, extra, setExtra, sobrante, esperar } = usePlanSalida();
  const guardar = useGuardarPerfil();
  const [texto, setTexto] = useState<string | null>(null);
  const e = plan.elegido;
  const max = Math.max(1_000_000, Math.ceil((sobrante * 2) / 50_000) * 50_000);
  const hayCaras = plan.porDeuda.some((d) => d.clase !== 'manejable');
  const fechaHero = hayCaras ? plan.fechaSinCaras : plan.fechaLibre;
  const fotos = [...filas.fotosMensuales.map((f) => f.foto as unknown as FotoMes).filter((f) => f?.mes && f.mes < dx.mes), dx.foto].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  const ns = evaluarNivelSano(fotos, v);
  const otra = perfil.estrategiaDeudas === 'avalancha' ? plan.bolaDeNieve : plan.avalancha;

  const cambiarExtra = (c: number) => {
    setExtra(c);
    guardar({ pagoExtraDeudas: c }, 500);
  };

  return (
    <>
      <section className={`result-hero${perfil.estrategiaDeudas === 'bolaDeNieve' ? ' blue' : ''}`} aria-labelledby="t-salida" aria-live="polite">
        <span className="micro">Con {perfil.estrategiaDeudas === 'avalancha' ? 'avalancha' : 'bola de nieve'} quedas {hayCaras ? 'libre de deudas caras' : 'libre de deudas'} en</span>
        <div className="big" id="t-salida" data-testid="salida-fecha">{fechaHero ? mayuscula(nombreMes(fechaHero)) : 'Nunca'}</div>
        <p className="lead">
          {fechaHero ? `Pagando ${formatoMXN(plan.pagoMensual)} al mes${esperar ? `, con el pago extra a partir de que juntes tu colchón (${dx.mesesParaColchon} ${dx.mesesParaColchon === 1 ? 'mes' : 'meses'})` : ''}.` : 'Con este pago los intereses crecen más rápido que lo que abonas. Sube el pago extra.'}
        </p>
        <div className="stats">
          <div className="stat"><div className="label">Pago al mes</div><div className="value" data-testid="salida-pago">{formatoMXN(plan.pagoMensual)}</div><div className="foot">{formatoMXN(plan.minimos)} de mínimos + {formatoMXN(Math.max(0, extra))} extra</div></div>
          <div className="stat"><div className="label">Intereses por pagar</div><div className="value" data-testid="salida-intereses">{e.meses !== null ? formatoMXN(e.costoFinanciero) : '—'}</div><div className="foot">con IVA, hasta liquidar</div></div>
          <div className="stat"><div className="label">Libre de todas</div><div className="value">{plan.fechaLibre ? mayuscula(nombreMes(plan.fechaLibre)) : '—'}</div><div className="foot">{e.meses !== null ? `${e.meses} meses` : ''}</div></div>
        </div>
      </section>

      <section className="card" aria-labelledby="t-ajustes">
        <div className="card-head">
          <div><h2 id="t-ajustes">Ajusta tu plan</h2><p className="desc">Se guarda solo. Tú decides; la app solo calcula.</p></div>
        </div>
        <div className="grid2" style={{ alignItems: 'start' }}>
          <div className="stack" style={{ gap: 10 }}>
            <span className="label small" style={{ fontWeight: 650, color: 'var(--ink-2)' }}>Estrategia</span>
            <div className="compare">
              {(['avalancha', 'bolaDeNieve'] as const).map((s) => {
                const r = s === 'avalancha' ? plan.avalancha : plan.bolaDeNieve;
                return (
                  <button key={s} className="plan" aria-pressed={perfil.estrategiaDeudas === s} onClick={() => guardar({ estrategiaDeudas: s })} data-testid={`estrategia-${s}`}>
                    <span className="plan-name"><span className="swatch" style={{ background: s === 'avalancha' ? 'var(--series-1)' : 'var(--series-2)' }} aria-hidden="true" />{s === 'avalancha' ? 'Avalancha' : 'Bola de nieve'}</span>
                    <span className="small faint">{s === 'avalancha' ? 'Mayor costo primero' : 'Menor saldo primero'}</span>
                    <span className="plan-v">{r.meses !== null ? `${r.meses} meses` : 'No se liquida'}</span>
                    <span className="plan-s">{r.meses !== null ? `${formatoMXN(r.costoFinanciero)} de intereses` : ''}</span>
                  </button>
                );
              })}
            </div>
            {plan.ahorroAvalancha !== 0 && e.meses !== null && otra.meses !== null && (
              <p className="small muted">{plan.ahorroAvalancha > 0 ? `Avalancha cuesta ${formatoMXN(plan.ahorroAvalancha)} menos.` : `Bola de nieve cuesta ${formatoMXN(-plan.ahorroAvalancha)} menos.`} Bola de nieve liquida deudas antes y motiva.</p>
            )}
          </div>
          <div className="stack" style={{ gap: 10 }}>
            <label className="field">
              <span className="label">Pago extra al mes (además de los mínimos)</span>
              <CampoAdornado pre="$" value={texto ?? (extra / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })} onChange={(ev) => setTexto(ev.target.value)} onBlur={() => { const c = leerMonto(texto ?? ''); if (texto !== null && c !== null && c >= 0) cambiarExtra(c); setTexto(null); }} data-testid="salida-extra" />
            </label>
            <input type="range" className="range" min={0} max={Math.max(max, extra)} step={10_000} value={Math.min(extra, Math.max(max, extra))} aria-label="Ajustar el pago extra" style={{ ['--pct' as string]: `${(extra / Math.max(max, extra)) * 100}%` }} onChange={(ev) => cambiarExtra(Number(ev.target.value))} data-testid="salida-extra-slider" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="small faint">Tu sobrante del diagnóstico: {formatoMXN(sobrante)}</span>
              {extra !== sobrante && <button className="btn ghost sm" onClick={() => { setExtra(sobrante); guardar({ pagoExtraDeudas: null }); }} data-testid="usar-sobrante">Usar mi sobrante</button>}
            </div>
            {(dx.mesesParaColchon ?? 0) > 0 && (
              <Interruptor activo={perfil.extraDespuesColchon} cambiar={(b) => guardar({ extraDespuesColchon: b })} texto={`Primero junto mi colchón (${dx.mesesParaColchon} ${dx.mesesParaColchon === 1 ? 'mes' : 'meses'} solo mínimos)`} testid="salida-colchon" />
            )}
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="t-cal-salida">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge brand"><CalendarClock size={18} aria-hidden="true" /></span>
            <div><h2 id="t-cal-salida">Cuándo liquidas cada deuda</h2><p className="desc">Empiezas en {nombreMes(plan.inicio)}.</p></div>
          </div>
        </div>
        <div className="timeline" role="list" data-testid="salida-calendario">
          {[...plan.porDeuda].sort((a, b) => (a.mesLiquidacion ?? 9999) - (b.mesLiquidacion ?? 9999)).map((d) => {
            const n = e.meses ?? Math.max(...plan.porDeuda.map((x) => x.mesLiquidacion ?? 0), 1);
            const pct = d.mesLiquidacion ? (d.mesLiquidacion / n) * 100 : 100;
            return (
              <div className="tl-row" key={d.id} role="listitem">
                <span className="tl-name" title={d.nombre}>{d.nombre}</span>
                <div className="tl-track">
                  <div className="tl-bar" style={{ width: `${pct}%`, ['--series' as string]: d.clase === 'toxica' ? 'var(--crit)' : d.clase === 'cara' ? 'var(--serious)' : 'var(--ok)' }} />
                  <span className={`tl-end${pct > 55 ? ' inside' : ''}`} style={{ left: `${pct}%` }}>{d.fecha ? `${mayuscula(nombreMes(d.fecha))}` : 'No se liquida'}</span>
                </div>
              </div>
            );
          })}
        </div>
        <p className="small faint" style={{ marginTop: 10 }}>Color por clase: rojo tóxica, naranja cara, verde manejable.</p>
        <div style={{ marginTop: 8 }}>
          <Etiqueta tipo="ESTIMACION" formula="Mes a mes: interés sobre el saldo (× 1.16 si cobra IVA), mínimos de todas y el extra a la deuda prioritaria; al liquidarla, su pago pasa a la siguiente ese mismo mes." supuestos={['Tasas y mínimos como hoy.', 'Sin compras nuevas con tarjeta.', 'Las deudas con intereses fijos quedan al final: pagarles antes no ahorra intereses.']} />
        </div>
      </section>

      <section className="card" aria-labelledby="t-ns">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge ok"><CircleCheck size={18} aria-hidden="true" /></span>
            <div><h2 id="t-ns">Nivel sano de deuda</h2><p className="desc">Se cumple con las 5 condiciones durante {ns.requeridos} meses seguidos. Llevas {ns.mesesSeguidos}.</p></div>
          </div>
          <span className={`chip ${ns.alcanzado ? 'ok' : ns.cumpleEsteMes ? 'warn' : 'serious'}`} data-testid="nivel-sano">{ns.alcanzado ? 'Alcanzado' : ns.cumpleEsteMes ? 'Este mes sí' : 'Todavía no'}</span>
        </div>
        <ul className="checklist">
          {ns.condiciones.map((c) => (
            <li key={c.id} className={c.cumple ? 'ok' : ''}>
              <span className="check-ico" aria-label={c.cumple ? 'Cumplido' : 'Pendiente'}><CircleCheck size={13} strokeWidth={3} /></span>
              <span>{c.texto}</span>
            </li>
          ))}
        </ul>
        <div className="notice" style={{ marginTop: 14 }}>
          <PiggyBank size={18} aria-hidden="true" />
          <p className="small">Al liquidar tus deudas, los {formatoMXN(plan.pagoMensual)} que pagabas pasan a tu fondo de emergencia y después a invertir: ese dinero ya está acostumbrado a no gastarse.</p>
        </div>
      </section>
    </>
  );
}
