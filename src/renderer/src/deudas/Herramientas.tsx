import { useMemo, useState } from 'react';
import { CircleCheck, Combine, OctagonAlert, ShoppingBag, TriangleAlert } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto } from '@shared/dinero';
import { evaluarConsolidacion } from '@shared/consolidacion';
import { evaluarNuevoMsi } from '@shared/diagnostico';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { Estado, type NivelEstado } from '../components/Estado';
import { Etiqueta } from '../components/Etiqueta';
import { leerPorcentaje } from '../lib/formularios';
import { usePlanSalida } from './comun';

const NIVEL: Record<string, NivelEstado> = { sano: 'ok', alerta: 'warn', critico: 'crit', sinDatos: 'none' };
const TEXTO: Record<string, string> = { sano: 'Sano', alerta: 'Alerta', critico: 'Crítico', sinDatos: 'Sin datos' };

export function Herramientas() {
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <Consolidacion />
      <NuevoMsi />
    </div>
  );
}

function Consolidacion() {
  const { v } = useDatos();
  const { dx } = useDiagnostico();
  const { plan } = usePlanSalida();
  const [elegidas, setElegidas] = useState<Set<string>>(() => new Set(dx.deudas.filter((d) => d.clase !== 'manejable' && plan.deudas.some((p) => p.id === d.id)).map((d) => d.id)));
  const [tasa, setTasa] = useState('');
  const [plazo, setPlazo] = useState('24');
  const [comision, setComision] = useState('0');
  const [iva, setIva] = useState(true);
  const t = leerPorcentaje(tasa, { permitirCero: true });
  const n = Number(plazo);
  const c = leerPorcentaje(comision || '0', { permitirCero: true, max: 50 });
  const deudas = plan.deudas.filter((d) => elegidas.has(d.id));
  const r = useMemo(
    () => (t !== null && Number.isInteger(n) && n >= 1 && n <= 120 && c !== null && deudas.length ? evaluarConsolidacion({ deudas, tasaAnual: t, cobraIva: iva, plazoMeses: n, comision: c, ivaIntereses: v.iva_intereses }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, n, c, iva, deudas.map((d) => d.id).join(','), v.iva_intereses],
  );
  return (
    <section className="card" aria-labelledby="t-consolidar" data-testid="consolidacion">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><Combine size={18} aria-hidden="true" /></span>
          <div><h2 id="t-consolidar">¿Me conviene consolidar o transferir el saldo?</h2><p className="desc">Compara un crédito nuevo contra seguir pagando lo mismo a tus deudas actuales.</p></div>
        </div>
      </div>
      <div className="stack" style={{ gap: 6 }}>
        <span className="label small" style={{ fontWeight: 650, color: 'var(--ink-2)' }}>Deudas que pasarías al crédito nuevo</span>
        {plan.deudas.map((d) => (
          <label key={d.id} className="row" style={{ gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={elegidas.has(d.id)} onChange={(e) => setElegidas((s) => { const x = new Set(s); if (e.target.checked) x.add(d.id); else x.delete(d.id); return x; })} style={{ width: 18, height: 18, accentColor: 'var(--brand)' }} />
            <span>{d.nombre}</span>
            <span className="small faint">{formatoMXN(d.saldo)} · {formatoPorcentaje(d.tasaAnual)}</span>
          </label>
        ))}
      </div>
      <div className="form-grid" style={{ marginTop: 14 }}>
        <label className="field"><span className="label">Tasa anual del crédito nuevo</span><CampoAdornado suf="%" value={tasa} onChange={(e) => setTasa(e.target.value)} placeholder="Ej. 30" data-testid="consolidar-tasa" /></label>
        <label className="field"><span className="label">Plazo</span><CampoAdornado suf="meses" value={plazo} onChange={(e) => setPlazo(e.target.value)} data-testid="consolidar-plazo" /></label>
        <label className="field"><span className="label">Comisión por apertura</span><CampoAdornado suf="%" value={comision} onChange={(e) => setComision(e.target.value)} /></label>
      </div>
      <Interruptor activo={iva} cambiar={setIva} texto="Cobra IVA sobre intereses" />
      {r && (
        <div className="stack" style={{ gap: 10, marginTop: 6 }} data-testid="consolidar-resultado">
          <div className="compare">
            <div className="card-inset"><span className="small muted">Crédito nuevo</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{formatoMXN(r.pagoMensual)}/mes</b><span className="small">{r.meses} meses · cuesta {formatoMXN(r.costoNuevo)}</span></div>
            <div className="card-inset"><span className="small muted">Seguir igual, pagando lo mismo</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{r.mesesActual !== null ? `${r.mesesActual} meses` : 'No se liquida'}</b><span className="small">{r.costoActual !== null ? `cuesta ${formatoMXN(r.costoActual)}` : 'los intereses ganan'}</span></div>
          </div>
          {r.conviene ? (
            <div className="savings" data-testid="consolidar-veredicto"><CircleCheck size={20} aria-hidden="true" /><span>Conviene{r.ahorro !== null ? `: te ahorras ${formatoMXN(r.ahorro)}` : ''}. Solo si cancelas o congelas las tarjetas que liquidas.</span></div>
          ) : (
            <div className="notice crit" data-testid="consolidar-veredicto"><OctagonAlert size={18} color="var(--crit-ink)" aria-hidden="true" /><p className="small"><b>No conviene:</b> el crédito nuevo cuesta {formatoMXN(-(r.ahorro ?? 0))} más que seguir con tus deudas.</p></div>
          )}
          <Etiqueta tipo="ESTIMACION" formula="Crédito nuevo: pago fijo (amortización francesa) con la tasa, el IVA y el plazo; costo = intereses + IVA + comisión. Seguir igual: tus deudas con avalancha pagando ese mismo monto al mes." supuestos={['Pide por escrito el CAT y todas las comisiones antes de firmar.', 'Si vuelves a usar las tarjetas, la deuda se duplica.']} />
        </div>
      )}
    </section>
  );
}

function NuevoMsi() {
  const { v } = useDatos();
  const { dx } = useDiagnostico();
  const [texto, setTexto] = useState('');
  const [meses, setMeses] = useState('12');
  const m = leerMonto(texto);
  const r = m !== null && m > 0 ? evaluarNuevoMsi(dx, m, v) : null;
  return (
    <section className="card" aria-labelledby="t-msi" data-testid="nuevo-msi">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge warn"><ShoppingBag size={18} aria-hidden="true" /></span>
          <div><h2 id="t-msi">¿Acepto otra compra a meses sin intereses?</h2><p className="desc">Los MSI son pagos fijos: revisa cómo quedarían tus gastos fijos antes de aceptar.</p></div>
        </div>
      </div>
      <div className="form-grid">
        <label className="field"><span className="label">Mensualidad</span><CampoAdornado pre="$" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej. 800" data-testid="msi-mensualidad" /></label>
        <label className="field"><span className="label">Número de meses</span><CampoAdornado suf="meses" value={meses} onChange={(e) => setMeses(e.target.value)} /></label>
      </div>
      {r && (
        <div className="stack" style={{ gap: 10, marginTop: 14 }}>
          <div className="compare">
            <div className="card-inset"><span className="small muted">Gastos fijos / ingreso</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{r.fijosAntes !== null ? formatoPorcentaje(r.fijosAntes) : '—'} → {r.fijosDespues !== null ? formatoPorcentaje(r.fijosDespues) : '—'}</b><Estado nivel={NIVEL[r.estadoFijos]} texto={TEXTO[r.estadoFijos]} /></div>
            <div className="card-inset"><span className="small muted">Pagos de deuda / ingreso</span><b className="display" style={{ display: 'block', fontSize: 20 }}>{r.consumoDespues !== null ? formatoPorcentaje(r.consumoDespues) : '—'}</b><Estado nivel={NIVEL[r.estadoConsumo]} texto={TEXTO[r.estadoConsumo]} /></div>
          </div>
          {r.aceptable ? (
            <div className="savings" data-testid="msi-veredicto"><CircleCheck size={20} aria-hidden="true" /><span>Tus indicadores siguen sanos. Total de la compra: {formatoMXN(m! * (Number(meses) || 0))}.</span></div>
          ) : (
            <div className="notice warn" data-testid="msi-veredicto"><TriangleAlert size={18} color="var(--warn-ink)" aria-hidden="true" /><p className="small"><b>Mejor no por ahora:</b> esta mensualidad te saca del rango sano por {Number(meses) || 0} meses y retrasa tu salida de deudas.</p></div>
          )}
        </div>
      )}
    </section>
  );
}
