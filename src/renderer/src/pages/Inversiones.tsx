// Inversiones: bloqueadas hasta la etapa 4 (o desbloqueo bajo tu responsabilidad, mostrando lo que cuesta),
// perfil de inversionista, comparador de instrumentos (rendimiento real neto), portafolio con XIRR y rebalanceo, y PPR.
import { useMemo, useState } from 'react';
import { CircleCheck, Lock, LockOpen, Plus, Scale, ShieldQuestion, Trash2, TrendingUp, UserRound } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto, sumar } from '@shared/dinero';
import { formatoFecha, hoy } from '@shared/fechas';
import { costoDeInvertirConDeuda } from '@shared/etapas';
import { patrimonioQueTrabaja, siguienteHito } from '@shared/inversion';
import { ASIGNACION_OBJETIVO, compararConReferencias, deduccionPpr, evaluarPerfil, NOMBRE_CLASE, NOMBRE_PERFIL, PREGUNTAS_PERFIL, rebalanceo, rendimientoInstrumento, rendimientoPosicion, type ClaseActivo } from '@shared/portafolio';
import { CLASES_ACTIVO, type Fila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado } from '../components/Campos';
import { Avance, Encabezado, PideDiagnostico } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { aTextoPorcentaje, leerPorcentaje } from '../lib/formularios';

type Pestana = 'perfil' | 'comparador' | 'portafolio' | 'ppr';

export function Inversiones({ ir }: { ir: Ir }) {
  const { perfil } = useDatos();
  const { dx } = useDiagnostico();
  const [pestana, setPestana] = useState<Pestana>(perfil.perfilInversionista ? 'portafolio' : 'perfil');
  const cab = <Encabezado icono={TrendingUp} grupo="Tu camino · Etapa 4" titulo="Inversiones" sub="Que tu dinero trabaje para ti. Siempre en rendimiento real: después de comisiones, impuestos e inflación." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Antes de invertir, revisemos tus deudas y tu fondo de emergencia." /></div>;
  const desbloqueada = dx.etapa.inversionDesbloqueada || perfil.desbloqueoInversionManual;
  return (
    <div className="page">
      {cab}
      {!desbloqueada ? (
        <>
          <Bloqueada />
          <Comparador soloLectura />
        </>
      ) : (
        <>
          {!dx.etapa.inversionDesbloqueada && (
            <div className="notice warn" data-testid="desbloqueo-manual">
              <LockOpen size={18} aria-hidden="true" color="var(--warn-ink)" />
              <p className="small">Desbloqueaste las inversiones bajo tu responsabilidad. {dx.etapa.motivoBloqueo} <button className="btn ghost sm" onClick={() => api.guardar('perfil', { id: 'perfil', desbloqueoInversionManual: false })}>Volver a bloquear</button></p>
            </div>
          )}
          <div className="seg tabs" role="tablist" aria-label="Inversiones">
            {([['perfil', 'Tu perfil', UserRound], ['comparador', 'Comparador', Scale], ['portafolio', 'Tu portafolio', TrendingUp], ['ppr', 'PPR y retiro', ShieldQuestion]] as const).map(([id, n, I]) => (
              <button key={id} role="tab" aria-selected={pestana === id} aria-pressed={pestana === id} onClick={() => setPestana(id)} data-testid={`tab-inv-${id}`}><I size={16} aria-hidden="true" />{n}</button>
            ))}
          </div>
          {pestana === 'perfil' && <PerfilInversionista />}
          {pestana === 'comparador' && <Comparador />}
          {pestana === 'portafolio' && <Portafolio />}
          {pestana === 'ppr' && <Ppr />}
        </>
      )}
    </div>
  );
}

