// "Qué hacer con tus deudas": a cuál mandarle el pago extra, a cuáles solo el mínimo y cuánto dinero liberas al mes
// cada vez que liquidas una. Sale de la misma simulación del plan, así que coincide con sus fechas.
import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowRight, CalendarDays, Check, CircleCheck, Layers, Lock, PartyPopper, PiggyBank, Target, TriangleAlert, Undo2 } from 'lucide-react';
import { formatoMXN, formatoPorcentaje } from '@shared/dinero';
import { formatoFecha, hoy, nombreMes } from '@shared/fechas';
import { instruccionesSalida, pagosDelMes, type CalendarioDeuda, type InstruccionDeuda, type PagoProgramado } from '@shared/salida';
import type { Fila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { useDatos, useTabla } from '../datos';
import { api, mensajeError } from '../api';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado } from '../components/Campos';
import { aTextoMonto } from '../lib/formularios';
import { leerMonto } from '@shared/dinero';
import { deshacerPagoDeuda, registrarPagoDeuda } from './pagos';
import { comoEstaba, deshacerPagoLinea, pagarMensualidadLinea, quitarCreditos } from './linea';
import { LineaCreditos } from './LineaCreditos';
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

  const motivo = (d: InstruccionDeuda) => {
    if (d.accion === 'fijo') return `Sigue pagándole lo de siempre. Sus intereses ya vienen en el saldo: adelantarle no te ahorra nada. Termina en ${mes(d.fecha)}.`;
    const porque = f ? (avalancha ? `Cuesta menos que ${f.nombre} (${formatoPorcentaje(costo.get(d.id) ?? 0)} contra ${formatoPorcentaje(costo.get(f.id) ?? 0)} al año)` : `Debes más que en ${f.nombre}`) : 'Por ahora no hay pago extra';
    return `${porque}. Le toca después: la liquidas en ${mes(d.fecha)}.`;
  };

  if (compacto) {
    return (
      <section className="card que-hacer compacto" aria-labelledby="t-qh-c" data-testid="que-hacer-inicio">
        <div className="card-head" style={{ marginBottom: 12 }}>
          <div className="card-title"><span className="icon-badge t-rosa"><Target size={18} aria-hidden="true" /></span><h2 id="t-qh-c">Tus deudas: qué hacer</h2></div>
          <span className="chip">{q.mesesColchon > 0 && f ? `Primero tu colchón · desde ${mes(q.mes)}` : `Desde ${mes(q.mes)}`}</span>
        </div>
        {f ? (
          <>
            <p className="qh-linea qh-grande" data-testid="foco-inicio">
              Paga <b className="qh-monto">{formatoMXN(f.pago)}</b> al mes a <b>{f.nombre}</b>
              {otras.length > 0 ? <span className="qh-otras">A {otras.length === 1 ? 'la otra deuda' : `las otras ${otras.length}`}, lo de siempre.</span> : null}
            </p>
            <div className="qh-datos">
              <span><CalendarDays size={16} aria-hidden="true" />La liquidas en <b>{mes(f.fecha)}</b></span>
              <span><ArrowDownRight size={16} aria-hidden="true" />Liberas <b>{formatoMXN(f.minimo)} al mes</b></span>
            </div>
          </>
        ) : (
          <p className="qh-linea">Paga el mínimo de cada una a tiempo. Para acelerar, busca un pago extra en tus gastos fijos.</p>
        )}
        <button className="btn sm" style={{ marginTop: 12 }} onClick={() => ir('deudas')} data-testid="ver-que-hacer">Ver cada deuda <ArrowRight size={15} aria-hidden="true" /></button>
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

      <CalendarioPagos plan={plan} calendario={calendario} focoId={f?.id ?? null} />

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

      <Liquidadas />

      <CreditosAdentro />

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

/** Cuenta desde la que se paga por defecto: la última usada o la de débito. */
function cuentaPorDefecto(cuentas: Fila<'cuentas'>[]): string {
  const g = localStorage.getItem('finanzasos-ultima-cuenta');
  const propias = cuentas.filter((c) => !c.archivada && c.tipo !== 'credito' && !c.restringida);
  return propias.find((c) => c.id === g)?.id ?? propias.find((c) => c.tipo === 'debito' && !c.esColchon)?.id ?? propias[0]?.id ?? '';
}

interface Fila_ extends PagoProgramado {
  pago: Fila<'pagosDeuda'> | null;
}

/** Calendario del mes con casillas: "ya lo pagué" descuenta de tu cuenta y baja el saldo de la deuda. */
function CalendarioPagos({ plan, calendario, focoId }: { plan: ReturnType<typeof useInstrucciones>['plan']; calendario: Map<string, CalendarioDeuda>; focoId: string | null }) {
  const { filas } = useDiagnostico();
  const pagosDeuda = useTabla('pagosDeuda').filas ?? [];
  const avisar = useAvisar();
  const [vista, setVista] = useState<0 | 1>(0);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [cuentaId, setCuentaId] = useState(() => cuentaPorDefecto(filas.cuentas));
  const [monto, setMonto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const delMes = pagosDelMes(plan, vista, calendario);
  const hoyDia = hoy();
  const esteMes = vista === 0;

  // Cada pago del calendario se marca con los pagos registrados para ese mes, en orden.
  const pagados = pagosDeuda.filter((x) => x.periodo === delMes.mes && x.tipoLinea !== 'liquidacion').sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.creado < b.creado ? -1 : 1));
  const usados = new Map<string, number>();
  const filasCal: Fila_[] = delMes.pagos.map((p) => {
    const k = usados.get(p.id) ?? 0;
    usados.set(p.id, k + 1);
    return { ...p, pago: pagados.filter((x) => x.deudaId === p.id)[k] ?? null };
  });
  // Deudas que liquidaste este mes (ya no aparecen en el plan): se muestran como pagadas.
  for (const x of pagados) {
    if (filasCal.some((r) => r.pago?.id === x.id)) continue;
    const d = filas.deudas.find((dd) => dd.id === x.deudaId);
    filasCal.push({ id: x.deudaId, nombre: d?.acreedor ?? 'Deuda', dia: Number(x.fecha.slice(8)), monto: x.monto, minimo: x.monto, extra: 0, fijo: false, semanal: false, pago: x });
  }
  const pagadoTotal = filasCal.filter((r) => r.pago).reduce((a, r) => a + (r.pago?.monto ?? 0), 0);
  const pendiente = filasCal.filter((r) => !r.pago).reduce((a, r) => a + r.monto, 0);
  const cuentas = filas.cuentas.filter((c) => !c.archivada && c.tipo !== 'credito' && !c.restringida);

  const confirmar = async (r: Fila_) => {
    const deuda = filas.deudas.find((d) => d.id === r.id);
    const m = leerMonto(monto);
    if (!deuda || m === null || m <= 0) return avisar('error', 'Escribe el monto que pagaste.');
    setOcupado(true);
    try {
      if (cuentaId) localStorage.setItem('finanzasos-ultima-cuenta', cuentaId);
      const cuenta = filas.cuentas.find((c) => c.id === cuentaId);
      const subs = filas.subcreditos.filter((x) => x.deudaId === deuda.id);
      if (subs.length) {
        // Línea con varios créditos: cada crédito avanza una mensualidad.
        await pagarMensualidadLinea(deuda, subs, m, { cuentaId: cuentaId || null, fecha: hoyDia, periodo: delMes.mes, cuentas: filas.cuentas, categorias: filas.categorias });
        avisar('ok', `Mensualidad registrada: ${formatoMXN(m)}${cuenta ? ` salió de ${cuenta.nombre}` : ''}. Cada crédito de ${deuda.acreedor} avanzó una mensualidad.`);
        setAbierta(null);
        return;
      }
      const res = await registrarPagoDeuda({ deuda, cuentaId: cuentaId || null, monto: m, fecha: hoyDia, periodo: delMes.mes, categorias: filas.categorias, cuentas: filas.cuentas });
      avisar('ok', res.liquidada ? `¡Liquidaste ${deuda.acreedor}!` : `Pago registrado: ${formatoMXN(m)}${cuenta ? ` salió de ${cuenta.nombre}` : ''}. ${deuda.acreedor} queda en ${formatoMXN(res.saldo)}.`);
      setAbierta(null);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const deshacer = async (r: Fila_) => {
    const deuda = filas.deudas.find((d) => d.id === r.id);
    if (!r.pago || !deuda) return;
    setOcupado(true);
    try {
      if (r.pago.tipoLinea) await deshacerPagoLinea(r.pago, filas.subcreditos, hoyDia);
      else await deshacerPagoDeuda(r.pago, deuda);
      avisar('info', 'Pago deshecho: el dinero regresó a tu cuenta y el saldo de la deuda volvió a como estaba.');
      setAbierta(null);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  if (!filasCal.length) return null;
  return (
    <div className="qh-cal" data-testid="pagos-mes">
      <div className="qh-cal-head">
        <h3 className="qh-sub" style={{ margin: 0 }}><CalendarDays size={16} aria-hidden="true" /> Tus pagos de {mes(delMes.mes)}</h3>
        <div className="seg sm" role="group" aria-label="Mes" style={{ width: 'auto' }}>
          <button aria-pressed={vista === 0} onClick={() => { setVista(0); setAbierta(null); }} data-testid="cal-este-mes">Este mes</button>
          <button aria-pressed={vista === 1} onClick={() => { setVista(1); setAbierta(null); }} data-testid="cal-siguiente">{mayuscula(nombreMes(plan.inicio).split(' ')[0])}</button>
        </div>
      </div>
      <p className="small muted" style={{ margin: '6px 0 10px' }}>Marca cada pago cuando lo hagas: se descuenta de tu cuenta y baja el saldo de la deuda.</p>
      <ul>
        {filasCal.map((r, i) => {
          const clave = `${r.id}-${i}`;
          const vencido = esteMes && !r.pago && r.dia !== null && r.dia < Number(hoyDia.slice(8));
          return (
            <li key={clave} className={`${focoId && r.id === focoId ? 'foco' : ''}${r.pago ? ' pagado' : ''}`} data-testid="pago-mes">
              <button
                className="check-ico boton"
                role="checkbox"
                aria-checked={!!r.pago}
                aria-label={r.pago ? `Pagado: ${r.nombre}` : `Marcar como pagado: ${r.nombre}`}
                onClick={() => {
                  setAbierta(abierta === clave ? null : clave);
                  setMonto(aTextoMonto(r.pago ? r.pago.monto : r.monto));
                }}
                data-testid="check-pago"
              >
                <Check size={13} strokeWidth={3} />
              </button>
              <span className="qh-dia">{r.semanal ? 'Semanal' : r.dia ? `Día ${r.dia}` : 'Sin día'}</span>
              <span className="qh-txt">
                <b>{r.nombre}</b>
                <span className="small muted">{r.pago ? `Pagado el ${formatoFecha(r.pago.fecha)}` : r.fijo ? 'Pago fijo de siempre' : r.extra > 0 ? `${formatoMXN(r.minimo)} de mínimo + ${formatoMXN(r.extra)} extra` : 'Solo el mínimo'}</span>
                {vencido && <span className="chip warn" style={{ marginTop: 4, alignSelf: 'flex-start' }}>Ya pasó el día: ¿lo pagaste?</span>}
              </span>
              <b className="display num qh-monto">{formatoMXN(r.pago ? r.pago.monto : r.monto)}</b>
              {abierta === clave && (
                <div className="qh-confirma" data-testid="confirma-pago">
                  {r.pago ? (
                    <>
                      <span className="small">¿Deshacer este pago? El dinero regresa a tu cuenta y la deuda vuelve a su saldo.</span>
                      <button className="btn sm" disabled={ocupado} onClick={() => deshacer(r)} data-testid="deshacer-pago"><Undo2 size={14} aria-hidden="true" />Deshacer</button>
                    </>
                  ) : (
                    <>
                      <label className="field">
                        <span className="label">Pagaste desde</span>
                        <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} data-testid="pago-cuenta">
                          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                          <option value="">Ya lo descontaste de tus saldos (no restar de ninguna cuenta)</option>
                        </select>
                      </label>
                      <label className="field" style={{ maxWidth: 160 }}>
                        <span className="label">Monto</span>
                        <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} data-testid="pago-monto" />
                      </label>
                      <button className="btn primary sm" disabled={ocupado} onClick={() => confirmar(r)} data-testid="confirmar-pago"><Check size={14} aria-hidden="true" />Ya lo pagué</button>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
        <li className="total" data-testid="total-mes">
          <span />
          <span className="qh-dia">Total</span>
          <span className="qh-txt"><b>A tus deudas en {mes(delMes.mes)}</b><span className="small muted">{pagadoTotal > 0 ? `Ya pagaste ${formatoMXN(pagadoTotal)}; te faltan ${formatoMXN(pendiente)}.` : `${formatoMXN(delMes.obligatorio)} de pagos obligatorios${delMes.extra > 0 ? ` + ${formatoMXN(delMes.extra)} extra (tu sobrante)` : ''}`}</span></span>
          <b className="display num qh-monto">{formatoMXN(delMes.total)}</b>
        </li>
      </ul>
    </div>
  );
}

/** Deudas que ya liquidaste: tus logros (se pueden reactivar si fue un error). */
export function Liquidadas({ enTarjeta = false }: { enTarjeta?: boolean }) {
  const { filas } = useDiagnostico();
  const pagosDeuda = useTabla('pagosDeuda').filas ?? [];
  const avisar = useAvisar();
  const liquidadas = filas.deudas.filter((d) => d.liquidada).sort((a, b) => (a.liquidada! < b.liquidada! ? 1 : -1));
  if (!liquidadas.length) return null;
  const reactivar = async (d: Fila<'deudas'>) => {
    const ultimo = pagosDeuda.filter((p) => p.deudaId === d.id && p.liquido).sort((a, b) => (a.creado < b.creado ? 1 : -1))[0];
    try {
      if (ultimo) await deshacerPagoDeuda(ultimo, d);
      else await api.guardar('deudas', { id: d.id, liquidada: null });
      avisar('info', `${d.acreedor} vuelve a tu plan.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  const contenido = (
    <>
      <h3 className="qh-sub"><PartyPopper size={16} aria-hidden="true" /> Ya liquidaste</h3>
      <ul>
        {liquidadas.map((d) => (
          <li key={d.id}>
            <span className="chip ok"><CircleCheck aria-hidden="true" />{formatoFecha(d.liquidada!)}</span>
            <b>{d.acreedor}</b>
            {filas.subcreditos.some((s) => s.deudaId === d.id) ? <RegresarLinea deuda={d} subs={filas.subcreditos.filter((s) => s.deudaId === d.id)} /> : <button className="btn ghost sm" onClick={() => reactivar(d)}>Fue un error: reactivar</button>}
          </li>
        ))}
      </ul>
    </>
  );
  return enTarjeta ? <section className="card qh-logros" data-testid="liquidadas">{contenido}</section> : <div className="qh-logros" data-testid="liquidadas">{contenido}</div>;
}

/** Deudas que no son tarjeta: aquí mismo se capturan sus créditos (Mercado Pago, apps) y se ve qué liquidar primero. */
function CreditosAdentro() {
  const { filas } = useDiagnostico();
  const deudas = filas.deudas.filter((d) => !d.liquidada && d.saldo > 0 && d.tipo !== 'tarjeta' && d.tipo !== 'hipotecario');
  if (!deudas.length) return null;
  return (
    <div className="qh-lineas" data-testid="creditos-adentro">
      <h3 className="qh-sub"><Layers size={16} aria-hidden="true" /> Créditos dentro de tus deudas</h3>
      {deudas.map((d) => (
        <div key={d.id} className="qh-linea-deuda">
          <b>{d.acreedor}</b> <span className="small muted">debes {formatoMXN(d.saldo)} · pagas {formatoMXN(d.pagoMinimo)}</span>
          <LineaCreditos deuda={d} />
        </div>
      ))}
    </div>
  );
}

/**
 * Una línea liquidada que no debía: sus créditos se capturaron en la deuda equivocada. Quita los créditos (y los pagos
 * marcados en ellos) y regresa la deuda a como estaba antes de recibirlos.
 */
function RegresarLinea({ deuda, subs }: { deuda: Fila<'deudas'>; subs: Fila<'subcreditos'>[] }) {
  const historial = useTabla('historial', { donde: { tabla: 'deudas', filaId: deuda.id } }).filas ?? [];
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const antes = comoEstaba(deuda, subs, historial);
  const regresar = async () => {
    setOcupado(true);
    try {
      const ok = await quitarCreditos(deuda, subs, historial);
      avisar(ok ? 'ok' : 'info', ok ? `${deuda.acreedor} volvió a tu plan como estaba antes de los créditos.` : `Quité los créditos. Corrige el saldo y el pago de ${deuda.acreedor} en Diagnóstico → Editar respuestas → Deudas.`);
    } catch (e) {
      avisar('error', mensajeError(e));
      setOcupado(false);
    }
  };
  if (!abierto) return <button className="btn ghost sm" onClick={() => setAbierto(true)} data-testid={`regresar-${deuda.id}`}>Fue un error: regresarla</button>;
  return (
    <div className="qh-regresar" data-testid="regresar-vista">
      <span className="small">
        Se quitan sus {subs.length} créditos y los pagos que marcaste en ellos.{' '}
        {antes ? <>{deuda.acreedor} vuelve a tu plan: debes <b>{formatoMXN(antes.saldo ?? 0)}</b> y pagas <b>{formatoMXN(antes.pagoMinimo ?? 0)}</b>{antes.periodicidad ? ` ${{ semanal: 'a la semana', quincenal: 'a la quincena', mensual: 'al mes' }[antes.periodicidad]}` : ''}.</> : <>No encontré cómo estaba: después corrige su saldo y su pago en Diagnóstico → Editar respuestas → Deudas.</>}
      </span>
      <button className="btn primary sm" disabled={ocupado} onClick={regresar} data-testid="regresar-si">Sí, regresarla</button>
      <button className="btn ghost sm" onClick={() => setAbierto(false)}>Cancelar</button>
    </div>
  );
}
