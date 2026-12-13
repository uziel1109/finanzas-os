// Fondo de emergencia: meta (3 a 6 meses de gastos esenciales), avance, fecha estimada, dónde guardarlo y cuándo usarlo.
import { CircleCheck, Landmark, OctagonAlert, PiggyBank, ShieldCheck } from 'lucide-react';
import { formatoMXN } from '@shared/dinero';
import { nombreMes } from '@shared/fechas';
import { planFondo } from '@shared/fondo';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { usePlanSalida } from '../deudas/comun';
import { useAvisar } from '../components/Toasts';
import { Encabezado, mayuscula, PideDiagnostico } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';

const DONDE = [
  { t: 'Cuenta de ahorro separada', d: 'En un banco, distinta a la de tu nómina para no gastarlo. Protección IPAB hasta 400,000 UDIS por persona y por banco.', ok: true },
  { t: 'BONDDIA o Cetes a 28 días', d: 'En Cetesdirecto: deuda del Gobierno, rinde más que una cuenta y BONDDIA se vende cualquier día hábil.', ok: true },
  { t: 'SOFIPO autorizada', d: 'Rinde más, con PROSOFIPO hasta 25,000 UDIS por persona y por SOFIPO. Revisa que esté autorizada por la CNBV y no pongas todo en una sola.', ok: true },
  { t: 'Acciones, ETF o criptomonedas', d: 'No: su valor sube y baja. Justo cuando lo necesitas podría valer menos.', ok: false },
  { t: 'Plazos largos o PPR', d: 'No: no puedes sacarlo cuando surge la emergencia sin perder rendimiento o pagar impuestos.', ok: false },
];

