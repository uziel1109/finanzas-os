// "Qué hacer con tus deudas": a cuál mandarle el pago extra, a cuáles solo el mínimo y cuánto dinero liberas al mes
// cada vez que liquidas una. Sale de la misma simulación del plan, así que coincide con sus fechas.
import { useMemo } from 'react';
import { ArrowRight, CalendarDays, CircleCheck, Lock, PiggyBank, Target, TriangleAlert } from 'lucide-react';
import { formatoMXN, formatoPorcentaje } from '@shared/dinero';
import { nombreMes } from '@shared/fechas';
import { instruccionesSalida, pagosDelMes, type CalendarioDeuda, type InstruccionDeuda } from '@shared/salida';
import type { Ir } from '../App';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { mayuscula } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { usePlanSalida } from './comun';

/** Mes a media frase, en minúscula ("en agosto de 2027"). */
const mes = (m: string | null) => (m ? nombreMes(m) : 'nunca, con este pago');

/** Instrucciones del plan de salida (las mismas que usan la quincena y el inicio). */
export function useInstrucciones() {
  const { dx } = useDiagnostico();
  const s = usePlanSalida();
  const meses = s.esperar ? (dx.mesesParaColchon ?? 0) : 0;
  const q = useMemo(() => instruccionesSalida(s.plan, meses), [s.plan, meses]);
  return { ...s, q };
}

type FilaDeuda = ReturnType<typeof useDiagnostico>['filas']['deudas'][number];
const diasDe = (d: FilaDeuda | undefined) => (d?.diasPago?.length ? d.diasPago : d?.diaLimitePago ? [d.diaLimitePago] : []);
const cuandoPaga = (d: FilaDeuda | undefined) => {
  const dias = diasDe(d);
  if (d?.periodicidad === 'semanal') return 'cada semana';
  if (!dias.length) return 'en su fecha (captura el día en el diagnóstico)';
  if (d?.periodicidad === 'quincenal' && dias.length >= 2) return `los días ${dias.join(' y ')}`;
  return `el día ${dias[0]} de cada mes`;
};

function cadaQuincena(id: string, monto: number, quincenales: Set<string>) {
  return quincenales.has(id) ? ` (${formatoMXN(Math.round(monto / 2))} cada quincena)` : '';
}

