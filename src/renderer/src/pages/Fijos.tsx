// Análisis de gastos fijos: semáforo de vivienda y telecomunicaciones, sugerencias con su ahorro, detalle de cada
// plan (GB, uso real, renovación), guion para retención y "marcar como hecho" (actualiza el gasto y anota el recorte).
import { useMemo, useState } from 'react';
import { BellRing, Check, ChevronDown, CircleCheck, MessageSquareText, PiggyBank, Receipt, Scissors } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto, sumar, type Centavos } from '@shared/dinero';
import { formatoFecha, hoy, mesDe, nombreMes } from '@shared/fechas';
import { mensualizar, NOMBRE_FRECUENCIA } from '@shared/frecuencias';
import { analizarFijos, guionRetencion, type Sugerencia } from '@shared/fijos';
import { planDeSalida } from '@shared/salida';
import type { Fila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { usePlanSalida } from '../deudas/comun';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado } from '../components/Campos';
import { BotonCopiar, Encabezado, mayuscula, PideDiagnostico, Vacio } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { Estado, type NivelEstado } from '../components/Estado';

const NIVEL: Record<string, NivelEstado> = { sano: 'ok', alerta: 'warn', critico: 'crit', sinDatos: 'none' };
const TEXTO: Record<string, string> = { sano: 'Sano', alerta: 'Alerta', critico: 'Crítico', sinDatos: 'Sin datos' };

