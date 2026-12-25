// "Cuándo pagas": el mes completo con el monto dentro de cada día. En verde, los días que te pagan. Al tocar un día
// aparece qué pagas y el botón para marcarlo como pagado (deudas y gastos fijos).
import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatoMXN, type Centavos } from '@shared/dinero';
import { cuadriculaMes, diaInicial, eventosDelMes, type Evento } from '@shared/calendario';
import { NOMBRE_FRECUENCIA, type Frecuencia } from '@shared/frecuencias';
import { diasEntre, hoy, mesDe, mesesEntre, nombreMes, sumarMeses, type Dia, type Mes } from '@shared/fechas';
import { api, mensajeError } from '../api';
import { cargosProgramados, useDiagnostico } from '../diagnostico/contexto';
import { cuentaPorDefecto, cuentasParaPagar, deshacerDeuda, deshacerFijo, pagarDeuda, pagarFijo } from '../deudas/marcar';
import { mayuscula } from './Comun';
import { useAvisar } from './Toasts';

const SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
/** Gastos fijos que no caen todos los meses: la app no sabe en cuál toca, así que lo dice. */
const NO_CADA_MES: Frecuencia[] = ['bimestral', 'trimestral', 'semestral', 'anual'];
/** Meses hacia adelante que se pueden ver. */
const MAX_MESES = 6;