function Bloqueada() {
  const { v } = useDatos();
  const { dx } = useDiagnostico();
  const avisar = useAvisar();
  const [entiendo, setEntiendo] = useState(false);
  const cara = [...dx.deudas].filter((d) => !d.totalero).sort((a, b) => b.costo - a.costo)[0];
  const ejemplo = 1_000_000;
  const costo = cara ? costoDeInvertirConDeuda(ejemplo, v.tasa_cetes_28, cara.saldo, cara.costo) : 0;
  return (
    <section className="card lock-inv" aria-labelledby="t-bloq" data-testid="inversion-bloqueada">
      <div className="card-head">
        <div className="card-title"><span className="icon-badge"><Lock size={18} aria-hidden="true" /></span><div><h2 id="t-bloq">Se desbloquea en la etapa 4</h2><p className="desc desc-dato">{dx.etapa.motivoBloqueo}</p></div></div>
      </div>
      <ul className="checklist">
        {dx.etapa.requisitosSiguiente.map((r) => (
          <li key={r.texto} className={r.cumple ? 'ok' : ''}><span className="check-ico" aria-hidden="true"><CircleCheck size={13} strokeWidth={3} /></span><span>{r.texto}</span></li>
        ))}
      </ul>
      {cara && costo > 0 && (
        <div className="notice crit" style={{ marginTop: 14 }} data-testid="costo-invertir">
          <Scale size={18} aria-hidden="true" color="var(--crit-ink)" />
          <p className="small">Invertir {formatoMXN(ejemplo)} al {formatoPorcentaje(v.tasa_cetes_28)} mientras debes {formatoMXN(cara.saldo)} al {formatoPorcentaje(cara.costo)} te cuesta cerca de <b>{formatoMXN(costo)} al año</b>. Pagar la deuda es un rendimiento garantizado del {formatoPorcentaje(cara.costo)}.</p>
        </div>
      )}
      <details className="tool">
        <summary><LockOpen size={16} aria-hidden="true" />Quiero desbloquear bajo mi responsabilidad</summary>
        <div className="tool-body stack" style={{ gap: 10 }}>
          <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={entiendo} onChange={(e) => setEntiendo(e.target.checked)} data-testid="entiendo" />Entiendo que invertir antes de terminar las etapas puede costarme más de lo que gano.</label>
          <button className="btn sm" disabled={!entiendo} onClick={() => api.guardar('perfil', { id: 'perfil', desbloqueoInversionManual: true }).then(() => avisar('info', 'Inversiones desbloqueadas. La recomendación sigue siendo terminar tus etapas.'))} data-testid="desbloquear">Desbloquear</button>
        </div>
      </details>
    </section>
  );
}