export function Fijos({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const recortes = useTabla('recortes').filas ?? [];
  const cab = <Encabezado icono={Receipt} grupo="Día a día" titulo="Gastos fijos" sub="Lo que pagas cada mes sin pensarlo. Aquí está el dinero más fácil de recuperar: una llamada y se ahorra cada mes." />;
  const fijos = filas.gastosFijos.filter((g) => g.ambito === 'personal');
  const a = useMemo(
    () => analizarFijos(fijos.map((g) => ({ id: g.id, nombre: g.nombre, categoria: g.categoria, monto: g.monto, frecuencia: g.frecuencia, activo: g.activo, detallePlan: g.detallePlan as never, usoReal: g.usoReal as never, ultimoUso: g.ultimoUso, renovacion: g.renovacion, finContrato: g.finContrato })), dx.ingresoNeto, hoy(), v),
    [fijos, dx.ingresoNeto, v],
  );
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Captura tus gastos fijos en el diagnóstico para analizarlos." /></div>;
  if (!fijos.length) return <div className="page">{cab}<Vacio icono={Receipt} titulo="Sin gastos fijos" texto="Agrega renta, servicios, celular, internet y suscripciones en el diagnóstico."><button className="btn primary" onClick={() => ir('diagnostico', 2)}>Agregar gastos fijos</button></Vacio></div>;
  const liberado = sumar(recortes.filter((r) => r.activo && r.origen?.startsWith('fijo')).map((r) => r.montoMensual));
  const hechas = new Set(recortes.map((r) => r.origen));
  // Lo que ya hiciste no cuenta otra vez en "podrías liberar".
  const porLiberar = sumar(a.sugerencias.filter((s) => !hechas.has(`fijo:${s.id}`)).map((s) => s.ahorroMensual ?? 0));

  return (
    <div className="page">
      {cab}
      <Hero ahorro={porLiberar} liberado={liberado} />
      <div className="grid2">
        {(['vivienda', 'telecom'] as const).map((k) => {
          const g = a[k];
          return (
            <section key={k} className="card" data-testid={`semaforo-${k}`}>
              <div className="card-head" style={{ marginBottom: 8 }}>
                <h2 style={{ fontSize: 17 }}>{k === 'vivienda' ? 'Vivienda' : 'Celular, internet, TV y streaming'}</h2>
                <Estado nivel={NIVEL[g.estado]} texto={TEXTO[g.estado]} />
              </div>
              <div className="display" style={{ fontSize: 30, fontWeight: 700 }}>{formatoMXN(g.mensual)}<span className="small faint" style={{ fontWeight: 500 }}> al mes</span></div>
              <p className="small muted">{g.pct !== null ? `${formatoPorcentaje(g.pct)} de tu ingreso; lo sano es hasta ${formatoPorcentaje(g.sano, 0)}.` : 'Captura tu ingreso para compararlo.'}</p>
            </section>
          );
        })}
      </div>
      {a.avisos.length > 0 && (
        <div className="notice warn" data-testid="avisos-renovacion">
          <BellRing size={18} aria-hidden="true" color="var(--warn-ink)" />
          <div className="small">{a.avisos.map((x) => <p key={x.gastoId + x.fecha}>{x.texto} ({formatoFecha(x.fecha)})</p>)}</div>
        </div>
      )}
      <section className="card" aria-labelledby="t-sug">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge brand"><Scissors size={18} aria-hidden="true" /></span>
            <div><h2 id="t-sug">Dónde recortar</h2><p className="desc">Propuestas, no órdenes. Cuando lo hagas, márcalo: actualizo el gasto y anoto lo que liberaste.</p></div>
          </div>
        </div>
        {a.sugerencias.length === 0 ? (
          <p className="muted">No encontré recortes evidentes. Completa el detalle de tus planes (GB, si los usas) para afinar el análisis.</p>
        ) : (
          <ul className="sug-list" data-testid="sugerencias-fijos">
            {a.sugerencias.map((s) => <SugerenciaFila key={s.id} s={s} fijo={fijos.find((g) => g.id === s.gastoId) ?? null} hecho={hechas.has(`fijo:${s.id}`)} />)}
          </ul>
        )}
      </section>
      <section className="card" aria-labelledby="t-lista-fijos">
        <div className="card-head">
          <div><h2 id="t-lista-fijos">Tus gastos fijos</h2><p className="desc">Abre cada uno para anotar qué incluye y cuánto lo usas: así las sugerencias son más precisas.</p></div>
          <span className="small faint">Total: {formatoMXN(a.total)} al mes</span>
        </div>
        <ul className="fijos-lista">
          {fijos.map((g) => <DetalleFijo key={g.id} g={g} ingreso={dx.ingresoNeto} />)}
        </ul>
      </section>
    </div>
  );
}

function Hero({ ahorro, liberado }: { ahorro: Centavos; liberado: Centavos }) {
  const { perfil, v } = useDatos();
  const { dx } = useDiagnostico();
  const { plan, extra, deudas, esperar } = usePlanSalida();
  const conAhorro = useMemo(() => {
    if (!ahorro || !deudas.length) return null;
    const clases = new Map(dx.deudas.map((d) => [d.id, d.clase]));
    return planDeSalida({ deudas, clases, extra: extra + ahorro, estrategia: perfil.estrategiaDeudas, mesesSoloMinimos: esperar ? dx.mesesParaColchon! : 0, mes: dx.mes, ivaIntereses: v.iva_intereses });
  }, [ahorro, deudas, extra, dx, perfil.estrategiaDeudas, esperar, v.iva_intereses]);
  const meses = conAhorro && plan.elegido.meses !== null && conAhorro.elegido.meses !== null ? plan.elegido.meses - conAhorro.elegido.meses : null;
  return (
    <section className="result-hero" aria-live="polite">
      <span className="micro">Podrías liberar</span>
      <div className="big display" data-testid="ahorro-fijos">{formatoMXN(ahorro)} al mes</div>
      <p className="lead">
        {formatoMXN(ahorro * 12)} al año.{' '}
        {conAhorro && meses !== null && meses > 0 ? `Si lo mandas a tus deudas, sales ${meses} ${meses === 1 ? 'mes' : 'meses'} antes (${mayuscula(nombreMes(conAhorro.fechaLibre!))}) y te ahorras ${formatoMXN(plan.elegido.costoFinanciero - conAhorro.elegido.costoFinanciero)} de intereses.` : 'Ese dinero puede ir a tu fondo de emergencia o a invertir.'}
      </p>
      {liberado > 0 && (
        <div className="row" style={{ marginTop: 12 }}>
          <span className="chip on-deep"><CircleCheck aria-hidden="true" />Ya liberaste {formatoMXN(liberado)} al mes</span>
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        <Etiqueta tipo="ESTIMACION" formula="Suma de los ahorros de cada sugerencia. Los planes más chicos se estiman en 30 % menos." supuestos={['Precios de hoy.', 'Revisa penalizaciones antes de cancelar un contrato.']} />
      </div>
    </section>
  );
}

function SugerenciaFila({ s, fijo, hecho }: { s: Sugerencia; fijo: Fila<'gastosFijos'> | null; hecho: boolean }) {
  const { dx } = useDiagnostico();
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState('');
  const [cancelar, setCancelar] = useState(false);
  const etapa = dx.etapa.etapa;
  const destino = etapa <= 2 ? 'deudas' : etapa === 3 ? 'fondo' : 'inversion';
  const telecom = fijo?.categoria === 'telecom';

  const confirmar = async () => {
    try {
      let liberado: Centavos | null = null;
      if (fijo) {
        const antes = mensualizar(fijo.monto, fijo.frecuencia);
        if (cancelar) {
          await api.guardar('gastosFijos', { id: fijo.id, activo: false });
          liberado = antes;
        } else {
          const n = leerMonto(nuevo);
          if (n === null || n < 0) return avisar('error', 'Escribe el nuevo monto.');
          await api.guardar('gastosFijos', { id: fijo.id, monto: n });
          liberado = Math.max(0, antes - mensualizar(n, fijo.frecuencia));
        }
      } else {
        liberado = leerMonto(nuevo);
        if (liberado === null || liberado <= 0) return avisar('error', 'Escribe cuánto liberaste al mes.');
      }
      await api.guardar('recortes', { descripcion: s.titulo, montoMensual: liberado, desde: mesDe(hoy()), destino, origen: `fijo:${s.id}` });
      avisar('ok', `¡Bien! Liberaste ${formatoMXN(liberado)} al mes. Mándalos a ${destino === 'deudas' ? 'tu deuda prioritaria' : destino === 'fondo' ? 'tu fondo de emergencia' : 'tu inversión'}.`);
      setAbierto(false);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <li className={`sug${hecho ? ' hecho' : ''}`} data-testid={`sug-${s.id}`}>
      <div className="sug-top">
        <div style={{ flex: 1 }}>
          <b>{s.titulo}</b>
          <p className="small muted">{s.detalle}</p>
        </div>
        <div className="sug-v">
          {s.ahorroMensual !== null && <span className="display num">{formatoMXN(s.ahorroMensual)}<span className="small faint">/mes</span></span>}
          <span className="tag-static">{s.etiqueta === 'CALCULO' ? 'CÁLCULO' : 'ESTIMACIÓN'}</span>
        </div>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        {hecho ? <span className="chip ok"><Check aria-hidden="true" />Hecho</span> : <button className="btn sm" onClick={() => setAbierto(!abierto)} data-testid={`hecho-${s.id}`}><CircleCheck size={14} aria-hidden="true" />Marcar como hecho</button>}
        {telecom && fijo && (
          <details className="tool" style={{ marginTop: 0, flex: '1 1 260px' }}>
            <summary><MessageSquareText size={16} aria-hidden="true" />Guion para el área de retención</summary>
            <div className="tool-body">
              <pre className="guion">{guionRetencion(fijo.nombre, mensualizar(fijo.monto, fijo.frecuencia))}</pre>
              <div className="row" style={{ marginTop: 8 }}><BotonCopiar texto={guionRetencion(fijo.nombre, mensualizar(fijo.monto, fijo.frecuencia))} etiqueta="Copiar guion" /></div>
            </div>
          </details>
        )}
      </div>
      {abierto && (
        <div className="card-inset" style={{ marginTop: 10 }}>
          {fijo ? (
            <div className="row">
              <label className="field" style={{ maxWidth: 200 }}>
                <span className="label">Nuevo monto ({NOMBRE_FRECUENCIA[fijo.frecuencia].toLowerCase()})</span>
                <CampoAdornado pre="$" value={nuevo} onChange={(e) => setNuevo(e.target.value)} disabled={cancelar} data-testid={`nuevo-${s.id}`} />
              </label>
              <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={cancelar} onChange={(e) => setCancelar(e.target.checked)} />Lo cancelé</label>
              <button className="btn primary sm" onClick={confirmar} data-testid={`confirmar-${s.id}`}>Guardar</button>
            </div>
          ) : (
            <div className="row">
              <label className="field" style={{ maxWidth: 220 }}>
                <span className="label">¿Cuánto liberaste al mes?</span>
                <CampoAdornado pre="$" value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder={s.ahorroMensual ? (s.ahorroMensual / 100).toLocaleString('es-MX') : ''} />
              </label>
              <button className="btn primary sm" onClick={confirmar}>Guardar</button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function DetalleFijo({ g, ingreso }: { g: Fila<'gastosFijos'>; ingreso: Centavos }) {
  const avisar = useAvisar();
  const mensual = mensualizar(g.monto, g.frecuencia);
  const plan = (g.detallePlan ?? {}) as { gb?: number | null };
  const uso = (g.usoReal ?? {}) as { gbUsados?: number | null; usa?: boolean | null };
  const guardar = async (cambios: Partial<Fila<'gastosFijos'>>) => {
    try {
      await api.guardar('gastosFijos', { id: g.id, ...cambios });
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  const num = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')));
  return (
    <li>
      <details className="fijo-det" data-testid={`fijo-${g.nombre}`}>
        <summary>
          <span className="fijo-n"><b>{g.nombre}</b><span className="small faint">{NOMBRE_FRECUENCIA[g.frecuencia]}{!g.activo ? ' · inactivo' : ''}</span></span>
          <span className="display num">{formatoMXN(mensual)}</span>
          <span className="small faint fijo-pct">{ingreso > 0 ? formatoPorcentaje(mensual / ingreso) : ''}</span>
          <ChevronDown size={16} aria-hidden="true" className="faint" />
        </summary>
        <div className="form-grid" style={{ padding: '0 14px 14px' }}>
          {g.categoria === 'telecom' && (
            <>
              <label className="field"><span className="label">GB del plan</span><input type="text" inputMode="decimal" defaultValue={plan.gb ?? ''} onBlur={(e) => guardar({ detallePlan: { ...plan, gb: num(e.target.value) } })} data-testid={`gb-plan-${g.nombre}`} /></label>
              <label className="field"><span className="label">GB que usas al mes</span><input type="text" inputMode="decimal" defaultValue={uso.gbUsados ?? ''} onBlur={(e) => guardar({ usoReal: { ...uso, gbUsados: num(e.target.value) } })} data-testid={`gb-uso-${g.nombre}`} /></label>
            </>
          )}
          <label className="field">
            <span className="label">¿Lo usas?</span>
            <select value={uso.usa === true ? 'si' : uso.usa === false ? 'no' : ''} onChange={(e) => guardar({ usoReal: { ...uso, usa: e.target.value === '' ? null : e.target.value === 'si' } })} data-testid={`usa-${g.nombre}`}>
              <option value="">Sin responder</option>
              <option value="si">Sí</option>
              <option value="no">No / casi nunca</option>
            </select>
          </label>
          <label className="field"><span className="label">Último uso</span><input type="date" defaultValue={g.ultimoUso ?? ''} onBlur={(e) => guardar({ ultimoUso: e.target.value || null })} /></label>
          <label className="field"><span className="label">Renovación</span><input type="date" defaultValue={g.renovacion ?? ''} onBlur={(e) => guardar({ renovacion: e.target.value || null })} /></label>
          <label className="field"><span className="label">Fin del plazo forzoso</span><input type="date" defaultValue={g.finContrato ?? ''} onBlur={(e) => guardar({ finContrato: e.target.value || null })} /></label>
          <p className="small faint" style={{ gridColumn: '1 / -1' }}><PiggyBank size={13} aria-hidden="true" /> {formatoMXN(mensual * 12)} al año.</p>
        </div>
      </details>
    </li>
  );
}
