import { useState } from 'react';
import { Ban, Check, CircleCheck, Copy, MessageSquareText, OctagonAlert, Scale, TrendingDown, TriangleAlert } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto } from '@shared/dinero';
import { NOMBRE_CLASE, senalesEspiral, type ClaseDeuda } from '@shared/deudas';
import { mensualizar } from '@shared/frecuencias';
import { nombreMes } from '@shared/fechas';
import { compararPagos } from '@shared/planDeudas';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { CampoAdornado } from '../components/Campos';
import { usePlanSalida } from './comun';
import { Liquidadas } from './QueHacer';
import { LineaCreditos } from './LineaCreditos';
import { registrarPagoDeuda } from './pagos';
import { useAvisar } from '../components/Toasts';
import { mensajeError } from '../api';
import { aTextoMonto } from '../lib/formularios';
import { hoy } from '@shared/fechas';
import type { Fila } from '@shared/db/esquema';

const ICONO = { toxica: OctagonAlert, cara: TriangleAlert, manejable: CircleCheck };
const CHIP: Record<ClaseDeuda, string> = { toxica: 'crit', cara: 'serious', manejable: 'ok' };
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Guion para pedir mejores condiciones (texto editable que la persona copia). */
function guion(d: { acreedor: string; tipo: string; saldo: number; tasa: number; pago: number; propuesto: number }): string {
  const producto = d.tipo === 'tarjeta' ? 'tarjeta de crédito' : 'crédito';
  return [
    `Hola, soy titular de la ${producto} con ${d.acreedor} (terminación ____).`,
    `Debo ${formatoMXN(d.saldo)} y pago una tasa de ${formatoPorcentaje(d.tasa)} anual. Quiero seguir pagando, pero necesito condiciones que me permitan liquidarla.`,
    'Les pido alguna de estas opciones:',
    '1. Bajar la tasa de interés.',
    `2. Un plan de pagos fijos${d.tipo === 'tarjeta' ? ' (congelar la tarjeta y convertir el saldo en mensualidades)' : ''} sin intereses moratorios ni comisiones.`,
    '3. Quitar cobros de seguros o comisiones que no pedí.',
    `Puedo pagar ${formatoMXN(d.propuesto)} al mes. ¿Qué opciones tienen para mí?`,
    'Antes de aceptar, por favor envíenme por escrito la tasa, el CAT, el número de pagos, el monto de cada uno y si se reportará como reestructura en el Buró de Crédito.',
  ].join('\n');
}

const BURO = [
  { t: 'Pagar a tiempo, aunque sea el mínimo', d: 'Mantiene tu historial limpio, pero la deuda baja muy lento y pagas muchos intereses.' },
  { t: 'Pagar tarde', d: 'Se reporta como atraso y afecta tu historial por años. Evítalo aunque sea con el mínimo.' },
  { t: 'Reestructura o plan de pagos', d: 'Queda registrado como crédito reestructurado: menos grave que un atraso, pero se ve.' },
  { t: 'Quita o pagar menos de lo que debes', d: 'Se registra como pago con descuento y es muy negativo para pedir créditos en el futuro.' },
  { t: 'Consolidar o transferir el saldo', d: 'Aparece el crédito nuevo y las tarjetas liquidadas quedan al corriente. Funciona solo si no las vuelves a usar.' },
  { t: 'Despachos que prometen "limpiar tu Buró"', d: 'Nadie puede borrar un historial verdadero. Si te cobran por hacerlo, es un fraude.' },
];