const corto = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
const enCasilla = (c: Centavos) => (c >= 10_000_000 ? `${corto.format(Math.round(c / 100_000))} k` : corto.format(Math.round(c / 100)));
const nombreDia = (d: Dia) => mayuscula(new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' }));

function cuando(d: Dia, h: Dia): string {
  const n = diasEntre(h, d);
  return n === 0 ? ', hoy' : n === 1 ? ', mañana' : n === -1 ? ', ayer' : '';
}

export function Calendario() {
  const { filas, libre } = useDiagnostico();
  const h = hoy();
  const [mes, setMes] = useState<Mes>(mesDe(h));
  const [elegido, setElegido] = useState<Dia | null>(null);

  const { vacias, dias } = useMemo(() => {
    const cobros = filas.ingresos.filter((i) => i.activo && !i.restringido && i.ambito === 'personal' && i.diasPago?.length).map((i) => ({ concepto: i.nombre, monto: i.monto, dias: i.diasPago! }));
    return cuadriculaMes(mes, eventosDelMes(mes, cargosProgramados(filas, h), cobros));
  }, [filas, mes, h]);
  const dia = dias.find((d) => d.fecha === elegido) ?? dias.find((d) => d.fecha === diaInicial(dias, h))!;
  // A fin de mes ya no queda nada por pagar: di cuál es el siguiente y llévame ahí.
  const siguiente = useMemo(() => {
    if (mes !== mesDe(h) || dias.some((d) => d.fecha >= h && d.porPagar > 0)) return null;
    return eventosDelMes(sumarMeses(mes, 1), cargosProgramados(filas, h), []).find((e) => !e.pagado) ?? null;
  }, [filas, mes, dias, h]);
  const cambiarMes = (n: number) => {
    setMes(sumarMeses(mes, n));
    setElegido(null);
  };

  return (
    <section className="bt bt-calendario" aria-labelledby="t-cal" data-testid="calendario">
      <div className="cal-head">
        <h2 id="t-cal">Cuándo pagas</h2>
        <div className="cal-mes" role="group" aria-label="Mes">
          <button onClick={() => cambiarMes(-1)} disabled={mes <= mesDe(h)} aria-label="Mes anterior"><ChevronLeft size={20} aria-hidden="true" /></button>
          <span aria-live="polite" data-testid="cal-mes">{mayuscula(nombreMes(mes).split(' ')[0])}</span>
          <button onClick={() => cambiarMes(1)} disabled={mesesEntre(mesDe(h), mes) >= MAX_MESES} aria-label="Mes siguiente" data-testid="cal-mes-siguiente"><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      </div>

      <div className="cal-grid">
        {SEMANA.map((s) => <abbr key={s} title={s}>{s[0]}</abbr>)}
        {Array.from({ length: vacias }, (_, i) => <span key={`v${i}`} />)}
        {dias.map((d) => {
          const esHoy = d.fecha === h;
          const clase = [esHoy ? 'hoy' : d.cobras > 0 ? 'cobro' : d.porPagar > 0 ? 'pago' : d.todoPagado ? 'pagado' : '', d.fecha < h ? 'pasado' : ''].filter(Boolean).join(' ');
          const monto = d.porPagar > 0 ? `${d.cobras > 0 ? '−' : ''}${enCasilla(d.porPagar)}` : d.cobras > 0 ? enCasilla(d.cobras) : esHoy ? 'hoy' : '';
          const voz = [nombreDia(d.fecha), esHoy ? 'hoy' : '', d.cobras > 0 ? `te pagan ${formatoMXN(d.cobras)}` : '', d.porPagar > 0 ? `pagas ${formatoMXN(d.porPagar)}` : d.todoPagado ? 'ya pagado' : ''].filter(Boolean).join(', ');
          return (
            <button key={d.fecha} className={clase} aria-pressed={d === dia} aria-label={voz} onClick={() => setElegido(d.fecha)} data-testid={`cal-${d.dia}`}>
              <b>{d.dia}</b>
              {d.todoPagado && !d.cobras ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : monto && <span>{monto}</span>}
            </button>
          );
        })}
      </div>

      <div className="cal-dia" data-testid="cal-dia">
        <p className="cal-fecha">{nombreDia(dia.fecha)}{cuando(dia.fecha, h)}</p>
        {dia.eventos.length === 0 ? <p className="cal-nada">Nada que pagar</p> : dia.eventos.map((e, i) => <Fila key={`${e.concepto}-${i}`} evento={e} cobroProximo={libre?.cobros ?? null} />)}
        {siguiente && (
          <button className="cal-siguiente" onClick={() => { setMes(mesDe(siguiente.fecha)); setElegido(siguiente.fecha); }} data-testid="cal-siguiente">
            Tu siguiente pago: <b>{siguiente.concepto}, {formatoMXN(siguiente.monto)}</b> el {Number(siguiente.fecha.slice(8))} de {nombreMes(mesDe(siguiente.fecha)).split(' ')[0]}
          </button>
        )}
      </div>
    </section>
  );
}

/** Un pago o cobro del día elegido, con su botón. */
function Fila({ evento: e, cobroProximo }: { evento: Evento; cobroProximo: NonNullable<ReturnType<typeof useDiagnostico>['libre']>['cobros'] }) {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const [abierta, setAbierta] = useState(false);
  const [cuentaId, setCuentaId] = useState(() => cuentaPorDefecto(filas.cuentas));
  const [ocupado, setOcupado] = useState(false);
  const periodo = mesDe(e.fecha);
  const deuda = e.origen === 'deuda' ? filas.deudas.find((d) => d.id === e.id) : undefined;
  const gasto = e.origen === 'fijo' ? filas.gastosFijos.find((g) => g.id === e.id) : undefined;
  const hacer = async (f: () => Promise<string>, tipo: 'ok' | 'info' = 'ok') => {
    setOcupado(true);
    try {
      avisar(tipo, await f());
      setAbierta(false);
    } catch (err) {
      avisar('error', mensajeError(err));
    } finally {
      setOcupado(false);
    }
  };
  const pagar = () => hacer(async () => {
    const p = { monto: e.monto, cuentaId, periodo };
    return deuda ? pagarDeuda(filas, deuda, p) : pagarFijo(filas, gasto!, p);
  });
  const deshacer = () => hacer(async () => {
    if (deuda) {
      const pago = filas.pagosDeuda.filter((p) => p.deudaId === deuda.id && (p.periodo ?? mesDe(p.fecha)) === periodo && p.tipoLinea !== 'liquidacion').sort((a, b) => (a.creado < b.creado ? 1 : -1))[0];
      if (pago) await deshacerDeuda(filas, pago, deuda);
    } else await deshacerFijo(gasto!, periodo);
    return `${e.concepto}: pago deshecho.`;
  }, 'info');

  // Tu próximo cobro: si te depositaron antes, el dinero tiene que durar hasta el que sigue.
  const esProximoCobro = e.tipo === 'cobro' && cobroProximo?.calendario === e.fecha;
  const marcarCobro = (d: Dia | null) => hacer(async () => {
    await api.guardar('perfil', { id: 'perfil', cobroAdelantado: d });
    return d ? 'Listo: lo que puedes gastar ahora cuenta hasta tu cobro que sigue.' : 'Listo: vuelve a contar hasta este cobro.';
  });

  return (
    <div className={`cal-evento${e.pagado ? ' pagado' : ''}`}>
      <span className="cal-que"><b>{e.tipo === 'cobro' ? `Te pagan ${e.concepto}` : e.concepto}</b><b className="num">{formatoMXN(e.monto)}</b></span>
      {gasto && NO_CADA_MES.includes(gasto.frecuencia) && <span className="cal-nota">{NOMBRE_FRECUENCIA[gasto.frecuencia]}: solo si toca este mes</span>}
      {e.pagado && (deuda || gasto) && <button className="btn ghost sm" disabled={ocupado} onClick={deshacer} data-testid="cal-deshacer">Pagado, deshacer</button>}
      {!e.pagado && (deuda || gasto) && !abierta && <button className="btn sm" onClick={() => setAbierta(true)} data-testid="cal-pagar">Ya lo pagué</button>}
      {esProximoCobro && diasEntre(hoy(), e.fecha) <= 7 && (
        cobroProximo!.yaPagado
          ? <button className="btn ghost sm" disabled={ocupado} onClick={() => marcarCobro(null)}>Cobrado, deshacer</button>
          : <button className="btn sm" disabled={ocupado} onClick={() => marcarCobro(e.fecha)} data-testid="cal-cobrado">Ya me pagaron</button>
      )}
      {abierta && (
        <div className="cal-confirma">
          <label className="field">
            <span className="label">¿De dónde salió?</span>
            <select value={cuentaId} onChange={(x) => setCuentaId(x.target.value)} data-testid="cal-cuenta">
              {cuentasParaPagar(filas.cuentas).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              <option value="">Ya lo resté de mis saldos</option>
            </select>
          </label>
          <button className="btn primary sm" disabled={ocupado} onClick={pagar} data-testid="cal-confirmar">Confirmar</button>
          <button className="btn ghost sm" onClick={() => setAbierta(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