export function QueHacer({ ir, compacto = false }: { ir: Ir; compacto?: boolean }) {
  const { perfil } = useDatos();
  const { dx, filas } = useDiagnostico();
  const { q, plan, esperar } = useInstrucciones();
  if (!plan.deudas.length) return null;
  const quincenales = new Set(filas.deudas.filter((d) => d.periodicidad === 'quincenal').map((d) => d.id));
  const costo = new Map(dx.deudas.map((d) => [d.id, d.costo]));
  const f = q.foco;
  const otras = q.deudas.filter((d) => d !== f);
  const avalancha = perfil.estrategiaDeudas === 'avalancha';
  const fila = (id: string) => filas.deudas.find((x) => x.id === id);
  const calendario = new Map<string, CalendarioDeuda>(filas.deudas.map((d) => [d.id, { periodicidad: d.periodicidad, dias: diasDe(d) }]));
  // El primer mes del plan (normalmente el mes que entra): lo que pagas, a quién y qué día.
  const delMes = pagosDelMes(plan, 1, calendario);

  const motivo = (d: InstruccionDeuda) => {
    if (d.accion === 'fijo') return `Sigue pagándole lo de siempre. Sus intereses ya vienen en el saldo: adelantarle no te ahorra nada. Termina en ${mes(d.fecha)}.`;
    const porque = f ? (avalancha ? `Cuesta menos que ${f.nombre} (${formatoPorcentaje(costo.get(d.id) ?? 0)} contra ${formatoPorcentaje(costo.get(f.id) ?? 0)} al año)` : `Debes más que en ${f.nombre}`) : 'Por ahora no hay pago extra';
    return `${porque}. Le toca después: la liquidas en ${mes(d.fecha)}.`;
  };

  if (compacto) {
    return (
      <section className="card que-hacer compacto" aria-labelledby="t-qh-c" data-testid="que-hacer-inicio">
        <div className="card-head" style={{ marginBottom: 10 }}>
          <div className="card-title"><span className="icon-badge brand"><Target size={18} aria-hidden="true" /></span><div><h2 id="t-qh-c">Tus deudas: qué hacer</h2><p className="desc">{q.mesesColchon > 0 && f ? `Ahora solo mínimos y junta tu colchón; desde ${mes(q.mes)}:` : `Desde ${mes(q.mes)}:`}</p></div></div>
        </div>
        {f ? (
          <p className="qh-linea" data-testid="foco-inicio">
            Paga <b>{formatoMXN(f.pago)}</b> al mes a <b>{f.nombre}</b>
            {otras.length > 0 && otras.length <= 2 ? <> y lo de siempre a {otras.map((o, i) => <span key={o.id}>{i > 0 ? ' y ' : ''}<b>{o.nombre}</b> ({formatoMXN(o.pago)})</span>)}</> : otras.length > 2 ? <> y lo de siempre a las otras {otras.length}</> : null}
            . La liquidas en <b>{mes(f.fecha)}</b> y dejas de pagar <b>{formatoMXN(f.minimo)} al mes</b>.
          </p>
        ) : (
          <p className="qh-linea">Paga el mínimo de cada una a tiempo. Para acelerar necesitas un pago extra: búscalo en tus gastos fijos o en tu dinero recuperable.</p>
        )}
        <button className="btn sm" style={{ marginTop: 10 }} onClick={() => ir('deudas')} data-testid="ver-que-hacer">Ver qué hacer con cada deuda <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
    );
  }

  return (
    <section className="card que-hacer" aria-labelledby="t-qh" data-testid="que-hacer">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><Target size={18} aria-hidden="true" /></span>
          <div><h2 id="t-qh">Qué hacer con tus deudas</h2><p className="desc">Lo que le toca a cada una {q.mesesColchon > 0 ? `desde ${mes(q.mes)}` : `cada mes, empezando en ${mes(q.mes)}`}. La app propone; tú decides.</p></div>
        </div>
        <Etiqueta tipo="RECOMENDACION" formula={`${avalancha ? 'Avalancha: el pago extra va a la deuda que más cuesta' : 'Bola de nieve: el pago extra va a la deuda más chica'}; las demás, solo el mínimo. Al liquidar una, su pago pasa a la siguiente.`} supuestos={['Sale de la misma simulación mes a mes del plan.', 'Tasas y mínimos como hoy, sin compras nuevas con tarjeta.']} />
      </div>

      {q.mesesColchon > 0 && f && (
        <div className="notice brand" style={{ marginBottom: 14 }} data-testid="qh-colchon">
          <PiggyBank size={18} aria-hidden="true" />
          <p className="small"><b>Primero tu colchón:</b> durante {q.mesesColchon} {q.mesesColchon === 1 ? 'mes' : 'meses'} paga solo los mínimos ({formatoMXN(plan.minimos)} al mes entre todas) y aparta tu sobrante de {formatoMXN(Math.max(0, dx.superavit))} al mes. En {mes(q.mes)} empieza esto. Si prefieres empezar ya, apaga "Primero junto mi colchón" en <i>Ajusta tu plan</i>.</p>
        </div>
      )}
      {!f && (
        <div className="notice warn" style={{ marginBottom: 14 }}>
          <TriangleAlert size={18} aria-hidden="true" color="var(--warn-ink)" />
          <p className="small">Hoy no te sobra dinero para un pago extra. Paga el mínimo de cada una a tiempo y busca ese extra:
            <button className="btn ghost sm" onClick={() => ir('fijos')}>en tus gastos fijos</button>
            <button className="btn ghost sm" onClick={() => ir('fugas')}>en tu dinero recuperable</button>
          </p>
        </div>
      )}

      {f && (
        <div className="qh-foco" data-testid="foco-deuda">
          <span className="micro">Enfócate en</span>
          <div className="qh-foco-n">{f.nombre}</div>
          <p>Págale <b data-testid="foco-pago">{formatoMXN(f.pago)}</b> al mes{cadaQuincena(f.id, f.pago, quincenales)} {cuandoPaga(fila(f.id))}: {formatoMXN(f.minimo)} de mínimo + {formatoMXN(f.extra)} extra.</p>
          <p className="qh-libera" data-testid="libera">La liquidas en <b>{mes(f.fecha)}</b> y dejas de pagar <b>{formatoMXN(f.minimo)} al mes</b>. Ese dinero pasa a tu siguiente deuda.</p>
        </div>
      )}

      {delMes.pagos.length > 0 && (
        <div className="qh-cal" data-testid="pagos-mes">
          <h3 className="qh-sub" style={{ marginTop: 16 }}><CalendarDays size={16} aria-hidden="true" /> Tus pagos de {mes(delMes.mes)}</h3>
          <ul>
            {delMes.pagos.map((p, i) => (
              <li key={`${p.id}-${i}`} className={f && p.id === f.id ? 'foco' : ''}>
                <span className="qh-dia">{p.semanal ? 'Cada semana' : p.dia ? `Día ${p.dia}` : 'Sin día'}</span>
                <span className="qh-txt">
                  <b>{p.nombre}</b>
                  <span className="small muted">{p.fijo ? 'Pago fijo de siempre' : p.extra > 0 ? `${formatoMXN(p.minimo)} de mínimo + ${formatoMXN(p.extra)} extra` : 'Solo el mínimo'}</span>
                </span>
                <b className="display num qh-monto">{formatoMXN(p.monto)}</b>
              </li>
            ))}
            <li className="total" data-testid="total-mes">
              <span className="qh-dia">Total</span>
              <span className="qh-txt"><b>A tus deudas en {mes(delMes.mes)}</b><span className="small muted">{formatoMXN(delMes.obligatorio)} de pagos obligatorios{delMes.extra > 0 ? ` + ${formatoMXN(delMes.extra)} extra (tu sobrante)` : ''}</span></span>
              <b className="display num qh-monto">{formatoMXN(delMes.total)}</b>
            </li>
          </ul>
        </div>
      )}

      {otras.length > 0 && (
        <ul className="qh-otras" data-testid="qh-otras">
          {otras.map((d) => (
            <li key={d.id}>
              <span className={`chip ${d.accion === 'fijo' ? '' : 'ok'}`}>{d.accion === 'fijo' ? <Lock aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}{d.accion === 'fijo' ? 'Pago fijo' : 'Solo el mínimo'}</span>
              <div className="qh-txt"><b>{d.nombre}</b><span className="small">Págale <b>{formatoMXN(d.pago)} al mes</b>{cadaQuincena(d.id, d.pago, quincenales)} {cuandoPaga(fila(d.id))}.</span><span className="small muted">{motivo(d)}</span></div>
              <span className="display num qh-monto">{formatoMXN(d.pago)}<span className="small faint">/mes</span>{quincenales.has(d.id) && <span className="small faint" style={{ display: 'block' }}>{formatoMXN(Math.round(d.pago / 2))} c/quincena</span>}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="qh-sub">Así se va liberando tu dinero</h3>
      <ol className="qh-cascada" data-testid="qh-cascada">
        {q.cascada.map((c) => (
          <li key={c.id}>
            <span className="qh-fecha">{c.fecha ? mayuscula(nombreMes(c.fecha)) : '—'}</span>
            <span>Liquidas <b>{c.nombre}</b> y dejas de pagar <b>{formatoMXN(c.libera)} al mes</b>{c.siguiente ? <> (ya llevas {formatoMXN(c.acumulado)} libres). Todo tu pago pasa a <b>{c.siguiente}</b>.</> : '.'}</span>
          </li>
        ))}
        <li className="fin">
          <span className="qh-fecha">{plan.fechaLibre ? mayuscula(nombreMes(plan.fechaLibre)) : '—'}</span>
          <span>{plan.fechaLibre ? <>Sin deudas: quedan libres <b>{formatoMXN(q.totalLiberado)} al mes</b>. Primero a tu fondo de emergencia y después a invertir.</> : 'Con este pago no terminas: sube el pago extra.'}</span>
        </li>
      </ol>
    </section>
  );
}
