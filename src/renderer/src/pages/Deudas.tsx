import { useState } from 'react';
import { Encabezado } from '../components/Comun';
import { CalendarDays, CircleCheck, CreditCard, ListChecks, Pencil, PiggyBank, SlidersHorizontal, Stethoscope, TrendingDown, Wrench } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { evaluarNivelSano, type FotoMes } from '@shared/nivelSano';
import { nombreMes } from '@shared/fechas';
import type { Pagina } from '../App';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { SinDeudas } from '../components/Ilustraciones';
import { useAvanceDeudas, useGuardarPerfil, usePlanSalida } from '../deudas/comun';
import { TusDeudas } from '../deudas/TusDeudas';
import { Herramientas } from '../deudas/Herramientas';
import { Recordatorios } from '../deudas/Recordatorios';
import { Liquidadas, QueHacer } from '../deudas/QueHacer';
import { GraficaSalida } from '../deudas/GraficaSalida';
import { MesesDeuda } from '../deudas/MesesDeuda';
import { Barra } from '../components/Progreso';
import { Numero } from '../components/Numero';
import { Dato, Seccion } from '../components/Seccion';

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
    <Encabezado titulo="Deudas" sub="Primero las que más cuestan. Cuando una se liquida, su pago pasa a la siguiente; al terminar, ese dinero va a tu fondo de emergencia y después a invertir.">
      {perfil.diagnosticoCompleto && (
        <button className="btn" onClick={editar} data-testid="editar-deudas">
          <Pencil size={16} aria-hidden="true" />
          Editar deudas
        </button>
      )}
    </Encabezado>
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
          <div className="bento-par">
            <Resumen />
            <MesesDeuda />
          </div>
          <QueHacer ir={ir} />
          <GraficaPlan />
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
  return (
    <Seccion id="grafica-salida" titulo="Así baja lo que debes" icono={TrendingDown} resumen={plan.fechaLibre ? <Dato etiqueta="$0 en" valor={mayuscula(nombreMes(plan.fechaLibre))} /> : null}>
      <GraficaSalida plan={plan} compacta />
    </Seccion>
  );
}

/** Lo que debes, cuánto llevas pagado, cuánto pagas al mes y cuándo terminas. */
function Resumen() {
  const { plan } = usePlanSalida();
  const avance = useAvanceDeudas();
  const pct = avance.fraccion === null ? null : Math.floor(avance.fraccion * 100);
  return (
    <section className="bt bt-debes bt-resumen" data-testid="cifras-deudas">
      <span className="bt-t">Debes</span>
      <div className="bt-abajo">
        <Numero testid="deuda-actual" texto={formatoMXN(avance.actual, { sinCentavos: true })} />
        {pct !== null && <Barra fraccion={avance.fraccion!} etiqueta={`Ya pagaste ${pct} % de tus deudas`} />}
        <dl className="bt-datos">
          <div><dt>Ya pagaste</dt><dd data-testid="deuda-pagada">{pct === null ? '—' : `${pct} %`}</dd></div>
          <div><dt>Pagas al mes</dt><dd data-testid="salida-pago">{formatoMXN(plan.pagoMensual)}</dd></div>
          <div><dt>Terminas en</dt><dd data-testid="salida-fecha">{plan.fechaLibre ? nombreMes(plan.fechaLibre) : 'nunca, con este pago'}</dd></div>
        </dl>
      </div>
    </section>
  );
}

function TuPlan() {
  const { perfil, v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const { plan, extra, setExtra, sobrante } = usePlanSalida();
  const guardar = useGuardarPerfil();
  const [texto, setTexto] = useState<string | null>(null);
  const e = plan.elegido;
  const max = Math.max(1_000_000, Math.ceil((sobrante * 2) / 50_000) * 50_000);
  const fotos = [...filas.fotosMensuales.map((f) => f.foto as unknown as FotoMes).filter((f) => f?.mes && f.mes < dx.mes), dx.foto].sort((a, b) => (a.mes < b.mes ? -1 : 1));
  const ns = evaluarNivelSano(fotos, v);
  const otra = perfil.estrategiaDeudas === 'avalancha' ? plan.bolaDeNieve : plan.avalancha;

  const cambiarExtra = (c: number) => {
    setExtra(c);
    guardar({ pagoExtraDeudas: c }, 500);
  };

  return (
    <>
      <Seccion id="ajustes" titulo="Ajusta tu plan" icono={SlidersHorizontal} resumen={<><Dato valor={perfil.estrategiaDeudas === 'avalancha' ? 'Avalancha' : 'Bola de nieve'} /><Dato etiqueta="Extra" valor={formatoMXN(Math.max(0, extra))} /><span className="dato"><span className="dato-etq">Intereses</span><b data-testid="salida-intereses">{e.meses !== null ? formatoMXN(e.costoFinanciero) : '—'}</b></span></>}>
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
      </Seccion>

      <Seccion id="nivel-sano" titulo="Nivel sano de deuda" icono={CircleCheck} resumen={<span className={`chip ${ns.alcanzado ? 'ok' : ns.cumpleEsteMes ? 'warn' : 'serious'}`} data-testid="nivel-sano">{ns.alcanzado ? 'Alcanzado' : ns.cumpleEsteMes ? 'Este mes sí' : 'Todavía no'}</span>}>
        <p className="small muted" style={{ marginBottom: 10 }}>5 condiciones durante {ns.requeridos} meses seguidos. Llevas {ns.mesesSeguidos}.</p>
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
      </Seccion>
    </>
  );
}