function PerfilInversionista() {
  const { perfil } = useDatos();
  const avisar = useAvisar();
  const [resp, setResp] = useState<(number | null)[]>(() => perfil.respuestasPerfil ?? PREGUNTAS_PERFIL.map(() => null));
  const completo = resp.every((r) => r !== null);
  const r = completo ? evaluarPerfil(resp as number[]) : null;
  const guardar = async () => {
    if (!r) return;
    try {
      await api.guardar('perfil', { id: 'perfil', perfilInversionista: r.perfil, respuestasPerfil: resp as number[] });
      avisar('ok', `Tu perfil: ${NOMBRE_PERFIL[r.perfil]}.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <section className="card" aria-labelledby="t-perfil">
      <div className="card-head"><div><h2 id="t-perfil">Tu perfil de inversionista</h2><p className="desc">Cinco preguntas para saber cuánto riesgo te conviene. No es asesoría personalizada.</p></div>{perfil.perfilInversionista && <span className="chip brand">Actual: {NOMBRE_PERFIL[perfil.perfilInversionista]}</span>}</div>
      <ol className="preguntas">
        {PREGUNTAS_PERFIL.map((p, i) => (
          <li key={p.pregunta}>
            <b>{p.pregunta}</b>
            <div className="opciones" role="radiogroup" aria-label={p.pregunta}>
              {p.opciones.map((o, j) => (
                <button key={o} role="radio" aria-checked={resp[i] === j} className="opcion" onClick={() => setResp((x) => x.map((y, k) => (k === i ? j : y)))} data-testid={`p${i}-${j}`}>{o}</button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {r && (
        <div className="card-inset" style={{ marginTop: 14 }} data-testid="resultado-perfil">
          <b>Resultado: {NOMBRE_PERFIL[r.perfil]}</b> <span className="small faint">({r.puntaje} de {r.maximo} puntos)</span>
          <div className="stack" style={{ gap: 8, marginTop: 10 }}>
            {(Object.entries(ASIGNACION_OBJETIVO[r.perfil]) as [Exclude<ClaseActivo, 'retiro'>, number][]).map(([c, x]) => (
              <div key={c}><div className="row" style={{ justifyContent: 'space-between' }}><span className="small">{NOMBRE_CLASE[c]}</span><b className="num">{Math.round(x * 100)} %</b></div><Avance valor={x} etiqueta={`${NOMBRE_CLASE[c]} ${Math.round(x * 100)} %`} /></div>
            ))}
          </div>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={guardar} data-testid="guardar-perfil">Guardar mi perfil</button>
        </div>
      )}
    </section>
  );
}

function Comparador({ soloLectura = false }: { soloLectura?: boolean }) {
  const { v } = useDatos();
  const instrumentos = (useTabla('instrumentos', { orden: 'orden' }).filas ?? []).filter((i) => !i.archivado);
  const [editando, setEditando] = useState<string | null>(null);
  return (
    <section className="card" aria-labelledby="t-comp">
      <div className="card-head">
        <div><h2 id="t-comp">Comparador de instrumentos</h2><p className="desc">Rendimiento real = después de comisiones e ISR, descontando la inflación ({formatoPorcentaje(v.inflacion_anual)}) con la fórmula de Fisher. Tasas por confirmar: edítalas con su fuente y fecha.</p></div>
        <Etiqueta tipo="ESTIMACION" formula="Real = (1 + nominal − comisión − ISR) / (1 + inflación) − 1." supuestos={['ISR: retención anual sobre el capital, 10 % de la ganancia en bolsa, o exento/diferido según el instrumento.']} />
      </div>
      <div className="table-wrap">
        <table data-testid="comparador">
          <thead><tr><th>Instrumento</th><th>Riesgo</th><th className="r">Nominal</th><th className="r">Neto</th><th className="r">Real</th><th>Protección</th>{!soloLectura && <th />}</tr></thead>
          <tbody>
            {instrumentos.map((i) => {
              const r = rendimientoInstrumento(i, v);
              return [
                <tr key={i.id}>
                  <td><b>{i.nombre}</b><div className="small faint">{i.liquidez}</div>{!i.confirmado && <span className="chip warn" style={{ marginTop: 4 }}>Por confirmar</span>}</td>
                  <td><span className={`chip ${i.riesgo === 'alto' ? 'crit' : i.riesgo === 'medio' ? 'warn' : 'ok'}`}>{i.riesgo}</span></td>
                  <td className="r num">{formatoPorcentaje(r.nominal)}</td>
                  <td className="r num">{formatoPorcentaje(r.netoNominal)}</td>
                  <td className={`r num ${r.real > 0 ? 'ok-ink' : 'crit-ink'}`}><b>{formatoPorcentaje(r.real)}</b></td>
                  <td className="small muted" style={{ minWidth: 200 }}>{i.proteccion}</td>
                  {!soloLectura && <td><button className="btn ghost sm" onClick={() => setEditando(editando === i.id ? null : i.id)}>Editar</button></td>}
                </tr>,
                editando === i.id && !soloLectura ? <tr key={`${i.id}-e`}><td colSpan={7}><EditarInstrumento i={i} cerrar={() => setEditando(null)} /></td></tr> : null,
              ];
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function EditarInstrumento({ i, cerrar }: { i: Fila<'instrumentos'>; cerrar: () => void }) {
  const avisar = useAvisar();
  const [tasa, setTasa] = useState(aTextoPorcentaje(i.tasaAnual));
  const [comision, setComision] = useState(aTextoPorcentaje(i.comisionAnual));
  const [fuente, setFuente] = useState(i.fuente ?? '');
  const [fecha, setFecha] = useState(i.fechaDato ?? hoy());
  const guardar = async () => {
    const t = leerPorcentaje(tasa, { max: 100, permitirCero: true });
    const c = leerPorcentaje(comision || '0', { max: 20, permitirCero: true });
    if (t === null || c === null) return avisar('error', 'Revisa la tasa y la comisión.');
    try {
      await api.guardar('instrumentos', { id: i.id, tasaAnual: t, comisionAnual: c, fuente: fuente.trim() || null, fechaDato: fecha || null, confirmado: true });
      avisar('ok', `${i.nombre} actualizado.`);
      cerrar();
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <div className="form-grid">
      <label className="field"><span className="label">Tasa anual</span><CampoAdornado suf="%" value={tasa} onChange={(e) => setTasa(e.target.value)} /></label>
      <label className="field"><span className="label">Comisión anual</span><CampoAdornado suf="%" value={comision} onChange={(e) => setComision(e.target.value)} /></label>
      <label className="field"><span className="label">Fuente</span><input type="text" value={fuente} onChange={(e) => setFuente(e.target.value)} placeholder="Dónde viste la tasa" /></label>
      <label className="field"><span className="label">Fecha del dato</span><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
      <p className="small muted" style={{ gridColumn: '1 / -1' }}>{i.fiscal}. Monto mínimo: {i.montoMinimo ?? '—'}.</p>
      <div className="row"><button className="btn primary sm" onClick={guardar}>Guardar y confirmar</button><button className="btn ghost sm" onClick={cerrar}>Cancelar</button></div>
    </div>
  );
}

function Portafolio() {
  const { perfil, v } = useDatos();
  const inversiones = (useTabla('inversiones').filas ?? []).filter((i) => i.activo);
  const aportaciones = useTabla('aportaciones', { orden: 'fecha' }).filas ?? [];
  const instrumentos = useTabla('instrumentos', { orden: 'orden' }).filas ?? [];
  const avisar = useAvisar();
  const [nombre, setNombre] = useState('');
  const [instrumentoId, setInstrumentoId] = useState('');
  const [monto, setMonto] = useState('');
  const total = sumar(inversiones.map((i) => i.valorActual));
  const flujos = aportaciones.filter((a) => inversiones.some((i) => i.id === a.inversionId));
  const tirTotal = useMemo(() => (flujos.length ? rendimientoPosicion(flujos.map((a) => ({ fecha: a.fecha, monto: a.monto })), total, hoy()) : null), [flujos, total]);
  const ref = compararConReferencias(tirTotal, v);
  const reb = perfil.perfilInversionista ? rebalanceo(inversiones.map((i) => ({ clase: i.clase, valor: i.valorActual })), perfil.perfilInversionista, v.rebalanceo_umbral) : null;
  const tasaDe = (id: string | null) => {
    const i = instrumentos.find((x) => x.id === id);
    return i ? rendimientoInstrumento(i, v).netoNominal : 0;
  };
  const trabaja = patrimonioQueTrabaja(inversiones.map((i) => ({ saldo: i.valorActual, rendimientoNeto: tasaDe(i.instrumentoId) })), total);
  const hito = siguienteHito(trabaja.invertido, [v.hito_inversion_1, v.hito_inversion_2, v.hito_inversion_3]);

  const agregar = async () => {
    const m = leerMonto(monto);
    const inst = instrumentos.find((x) => x.id === instrumentoId);
    if (!nombre.trim() && !inst) return avisar('error', 'Escribe el nombre o elige el instrumento.');
    if (m === null || m <= 0) return avisar('error', 'Escribe cuánto invertiste.');
    try {
      const inv = await api.guardar('inversiones', { nombre: nombre.trim() || inst!.nombre, instrumentoId: inst?.id ?? null, clase: inst?.clase ?? 'liquidez', valorActual: m, fechaValor: hoy(), deducible: inst?.isr === 'diferido' });
      await api.guardar('aportaciones', { inversionId: inv.id, fecha: hoy(), monto: m });
      setNombre('');
      setMonto('');
      avisar('ok', 'Inversión agregada.');
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <>
      <section className="result-hero">
        <span className="micro">Tienes invertido</span>
        <div className="big display" data-testid="total-invertido">{formatoMXN(total)}</div>
        <div className="stats">
          <div className="stat"><div className="label">Tu rendimiento anual (XIRR)</div><div className="value" data-testid="xirr">{tirTotal !== null ? formatoPorcentaje(tirTotal) : '—'}</div><div className="foot">{ref ? `${ref.vsCetes >= 0 ? '+' : ''}${formatoPorcentaje(ref.vsCetes)} vs. Cetes · real ${formatoPorcentaje(ref.real)}` : 'Registra aportaciones y el valor actual'}</div></div>
          <div className="stat"><div className="label">Rinde al mes</div><div className="value">{formatoMXN(trabaja.rendimientoMensual)}</div><div className="foot">estimado</div></div>
          <div className="stat"><div className="label">Siguiente hito</div><div className="value">{hito ? formatoMXN(hito.hito) : '¡Todos!'}</div><div className="foot">{hito ? `te faltan ${formatoMXN(hito.falta)}` : ''}</div></div>
        </div>
        <div style={{ marginTop: 12 }}><Etiqueta tipo="CALCULO" formula="XIRR: tasa anual que iguala tus aportaciones (con sus fechas) con el valor actual. Real: ajustado por inflación con Fisher." /></div>
      </section>
      <section className="card" aria-labelledby="t-pos">
        <div className="card-head"><div><h2 id="t-pos">Tus inversiones</h2><p className="desc">Actualiza el valor de vez en cuando (lo ves en tu app o estado de cuenta) y registra cada aportación o retiro.</p></div></div>
        {inversiones.length === 0 && <p className="muted" style={{ marginBottom: 12 }}>Aún no registras inversiones.</p>}
        <ul className="sug-list">
          {inversiones.map((i) => <Posicion key={i.id} i={i} aportaciones={aportaciones.filter((a) => a.inversionId === i.id)} instrumento={instrumentos.find((x) => x.id === i.instrumentoId) ?? null} />)}
        </ul>
        <div className="form-grid" style={{ marginTop: 14 }}>
          <label className="field"><span className="label">Instrumento</span><select value={instrumentoId} onChange={(e) => setInstrumentoId(e.target.value)} data-testid="inv-instrumento"><option value="">Otro</option>{instrumentos.filter((x) => !x.archivado).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
          <label className="field"><span className="label">Nombre (opcional)</span><input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Cetes en Cetesdirecto" /></label>
          <label className="field"><span className="label">Monto invertido hoy</span><CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} data-testid="inv-monto" /></label>
          <div className="field" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={agregar} data-testid="inv-agregar"><Plus size={16} aria-hidden="true" />Agregar inversión</button></div>
        </div>
      </section>
      <section className="card" aria-labelledby="t-reb">
        <div className="card-head"><div><h2 id="t-reb">Rebalanceo</h2><p className="desc desc-dato">{reb ? `Tu mezcla contra la de un perfil ${NOMBRE_PERFIL[perfil.perfilInversionista!].toLowerCase()}. Se sugiere ajustar si una clase se desvía más de ${Math.round(v.rebalanceo_umbral * 100)} puntos.` : 'Primero responde tu perfil de inversionista.'}</p></div>{reb && <span className={`chip ${reb.necesita ? 'warn' : 'ok'}`} data-testid="rebalanceo">{reb.necesita ? 'Conviene rebalancear' : 'En equilibrio'}</span>}</div>
        {reb && reb.total > 0 && (
          <div className="stack" style={{ gap: 10 }}>
            {reb.lineas.map((l) => (
              <div key={l.clase}>
                <div className="row" style={{ justifyContent: 'space-between' }}><span className="small">{NOMBRE_CLASE[l.clase]}: {Math.round(l.proporcion * 100)} % (meta {Math.round(l.objetivo * 100)} %)</span><span className="small num">{Math.abs(l.desviacion) > v.rebalanceo_umbral ? (l.ajuste > 0 ? `Aporta ${formatoMXN(l.ajuste)}` : `Mueve ${formatoMXN(-l.ajuste)}`) : 'OK'}</span></div>
                <Avance valor={l.proporcion} estado={Math.abs(l.desviacion) > v.rebalanceo_umbral ? 'warn' : 'ok'} etiqueta={`${NOMBRE_CLASE[l.clase]} ${Math.round(l.proporcion * 100)} %`} />
              </div>
            ))}
            <p className="small faint">Lo más sencillo: dirige tus siguientes aportaciones a la clase que va atrasada, en vez de vender.</p>
          </div>
        )}
      </section>
    </>
  );
}

function Posicion({ i, aportaciones, instrumento }: { i: Fila<'inversiones'>; aportaciones: Fila<'aportaciones'>[]; instrumento: Fila<'instrumentos'> | null }) {
  const { v } = useDatos();
  const avisar = useAvisar();
  const [valor, setValor] = useState('');
  const [aporte, setAporte] = useState('');
  const aportado = sumar(aportaciones.map((a) => a.monto));
  const tir = aportaciones.length ? rendimientoPosicion(aportaciones.map((a) => ({ fecha: a.fecha, monto: a.monto })), i.valorActual, i.fechaValor ?? hoy()) : null;
  const act = async (f: () => Promise<unknown>, ok: string) => {
    try {
      await f();
      avisar('ok', ok);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <li className="sug" data-testid="posicion">
      <div className="sug-top">
        <div style={{ flex: 1 }}>
          <b>{i.nombre}</b>
          <p className="small muted">{NOMBRE_CLASE[i.clase]} · aportado {formatoMXN(aportado)} · valor al {i.fechaValor ? formatoFecha(i.fechaValor) : '—'}{instrumento ? ` · ${instrumento.nombre}` : ''}</p>
        </div>
        <div className="sug-v"><span className="display num">{formatoMXN(i.valorActual)}</span><span className="small faint">{tir !== null ? `${formatoPorcentaje(tir)} anual${tir < v.inflacion_anual ? ' · debajo de la inflación' : ''}` : ''}</span></div>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <div style={{ width: 150 }}><CampoAdornado pre="$" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Valor de hoy" aria-label="Valor de hoy" /></div>
        <button className="btn sm" onClick={() => { const m = leerMonto(valor); if (m !== null && m >= 0) void act(() => api.guardar('inversiones', { id: i.id, valorActual: m, fechaValor: hoy() }), 'Valor actualizado.').then(() => setValor('')); }}>Actualizar valor</button>
        <div style={{ width: 150 }}><CampoAdornado pre="$" value={aporte} onChange={(e) => setAporte(e.target.value)} placeholder="−500 = retiro" aria-label="Aportación o retiro" /></div>
        <button className="btn sm" onClick={() => { const m = leerMonto(aporte.replace('−', '-')); const neg = /^\s*[-−]/.test(aporte); if (m !== null && m !== 0) void act(async () => { const x = neg ? -Math.abs(m) : Math.abs(m); await api.guardar('aportaciones', { inversionId: i.id, fecha: hoy(), monto: x }); await api.guardar('inversiones', { id: i.id, valorActual: Math.max(0, i.valorActual + x), fechaValor: hoy() }); }, 'Movimiento registrado.').then(() => setAporte('')); }}>Aportar / retirar</button>
        <button className="btn ghost sm icon" aria-label="Archivar inversión" onClick={() => void act(() => api.guardar('inversiones', { id: i.id, activo: false }), 'Inversión archivada.')}><Trash2 size={15} /></button>
      </div>
    </li>
  );
}

function Ppr() {
  const { v } = useDatos();
  const { dx } = useDiagnostico();
  const inversiones = useTabla('inversiones').filas ?? [];
  const aportaciones = useTabla('aportaciones').filas ?? [];
  const anio = hoy().slice(0, 4);
  const deducibles = new Set(inversiones.filter((i) => i.deducible).map((i) => i.id));
  const aportadoAnio = sumar(aportaciones.filter((a) => deducibles.has(a.inversionId) && a.fecha.startsWith(anio) && a.monto > 0).map((a) => a.monto));
  const [aporteTxt, setAporteTxt] = useState('');
  const [ingresoTxt, setIngresoTxt] = useState('');
  const aporte = leerMonto(aporteTxt) ?? aportadoAnio;
  const ingreso = leerMonto(ingresoTxt) ?? dx.ingresoNeto * 12;
  const r = deduccionPpr({ aportacionAnual: aporte, ingresoAnual: ingreso, umaDiaria: v.uma_diaria, tasaMarginal: v.tasa_marginal_isr });
  return (
    <section className="card" aria-labelledby="t-ppr">
      <div className="card-head">
        <div><h2 id="t-ppr">PPR y aportaciones voluntarias de largo plazo</h2><p className="desc">Lo que aportas se puede deducir en tu declaración anual: hasta 10 % de tus ingresos, sin pasar de 5 UMA anuales. Retirar antes de los 65 años tiene retención de ISR.</p></div>
        <Etiqueta tipo="ESTIMACION" formula="Deducible = mín(aportación, 10 % del ingreso anual, 5 × UMA diaria × 365). Devolución ≈ deducible × tu tasa marginal." supuestos={['Tu tasa marginal y la UMA son parámetros por confirmar.', 'El tope aplica junto con otras deducciones personales: confírmalo con tu contador.']} />
      </div>
      <div className="form-grid">
        <label className="field"><span className="label">Aportación del año</span><CampoAdornado pre="$" value={aporteTxt} onChange={(e) => setAporteTxt(e.target.value)} placeholder={(aportadoAnio / 100).toLocaleString('es-MX')} data-testid="ppr-aporte" /></label>
        <label className="field"><span className="label">Ingreso anual (bruto, aprox.)</span><CampoAdornado pre="$" value={ingresoTxt} onChange={(e) => setIngresoTxt(e.target.value)} placeholder={((dx.ingresoNeto * 12) / 100).toLocaleString('es-MX')} /></label>
      </div>
      <div className="stats" style={{ marginTop: 14 }}>
        <div className="stat"><div className="label">Tope deducible</div><div className="value">{formatoMXN(r.tope)}</div><div className="foot">{r.tope === r.topeIngreso ? '10 % de tu ingreso' : '5 UMA anuales'}</div></div>
        <div className="stat"><div className="label">Deduces</div><div className="value">{formatoMXN(r.deducible)}</div>{r.excedente > 0 && <div className="foot">{formatoMXN(r.excedente)} ya no deduce</div>}</div>
        <div className="stat"><div className="label">Devolución estimada</div><div className="value ok-ink" data-testid="ppr-devolucion">{formatoMXN(r.devolucion)}</div><div className="foot">con tasa marginal de {formatoPorcentaje(v.tasa_marginal_isr)}</div></div>
      </div>
      <p className="small faint" style={{ marginTop: 12 }}>Marca una inversión como deducible al agregarla con un instrumento de retiro (PPR o Afore de largo plazo). Clases: {CLASES_ACTIVO.map((c) => NOMBRE_CLASE[c]).join(', ')}.</p>
    </section>
  );
}