export function Fondo({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { dx, filas, saldos } = useDiagnostico();
  const { plan } = usePlanSalida();
  const avisar = useAvisar();
  const cab = <Encabezado icono={ShieldCheck} grupo="Tu camino · Etapa 3" titulo="Fondo de emergencia" sub="Tu red de seguridad: dinero para un imprevisto real sin volver a endeudarte. Primero un colchón de 1 mes; después, de 3 a 6 meses." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Con tus gastos esenciales calculo cuánto necesitas." /></div>;
  const etapa = dx.etapa.etapa;
  const aportacion = etapa === 2 ? 0 : Math.max(0, dx.superavit);
  const f = planFondo({ esenciales: dx.esenciales, actual: dx.fondoLiquido, mesesObjetivo: perfil.mesesFondoObjetivo, aportacionMensual: aportacion, estabilidad: perfil.estabilidadIngreso, mes: dx.mes, v });
  const colchones = filas.cuentas.filter((c) => c.esColchon && !c.archivada);
  const opciones = Array.from({ length: v.fondo_meses_max - v.fondo_meses_min + 1 }, (_, i) => v.fondo_meses_min + i);
  const despuesDeudas = etapa === 2 && plan.pagoMensual > 0 && f.falta > 0 ? Math.ceil(f.falta / plan.pagoMensual) : null;

  return (
    <div className="page">
      {cab}
      <section className="result-hero" aria-live="polite">
        <div className="ring-row">
          <div className="ring big-ring" style={{ ['--p' as string]: Math.round(f.avance * 100) }} aria-hidden="true"><span>{Math.round(f.avance * 100)} %</span></div>
          <div>
            <span className="micro">Tu fondo cubre</span>
            <div className="big display" data-testid="fondo-meses">{f.mesesCubiertos.toLocaleString('es-MX')} {f.mesesCubiertos === 1 ? 'mes' : 'meses'}</div>
            <p className="lead">{formatoMXN(dx.fondoLiquido)} de {formatoMXN(f.objetivo)} ({f.meses} meses de {formatoMXN(dx.esenciales)} de gastos esenciales).</p>
          </div>
        </div>
        <div className="stats">
          <div className="stat"><div className="label">Te falta</div><div className="value" data-testid="fondo-falta">{formatoMXN(f.falta)}</div></div>
          <div className="stat"><div className="label">Apartando al mes</div><div className="value">{formatoMXN(aportacion)}</div><div className="foot">{etapa === 2 ? 'después de saldar tus deudas caras' : 'tu sobrante del diagnóstico'}</div></div>
          <div className="stat"><div className="label">Lo completas en</div><div className="value">{f.fechaMeta ? mayuscula(nombreMes(f.fechaMeta)) : despuesDeudas !== null && plan.fechaLibre ? `${despuesDeudas} meses después` : f.falta === 0 ? '¡Listo!' : '—'}</div><div className="foot">{despuesDeudas !== null ? `de liquidar tus deudas, con los ${formatoMXN(plan.pagoMensual)} que hoy les pagas` : f.mesesParaMeta ? `${f.mesesParaMeta} meses` : ''}</div></div>
        </div>
        <div style={{ marginTop: 12 }}><Etiqueta tipo="CALCULO" formula="Meta = gastos esenciales al mes × meses elegidos. Avance = dinero en cuentas marcadas como colchón ÷ meta." supuestos={['Gastos esenciales: fijos esenciales + variables necesarios + mínimos de deudas.']} /></div>
      </section>

      <div className="grid2">
        <section className="card" aria-labelledby="t-meses">
          <h2 id="t-meses" style={{ fontSize: 17 }}>¿Cuántos meses?</h2>
          <p className="small muted" style={{ margin: '6px 0 12px' }}>Recomendado para ti: {f.recomendados} meses ({perfil.estabilidadIngreso === 'variable' ? 'ingreso variable' : 'ingreso estable'}). Si en casa hay un solo ingreso o tu trabajo es inestable, elige más.</p>
          <div className="seg" role="group" aria-label="Meses del fondo">
            {opciones.map((m) => (
              <button key={m} aria-pressed={perfil.mesesFondoObjetivo === m} onClick={() => api.guardar('perfil', { id: 'perfil', mesesFondoObjetivo: m }).catch((e) => avisar('error', mensajeError(e)))} data-testid={`fondo-${m}`}>{m}</button>
            ))}
          </div>
        </section>
        <section className="card" aria-labelledby="t-cuentas-colchon">
          <h2 id="t-cuentas-colchon" style={{ fontSize: 17 }}>Dónde lo tienes</h2>
          {colchones.length === 0 ? (
            <p className="small muted" style={{ marginTop: 8 }}>Aún no marcas ninguna cuenta como colchón. Agrégala en el diagnóstico (paso "Tu dinero") o en Movimientos.</p>
          ) : (
            <ul className="mov-lista" style={{ marginTop: 8 }}>
              {colchones.map((c) => <li key={c.id} className="mov"><PiggyBank size={16} aria-hidden="true" className="faint" /><div className="mov-txt"><b>{c.nombre}</b></div><span className="display num">{formatoMXN(saldos.get(c.id) ?? 0)}</span></li>)}
            </ul>
          )}
          <button className="btn sm" style={{ marginTop: 12 }} onClick={() => ir('movimientos')}>Registrar una transferencia al fondo</button>
        </section>
      </div>

      <section className="card" aria-labelledby="t-donde">
        <div className="card-head"><div className="card-title"><span className="icon-badge"><Landmark size={18} aria-hidden="true" /></span><div><h2 id="t-donde">Dónde guardarlo</h2><p className="desc">Disponible en días, protegido y separado de tu gasto diario. Información general: confirma condiciones con cada institución.</p></div></div></div>
        <div className="buro-grid">
          {DONDE.map((d) => (
            <div key={d.t} className="card-inset">
              <span className={`chip ${d.ok ? 'ok' : 'crit'}`}>{d.ok ? <CircleCheck aria-hidden="true" /> : <OctagonAlert aria-hidden="true" />}{d.ok ? 'Sí' : 'No'}</span>
              <b style={{ display: 'block', marginTop: 8 }}>{d.t}</b>
              <p className="small muted" style={{ marginTop: 4 }}>{d.d}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="card" aria-labelledby="t-cuando">
        <h2 id="t-cuando" style={{ fontSize: 17 }}>Cuándo sí usarlo</h2>
        <ul className="checklist" style={{ marginTop: 10 }}>
          {['Pierdes tu empleo o bajan tus ingresos.', 'Una emergencia médica o de salud.', 'Una reparación indispensable (casa, auto con el que trabajas).', 'No: vacaciones, ofertas, regalos ni pagar una tarjeta que volverás a usar.'].map((t, i) => (
            <li key={t} className={i < 3 ? '' : 'no'}><span className="check-ico" aria-hidden="true">{i < 3 ? <CircleCheck size={13} strokeWidth={3} /> : '×'}</span><span>{t}</span></li>
          ))}
        </ul>
        <p className="small faint" style={{ marginTop: 10 }}>Si lo usas, tu prioridad vuelve a ser reponerlo antes de seguir con lo demás.</p>
      </section>
    </div>
  );
}