export function TusDeudas() {
  const { v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const { plan, deudas } = usePlanSalida();
  const senales = senalesEspiral(deudas, v);
  const orden = [...dx.deudas].filter((d) => d.tipo !== 'hipotecario').sort((a, b) => b.costo - a.costo);

  return (
    <>
      {senales.length > 0 && (
        <section className="card" aria-labelledby="t-espiral" data-testid="espiral">
          <div className="card-head" style={{ marginBottom: 12 }}>
            <div className="card-title">
              <span className="icon-badge crit"><TrendingDown size={18} aria-hidden="true" /></span>
              <div><h2 id="t-espiral">Señales de espiral de deuda</h2><p className="desc">Mientras sigan, ningún plan avanza: atiéndelas primero.</p></div>
            </div>
          </div>
          <ul className="checklist">
            {senales.map((s) => (
              <li key={s.senal}>
                <span className="icon-badge crit" style={{ width: 28, height: 28 }}><OctagonAlert size={15} aria-hidden="true" /></span>
                <span><b>{s.titulo}</b><span className="small muted" style={{ display: 'block' }}>{s.detalle}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="stack">
        {orden.map((d) => {
          const fila = deudas.find((x) => x.id === d.id)!;
          const enPlan = plan.porDeuda.find((x) => x.id === d.id);
          const I = ICONO[d.clase];
          return (
            <article key={d.id} className={`card debt-card ${d.clase}`} data-testid={`deuda-card-${d.id}`}>
              <div className="debt-card-head">
                <h3>{d.acreedor}</h3>
                <span className={`chip ${CHIP[d.clase]}`}><I aria-hidden="true" />{NOMBRE_CLASE[d.clase]} · {formatoPorcentaje(d.costo)}</span>
                {d.totalero && <span className="chip ok"><Check aria-hidden="true" />La pagas completa</span>}
              </div>
              <div className="stats" style={{ marginTop: 12 }}>
                <div className="stat"><div className="label">Debes</div><div className="value">{formatoMXN(d.saldo)}</div></div>
                <div className="stat"><div className="label">Pago al mes</div><div className="value">{formatoMXN(d.pagoMensual)}</div><div className="foot">{fila.periodicidad === 'quincenal' ? `${formatoMXN(fila.pagoMinimo)} cada quincena` : 'mínimo'}</div></div>
                <div className="stat"><div className="label">La liquidas en</div><div className="value">{enPlan?.fecha ? mayuscula(nombreMes(enPlan.fecha)) : d.totalero ? 'Cada mes' : '—'}</div><div className="foot">{enPlan?.intereses ? `${formatoMXN(enPlan.intereses)} de intereses` : ''}</div></div>
              </div>
              {d.tipo === 'tarjeta' && !d.totalero && (
                <div className="notice warn" style={{ marginTop: 12 }}>
                  <Ban size={17} color="var(--warn-ink)" aria-hidden="true" />
                  <p className="small"><b>Regla del totalero:</b> no la uses para compras nuevas hasta liquidarla. Después, úsala solo si la pagas completa cada mes.</p>
                </div>
              )}
              {d.interesesFijos && <p className="small muted" style={{ marginTop: 10 }}>Los intereses ya vienen en el saldo: pagarle antes no te ahorra intereses, por eso queda al final del plan.</p>}
              {d.tipo !== 'tarjeta' && <LineaCreditos deuda={filas.deudas.find((x) => x.id === d.id)!} />}
              <YaLaLiquide deuda={filas.deudas.find((x) => x.id === d.id)!} />
              {!d.totalero && <SiPagoMas d={fila} />}
              {!d.totalero && <Guion texto={guion({ acreedor: d.acreedor, tipo: d.tipo, saldo: d.saldo, tasa: fila.tasaAnual, pago: d.pagoMensual, propuesto: d.pagoMensual })} />}
            </article>
          );
        })}
      </div>
      <Liquidadas enTarjeta />
      <section className="card" aria-labelledby="t-buro">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Scale size={18} aria-hidden="true" /></span>
            <div><h2 id="t-buro">Cómo afecta cada opción tu Buró de Crédito</h2><p className="desc">Información general, no asesoría legal.</p></div>
          </div>
        </div>
        <div className="buro-grid">
          {BURO.map((b) => (
            <div key={b.t} className="card-inset"><b>{b.t}</b><p className="small muted" style={{ marginTop: 4 }}>{b.d}</p></div>
          ))}
        </div>
      </section>
    </>
  );
}

function SiPagoMas({ d }: { d: ReturnType<typeof usePlanSalida>['deudas'][number] }) {
  const { v } = useDatos();
  const [texto, setTexto] = useState('');
  const minimo = mensualizar(d.pagoMinimo, d.periodicidad);
  const x = leerMonto(texto);
  const r = x !== null && x > 0 ? compararPagos({ id: d.id, nombre: d.acreedor, saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, interesesFijos: d.interesesFijos }, minimo, x, { ivaIntereses: v.iva_intereses }) : null;
  return (
    <details className="tool" data-testid={`si-pago-mas-${d.id}`}>
      <summary><TrendingDown size={16} aria-hidden="true" />¿Y si pago más que el mínimo?</summary>
      <div className="tool-body">
        <label className="field" style={{ maxWidth: 260 }}>
          <span className="label">Pago al mes</span>
          <CampoAdornado pre="$" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={(minimo / 100).toLocaleString('es-MX')} data-testid={`si-pago-${d.id}`} />
        </label>
        {r && (
          <div className="compare" style={{ marginTop: 12 }}>
            <div className="card-inset"><span className="small muted">Pagando el mínimo ({formatoMXN(minimo)})</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{r.a.meses !== null ? `${r.a.meses} meses` : 'No se liquida'}</b><span className="small">{r.a.meses !== null ? `${formatoMXN(r.a.costoFinanciero)} de intereses` : 'Los intereses ganan'}</span></div>
            <div className="card-inset"><span className="small muted">Pagando {formatoMXN(x!)}</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{r.b.meses !== null ? `${r.b.meses} meses` : 'No se liquida'}</b><span className="small">{r.b.meses !== null ? `${formatoMXN(r.b.costoFinanciero)} de intereses` : 'Los intereses ganan'}</span></div>
          </div>
        )}
        {r && r.ahorro !== null && r.ahorro > 0 && <p className="savings" style={{ marginTop: 10 }} data-testid={`si-pago-ahorro-${d.id}`}>Terminas {r.mesesMenos} meses antes y te ahorras {formatoMXN(r.ahorro)} de intereses.</p>}
        {r && r.a.meses === null && r.b.meses !== null && <p className="savings" style={{ marginTop: 10 }} data-testid={`si-pago-ahorro-${d.id}`}>Con el mínimo nunca terminas; con {formatoMXN(x!)} la liquidas en {r.b.meses} meses.</p>}
      </div>
    </details>
  );
}

function Guion({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <details className="tool">
      <summary><MessageSquareText size={16} aria-hidden="true" />Guion para negociar con el banco</summary>
      <div className="tool-body">
        <pre className="guion">{texto}</pre>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* sin portapapeles: el texto se puede seleccionar */ } }}>
            {copiado ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copiado ? 'Copiado' : 'Copiar guion'}
          </button>
          <span className="small faint">Llama al área de retención o de cobranza preventiva, pide número de folio y no aceptes nada sin verlo por escrito. Si hay abusos, acude a CONDUSEF.</span>
        </div>
      </div>
    </details>
  );
}

/** "Ya la liquidé": la deuda pasa a tus logros (y, si quieres, el pago sale de una de tus cuentas). */
function YaLaLiquide({ deuda }: { deuda: Fila<'deudas'> }) {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState(false);
  const [cuentaId, setCuentaId] = useState('');
  const [monto, setMonto] = useState(aTextoMonto(deuda.saldo));
  const [ocupado, setOcupado] = useState(false);
  const cuentas = filas.cuentas.filter((c) => !c.archivada && c.tipo !== 'credito' && !c.restringida);
  const confirmar = async () => {
    const m = leerMonto(monto);
    if (m === null || m < 0) return avisar('error', 'Escribe el monto con que la liquidaste.');
    setOcupado(true);
    try {
      await registrarPagoDeuda({ deuda, cuentaId: cuentaId || null, monto: m, fecha: hoy(), categorias: filas.categorias, cuentas: filas.cuentas, liquida: true });
      avisar('ok', `¡Liquidaste ${deuda.acreedor}! Su pago ya no cuenta en tu plan; ese dinero pasa a tu siguiente deuda.`);
    } catch (e) {
      avisar('error', mensajeError(e));
      setOcupado(false);
    }
  };
  if (!abierto) {
    return (
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn sm" onClick={() => setAbierto(true)} data-testid={`liquide-${deuda.id}`}><Check size={14} aria-hidden="true" />Ya la liquidé</button>
      </div>
    );
  }
  return (
    <div className="card-inset" style={{ marginTop: 12 }} data-testid="form-liquide">
      <p className="small" style={{ marginBottom: 10 }}><b>¡Felicidades!</b> Queda en tus logros y sale de tu plan. Si el dinero salió de una cuenta que tienes en la app, elígela para que se descuente.</p>
      <div className="form-grid" style={{ marginTop: 0 }}>
        <label className="field">
          <span className="label">Pagaste desde</span>
          <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} data-testid="liquide-cuenta">
            <option value="">No descontar (ya actualicé mis saldos)</option>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="label">Con cuánto la liquidaste</span>
          <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} />
        </label>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary sm" disabled={ocupado} onClick={confirmar} data-testid="liquide-confirmar">Confirmar</button>
        <button className="btn ghost sm" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
    </div>
  );
}
