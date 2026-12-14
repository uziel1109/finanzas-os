// Línea con varios créditos (Mercado Pago, apps de préstamos): captura o importa cada crédito, ve cuándo termina cada
// uno, márcalos al liquidarlos y analiza cuáles liquidar primero sin quedarte sin colchón para imprevistos.
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRightLeft, Check, FileUp, Layers, ShieldAlert, Trash2, Undo2, Upload } from 'lucide-react';
import { formatoMXN, formatoPorcentaje, leerMonto, sumar } from '@shared/dinero';
import { formatoFecha, hoy, nombreMes, sumarMeses } from '@shared/fechas';
import { estrategiaLinea, leerCreditosCsv, restantesDe, tasaAprendida, type Subcredito } from '@shared/linea';
import type { Fila } from '@shared/db/esquema';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { Etiqueta } from '../components/Etiqueta';
import { abrirArchivo } from '../lib/archivos';
import { aTextoMonto, leerPorcentaje } from '../lib/formularios';
import { comoEstaba, deshacerPagoLinea, importarCreditos, liquidarSubcredito, moverCreditos, quitarCreditos } from './linea';
import { useInstrucciones } from './QueHacer';
import { ejeMXN, tipGrafica } from '../components/Grafica';
import { Medidor } from '../components/Visual';
import { mayuscula } from '../components/Comun';

const SERVICIOS = /telcel|megacable|totalplay|izzi|cfe|telmex|at&t|movistar|netflix|spotify/i;
const mes = (m: string | null) => (m ? nombreMes(m) : '—');

export function LineaCreditos({ deuda }: { deuda: Fila<'deudas'> }) {
  const { filas } = useDiagnostico();
  const subs = filas.subcreditos.filter((s) => s.deudaId === deuda.id);
  const [importando, setImportando] = useState(false);
  if (!subs.length || importando) {
    return (
      <details className="tool" open={importando || undefined} data-testid={`linea-importar-${deuda.id}`}>
        <summary><Layers size={16} aria-hidden="true" />¿Tiene varios créditos adentro (Mercado Pago, apps)? Captura cada uno</summary>
        <div className="tool-body"><ImportarCreditos deuda={deuda} anteriores={subs} listo={() => setImportando(false)} /></div>
      </details>
    );
  }
  return (
    <div className="linea" data-testid={`linea-${deuda.id}`}>
      <AnalisisLinea deuda={deuda} subs={subs} />
      <ListaCreditos deuda={deuda} subs={subs} />
      <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setImportando(true)}><FileUp size={14} aria-hidden="true" />Reemplazar con una lista nueva</button>
      <CorregirLinea deuda={deuda} subs={subs} />
    </div>
  );
}

function ImportarCreditos({ deuda, anteriores, listo }: { deuda: Fila<'deudas'>; anteriores: Fila<'subcreditos'>[]; listo: () => void }) {
  const avisar = useAvisar();
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const leido = texto.trim() ? leerCreditosCsv(texto) : null;
  const abrir = async () => {
    try {
      const a = await abrirArchivo(['csv', 'txt'], 'Créditos (CSV)');
      if (a) setTexto(new TextDecoder('utf-8').decode(a.bytes));
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  const guardar = async () => {
    if (!leido?.creditos.length) return;
    setOcupado(true);
    try {
      await importarCreditos(deuda, leido.creditos, anteriores, hoy());
      avisar('ok', `Guardé ${leido.creditos.length} créditos. ${deuda.acreedor} ahora debe ${formatoMXN(sumar(leido.creditos.map((c) => c.faltaPagar)))}.`);
      listo();
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="stack" style={{ gap: 10 }}>
      {!anteriores.length && (
        <p className="linea-aviso" data-testid="linea-aviso">
          <ShieldAlert size={16} aria-hidden="true" />
          <span>Al guardar, lo que debes ({formatoMXN(deuda.saldo)}) y el pago ({formatoMXN(deuda.pagoMinimo)}) de <b>{deuda.acreedor}</b> se reemplazan por la suma de estos créditos. Captúralos en la deuda que ya representa esta línea, no en otra, o se cuenta dos veces.</span>
        </p>
      )}
      <p className="small muted">Una línea por crédito, con encabezado. Columnas: <b>nombre, solicitado, mensualidad, siguiente, total</b> (y opcionales <b>falta_pagar, para_liquidar</b>). "Siguiente" y "total" son el "Mensualidad <b>5</b> de <b>12</b>" que muestra tu app. Lo que falta se calcula solo: mensualidad × las que faltan.</p>
      <textarea className="input area" rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'nombre,solicitado,mensualidad,siguiente,total\nPréstamo Personal,2026-08-01,495.50,5,12'} data-testid="linea-texto" />
      <div className="row">
        <button className="btn sm" onClick={abrir}><Upload size={14} aria-hidden="true" />Elegir archivo CSV</button>
        {leido && <span className="small">{leido.creditos.length} créditos · {formatoMXN(sumar(leido.creditos.map((c) => c.faltaPagar)))} por pagar · {formatoMXN(sumar(leido.creditos.filter((c) => restantesDe(c.siguiente, c.total) > 0).map((c) => c.mensualidad)))} al mes</span>}
      </div>
      {leido?.errores.length ? <p className="err">{leido.errores.slice(0, 3).join(' ')}</p> : null}
      <div className="row">
        <button className="btn primary sm" disabled={!leido?.creditos.length || ocupado} onClick={guardar} data-testid="linea-guardar">Guardar {leido?.creditos.length ?? 0} créditos</button>
        {anteriores.length > 0 && <span className="small faint">Reemplaza los {anteriores.length} que tenías.</span>}
      </div>
    </div>
  );
}

function AnalisisLinea({ deuda, subs }: { deuda: Fila<'deudas'>; subs: Fila<'subcreditos'>[] }) {
  const { perfil, v } = useDatos();
  const { dx } = useDiagnostico();
  const { q, plan } = useInstrucciones();
  const pagosDeuda = useTabla('pagosDeuda').filas ?? [];
  const avisar = useAvisar();
  const [hoyTxt, setHoyTxt] = useState('');
  const [tasaTxt, setTasaTxt] = useState('');
  const esFoco = q.foco?.id === deuda.id;
  const yaPagada = pagosDeuda.some((p) => p.deudaId === deuda.id && p.tipoLinea === 'mensualidad' && p.periodo === plan.inicio);
  const inicio = yaPagada ? sumarMeses(plan.inicio, 1) : plan.inicio;
  const vivos: Subcredito[] = subs.filter((s) => !s.liquidado).map((s) => ({ id: s.id, nombre: s.nombre, mensualidad: s.mensualidad, restantes: restantesDe(s.siguiente, s.total), faltaPagar: s.faltaPagar, paraLiquidar: s.paraLiquidar }));
  const colchonFalta = Math.max(0, Math.round(dx.esenciales * v.colchon_minimo_meses) - dx.fondoLiquido);
  // Tasa para estimar el descuento al liquidar: la que escribas, la aprendida de tus liquidaciones o el CAT de la deuda.
  const liquidados = subs.filter((s) => s.liquidado);
  const pagosLiq = pagosDeuda.filter((p) => p.deudaId === deuda.id && p.tipoLinea === 'liquidacion');
  const obs = liquidados.flatMap((s) => {
    const p = pagosLiq.find((x) => x.subcreditos?.includes(s.id));
    return p ? [{ mensualidad: s.mensualidad, restantes: restantesDe(s.siguiente, s.total), pagado: p.monto }] : [];
  });
  const aprendida = tasaAprendida(obs);
  const ahorrado = sumar(liquidados.map((s) => Math.max(0, s.faltaPagar - (pagosLiq.find((x) => x.subcreditos?.includes(s.id))?.monto ?? s.faltaPagar))));
  const tasaDeuda = deuda.cat ?? (deuda.tasaAnual > 0 ? deuda.tasaAnual : null);
  const fuenteTasa = tasaTxt.trim() ? 'la que escribiste' : aprendida !== null ? `aprendida de ${obs.length} ${obs.length === 1 ? 'liquidación' : 'liquidaciones'}` : tasaDeuda !== null ? 'el CAT de esta deuda' : null;
  const tasa = tasaTxt.trim() ? leerPorcentaje(tasaTxt, { max: 1000 }) : (aprendida ?? tasaDeuda);
  const extraPrioridad = esFoco ? q.extra : Math.max(0, plan.pagoMensual - plan.minimos);
  const disponibleHoy = leerMonto(hoyTxt) ?? 0;
  const natural = useMemo(() => estrategiaLinea({ subs: vivos, mesInicio: inicio, disponibleHoy: 0, extraMensual: 0, colchonFalta: 0, mantenerPago: false, tasaAnual: null }), [vivos, inicio]);
  const e = useMemo(
    () => estrategiaLinea({ subs: vivos, mesInicio: inicio, disponibleHoy, extraMensual: extraPrioridad, colchonFalta, mantenerPago: true, tasaAnual: tasa }),
    [vivos, inicio, disponibleHoy, extraPrioridad, colchonFalta, tasa],
  );
  const m1 = e.meses[0];
  const servicios = vivos.filter((s) => SERVICIOS.test(s.nombre));
  const prioridad = (b: boolean) => api.guardar('perfil', { id: 'perfil', deudaPrioritaria: b ? deuda.id : null }).then(() => avisar('ok', b ? `Tu pago extra ahora va a ${deuda.acreedor}.` : 'El pago extra vuelve a seguir tu estrategia.'), (x) => avisar('error', mensajeError(x)));

  return (
    <section className="linea-analisis" aria-labelledby={`t-linea-${deuda.id}`} data-testid="linea-analisis">
      <div className="card-head" style={{ marginBottom: 10 }}>
        <div><h3 id={`t-linea-${deuda.id}`} style={{ fontSize: 17 }}>Qué créditos liquidar primero</h3><p className="desc">{vivos.length} créditos vivos · debes {formatoMXN(sumar(vivos.map((s) => s.faltaPagar)))} · este mes pagas {formatoMXN(natural.pagoNatural[0] ?? 0)}.</p></div>
        <Etiqueta tipo="RECOMENDACION" formula="Cada mes: pagas tus mensualidades; luego, si falta, completas tu colchón; con lo que sobra (tu extra + lo que dejan de pedir los créditos que terminan) liquidas créditos completos, primero los que más pago mensual liberan por cada peso." supuestos={['Sin descuento de intereses al liquidar, salvo que captures la tasa o el monto para liquidar.', 'Sin créditos nuevos en la línea.']} />
      </div>
      <div className="linea-hero">
        <div><span className="micro">Sales de la línea en</span><b className="display" data-testid="linea-fin">{mes(e.fin)}</b><span className="small">en vez de {mes(natural.finNatural)} si solo pagas las mensualidades</span></div>
        <div><span className="micro">Pago obligatorio en {mes(e.meses[Math.min(3, e.meses.length - 1)]?.mes ?? null)}</span><b className="display">{formatoMXN(e.pago[Math.min(3, e.pago.length - 1)] ?? 0)}</b><span className="small">sin adelantar: {formatoMXN(natural.pagoNatural[Math.min(3, natural.pagoNatural.length - 1)] ?? 0)}</span></div>
        {e.ahorro > 0 && <div><span className="micro">Intereses que te ahorrarías</span><b className="display" data-testid="linea-ahorro">{formatoMXN(e.ahorro)}</b><span className="small">ESTIMACIÓN con {aprendida !== null && !tasaTxt.trim() ? 'tu descuento real' : 'esa tasa'}</span></div>}
        {ahorrado > 0 && <div><span className="micro">Ya te ahorraste</span><b className="display" data-testid="linea-ahorrado">{formatoMXN(ahorrado)}</b><span className="small">en {liquidados.length} {liquidados.length === 1 ? 'crédito liquidado' : 'créditos liquidados'}</span></div>}
      </div>
      <AvanceLinea subs={subs} />
      <GraficaPagoLinea inicio={inicio} natural={natural.pagoNatural} plan={e.pago} />
      <div className="form-grid">
        <label className="field"><span className="label">Dinero extra hoy (aguinaldo, bono), sin tocar tu colchón</span><CampoAdornado pre="$" value={hoyTxt} onChange={(x) => setHoyTxt(x.target.value)} placeholder="0" data-testid="linea-hoy" /></label>
        <label className="field">
          <span className="label">Tasa para estimar el descuento al liquidar</span>
          <CampoAdornado suf="%" value={tasaTxt} onChange={(x) => setTasaTxt(x.target.value)} placeholder={tasa !== null ? String(Math.round(tasa * 1000) / 10) : 'Sin descuento'} />
          <span className="hint" data-testid="linea-tasa">{tasa !== null && fuenteTasa ? `Usando ${formatoPorcentaje(tasa)}: ${fuenteTasa}.` : 'Sin tasa: se supone que liquidar cuesta lo que falta pagar.'} Cada vez que liquides un crédito y anotes lo que te cobraron, la app aprende tu descuento real.</span>
        </label>
      </div>
      <Interruptor activo={esFoco} cambiar={(b) => void prioridad(b)} texto={esFoco ? `Tu pago extra (${formatoMXN(q.extra)} al mes) va a esta línea` : `Mandar mi pago extra (${formatoMXN(extraPrioridad)} al mes) a esta línea`} testid="linea-prioridad" />
      {!esFoco && <p className="small faint">Hoy tu plan manda el extra a {q.foco?.nombre ?? 'otra deuda'}. El análisis de abajo muestra qué pasaría si va a esta línea.</p>}

      <div className="linea-paso" data-testid="linea-este-mes">
        <b>En {mes(m1?.mes ?? null)}:</b>
        <ol>
          <li>Paga las mensualidades: <b>{formatoMXN(m1?.mensualidades ?? 0)}</b>.</li>
          {m1 && m1.aColchon > 0 && <li>Aparta <b>{formatoMXN(m1.aColchon)}</b> para tu colchón (te faltaban {formatoMXN(colchonFalta)}). Sin colchón, el próximo imprevisto vuelve a la línea.</li>}
          {m1 && m1.liquidar.length > 0 ? (
            <li>Liquida estos {m1.liquidar.length} créditos ({formatoMXN(sumar(m1.liquidar.map((l) => l.costo)))}); dejas de pagar <b>{formatoMXN(sumar(m1.liquidar.map((l) => l.libera)))} al mes</b>:
              <ul className="linea-liq">{m1.liquidar.map((l) => <li key={l.id}>{l.nombre}: {formatoMXN(l.costo)} → libera {formatoMXN(l.libera)}/mes</li>)}</ul>
            </li>
          ) : (
            <li>Aparta lo que sobre ({formatoMXN(m1?.apartado ?? 0)}){e.siguiente ? <> para liquidar <b>{e.siguiente.nombre}</b> ({formatoMXN(e.siguiente.costo)}) el próximo mes</> : ''}.</li>
          )}
        </ol>
      </div>

      <details className="tool">
        <summary>Mes a mes</summary>
        <div className="tool-body table-wrap">
          <table data-testid="linea-meses">
            <thead><tr><th>Mes</th><th className="r">Mensualidades</th><th className="r">Liquidas</th><th className="r">Sin adelantar</th><th className="r">Vivos</th></tr></thead>
            <tbody>
              {e.meses.map((m, k) => (
                <tr key={m.mes}><td>{mes(m.mes)}</td><td className="r num">{formatoMXN(m.mensualidades)}</td><td className="r num">{m.liquidar.length ? `${m.liquidar.length} · ${formatoMXN(sumar(m.liquidar.map((l) => l.costo)))}` : '—'}</td><td className="r num">{formatoMXN(natural.pagoNatural[k] ?? 0)}</td><td className="r num">{m.vivos}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="notice warn" style={{ marginTop: 12 }}>
        <ShieldAlert size={18} aria-hidden="true" color="var(--warn-ink)" />
        <div className="small">
          <b>Para no volver a empezar el ciclo:</b>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            <li>No pidas créditos nuevos en la línea: cada uno se suma a tu pago del día 1.</li>
            {servicios.length > 0 && <li>{servicios.length} de tus créditos son de servicios (Telcel, Megacable…): {formatoMXN(sumar(servicios.map((s) => s.mensualidad)))} al mes. Págalos directo con tu ingreso.</li>}
            <li>Tu colchón es para imprevistos. Si lo usas, repónlo antes de seguir liquidando.</li>
            <li>Si un mes no alcanza, deja de adelantar ese mes, pero nunca dejes de pagar las mensualidades.</li>
          </ul>
        </div>
      </div>
      <p className="small faint" style={{ marginTop: 8 }}>Pago extra: {perfil.deudaPrioritaria === deuda.id ? 'va a esta línea' : 'según tu estrategia'}.</p>
    </section>
  );
}

function ListaCreditos({ deuda, subs }: { deuda: Fila<'deudas'>; subs: Fila<'subcreditos'>[] }) {
  const { filas } = useDiagnostico();
  const { plan } = useInstrucciones();
  const pagosDeuda = useTabla('pagosDeuda').filas ?? [];
  const avisar = useAvisar();
  const [abierto, setAbierto] = useState<string | null>(null);
  const [monto, setMonto] = useState('');
  const [cuentaId, setCuentaId] = useState('');
  const cuentas = filas.cuentas.filter((c) => !c.archivada && c.tipo !== 'credito' && !c.restringida);
  const orden = [...subs].sort((a, b) => (a.liquidado ? 1 : 0) - (b.liquidado ? 1 : 0) || restantesDe(a.siguiente, a.total) - restantesDe(b.siguiente, b.total) || a.mensualidad - b.mensualidad);
  const ctx = () => ({ cuentaId: cuentaId || null, fecha: hoy(), cuentas: filas.cuentas, categorias: filas.categorias });

  const liquidar = async (s: Fila<'subcreditos'>) => {
    const m = leerMonto(monto);
    if (m === null || m < 0) return avisar('error', 'Escribe con cuánto lo liquidaste.');
    try {
      await liquidarSubcredito(deuda, s, m, ctx());
      const ahorro = s.faltaPagar - m;
      avisar('ok', `¡Liquidaste ${s.nombre}! Dejas de pagar ${formatoMXN(s.mensualidad)} al mes${ahorro > 0 ? ` y te ahorraste ${formatoMXN(ahorro)} de intereses` : ''}.`);
      setAbierto(null);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  const deshacer = async (s: Fila<'subcreditos'>) => {
    const p = pagosDeuda.filter((x) => x.tipoLinea === 'liquidacion' && x.subcreditos?.includes(s.id)).sort((a, b) => (a.creado < b.creado ? 1 : -1))[0];
    try {
      if (p) await deshacerPagoLinea(p, subs, hoy());
      else await api.guardar('subcreditos', { id: s.id, liquidado: null });
      avisar('info', `${s.nombre} vuelve a tu lista.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <details className="tool" data-testid="linea-lista">
      <summary>Ver los {subs.length} créditos y cuándo termina cada uno</summary>
      <ul className="linea-creditos">
        {orden.map((s) => {
          const r = restantesDe(s.siguiente, s.total);
          return (
            <li key={s.id} className={s.liquidado ? 'hecho' : ''}>
              <div className="qh-txt">
                <b>{s.nombre}</b>
                <span className="small muted">{s.liquidado ? `Liquidado el ${formatoFecha(s.liquidado)}` : `Mensualidad ${s.siguiente} de ${s.total} · termina en ${mes(sumarMeses(plan.inicio, r - 1))}`}{s.solicitado ? ` · pedido el ${formatoFecha(s.solicitado)}` : ''}</span>
              </div>
              <span className="display num qh-monto">{formatoMXN(s.mensualidad)}<span className="small faint">/mes</span><span className="small faint" style={{ display: 'block' }}>faltan {formatoMXN(s.faltaPagar)}</span></span>
              {s.liquidado ? (
                <button className="btn ghost sm" onClick={() => deshacer(s)}><Undo2 size={14} aria-hidden="true" />Deshacer</button>
              ) : (
                <button className="btn sm" onClick={() => { setAbierto(abierto === s.id ? null : s.id); setMonto(aTextoMonto(s.paraLiquidar ?? s.faltaPagar)); }} data-testid="sub-liquidar"><Check size={14} aria-hidden="true" />Lo liquidé</button>
              )}
              {abierto === s.id && (
                <div className="qh-confirma">
                  <label className="field" style={{ maxWidth: 190 }}><span className="label">Lo que te cobró tu app</span><CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} data-testid="sub-monto" /><span className="hint">Faltaban {formatoMXN(s.faltaPagar)}; la diferencia es tu ahorro.</span></label>
                  <label className="field"><span className="label">Desde</span>
                    <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
                      <option value="">No descontar de ninguna cuenta</option>
                      {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                  </label>
                  <button className="btn primary sm" onClick={() => liquidar(s)} data-testid="sub-confirmar">Confirmar</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

const PERIODO: Record<string, string> = { semanal: 'a la semana', quincenal: 'a la quincena', mensual: 'al mes' };

/** Si los créditos se capturaron en la deuda equivocada: moverlos a la correcta o quitarlos, y regresar esta a como estaba. */
function CorregirLinea({ deuda, subs }: { deuda: Fila<'deudas'>; subs: Fila<'subcreditos'>[] }) {
  const { filas } = useDiagnostico();
  const historial = useTabla('historial', { donde: { tabla: 'deudas', filaId: deuda.id } }).filas ?? [];
  const avisar = useAvisar();
  const otras = filas.deudas.filter((d) => d.id !== deuda.id && !d.liquidada && d.tipo !== 'tarjeta' && d.tipo !== 'hipotecario');
  const [destinoId, setDestinoId] = useState('');
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const destino = otras.find((d) => d.id === destinoId) ?? null;
  const antes = comoEstaba(deuda, subs, historial);
  const suma = sumar(subs.filter((s) => !s.liquidado && restantesDe(s.siguiente, s.total) > 0).map((s) => s.faltaPagar));
  const vuelve = antes ? (
    <><b>{deuda.acreedor}</b> regresa a como estaba: debes <b>{formatoMXN(antes.saldo ?? deuda.saldo)}</b> y pagas <b>{formatoMXN(antes.pagoMinimo ?? deuda.pagoMinimo)} {PERIODO[antes.periodicidad ?? deuda.periodicidad] ?? ''}</b>.</>
  ) : (
    <>No encontré cómo estaba <b>{deuda.acreedor}</b> antes de los créditos: después corrige su saldo y su pago en Diagnóstico → Editar respuestas → Deudas.</>
  );
  const listo = (ok: boolean, texto: string) => avisar(ok ? 'ok' : 'info', ok ? texto : `${texto} Corrige ${deuda.acreedor} en Diagnóstico → Editar respuestas → Deudas; los valores de antes están en Tus datos → Historial.`);
  const mover = async () => {
    if (!destino) return;
    setOcupado(true);
    try {
      const ok = await moverCreditos(deuda, destino, subs, historial, hoy());
      listo(ok, `Pasé los ${subs.length} créditos a ${destino.acreedor}.${ok ? ` ${deuda.acreedor} regresó a como estaba.` : ''}`);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };
  const quitar = async () => {
    setOcupado(true);
    try {
      const ok = await quitarCreditos(deuda, subs, historial);
      listo(ok, `Quité los ${subs.length} créditos.${ok ? ` ${deuda.acreedor} regresó a como estaba.` : ''}`);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
      setConfirmarQuitar(false);
    }
  };
  return (
    <details className="tool" style={{ marginTop: 10 }} data-testid={`linea-corregir-${deuda.id}`}>
      <summary><ArrowRightLeft size={16} aria-hidden="true" />¿Los capturaste en la deuda equivocada? Muévelos o quítalos</summary>
      <div className="tool-body stack" style={{ gap: 10 }}>
        <p className="small">Al guardar los créditos, <b>{deuda.acreedor}</b> tomó su suma como saldo y pago. Si esta línea ya estaba contada en otra deuda, se está contando dos veces.</p>
        {otras.length > 0 && (
          <>
            <label className="field">
              <span className="label">Pasar los {subs.length} créditos a</span>
              <select className="input" value={destinoId} onChange={(e) => setDestinoId(e.target.value)} data-testid="linea-destino">
                <option value="">Elige la deuda donde ya tenías esta línea</option>
                {otras.map((d) => <option key={d.id} value={d.id}>{d.acreedor} · debes {formatoMXN(d.saldo)}</option>)}
              </select>
            </label>
            {destino && (
              <ul className="linea-mover" data-testid="linea-mover-vista">
                <li><b>{destino.acreedor}</b> toma la suma de los créditos: pasa de {formatoMXN(destino.saldo)} a <b>{formatoMXN(suma)}</b>.</li>
                <li>{vuelve}</li>
              </ul>
            )}
            <div className="row">
              <button className="btn primary sm" disabled={!destino || ocupado} onClick={mover} data-testid="linea-mover"><ArrowRightLeft size={14} aria-hidden="true" />Mover {subs.length} créditos{destino ? ` a ${destino.acreedor}` : ''}</button>
            </div>
          </>
        )}
        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
          {!confirmarQuitar ? (
            <button className="btn ghost sm" disabled={ocupado} onClick={() => setConfirmarQuitar(true)} data-testid="linea-quitar"><Trash2 size={14} aria-hidden="true" />Quitar estos créditos</button>
          ) : (
            <>
              <span className="small">Se borran los {subs.length} créditos y los pagos que marcaste en ellos (lo que descontaron de tus cuentas regresa). {vuelve}</span>
              <button className="btn danger sm" disabled={ocupado} onClick={quitar} data-testid="linea-quitar-si">Sí, quitarlos</button>
              <button className="btn ghost sm" onClick={() => setConfirmarQuitar(false)}>Cancelar</button>
            </>
          )}
        </div>
      </div>
    </details>
  );
}

/** Cuánto llevas pagado de la línea (lo que pediste más intereses) y cuántos créditos ya terminaste. */
function AvanceLinea({ subs }: { subs: Fila<'subcreditos'>[] }) {
  const total = sumar(subs.map((s) => s.mensualidad * s.total));
  const falta = sumar(subs.filter((s) => !s.liquidado && restantesDe(s.siguiente, s.total) > 0).map((s) => s.faltaPagar));
  const pagado = Math.max(0, total - falta);
  const terminados = subs.filter((s) => s.liquidado || restantesDe(s.siguiente, s.total) <= 0).length;
  if (total <= 0) return null;
  const pct = Math.round((pagado / total) * 100);
  return (
    <div className="medidor-fila linea-avance" data-testid="linea-avance">
      <span>Llevas pagado el <b className="linea-pct">{pct} %</b> de la línea</span>
      <Medidor valor={pagado} max={total} color={1} etiqueta={`Llevas pagado ${pct} % de la línea`} />
      <span className="small muted">{formatoMXN(pagado)} de {formatoMXN(total)} · {terminados} de {subs.length} créditos terminados · te faltan {formatoMXN(falta)}</span>
    </div>
  );
}

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const corto = (m: string) => `${MES_CORTO[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const SERIES_LINEA = [
  { clave: 'plan', nombre: 'Con el plan', color: 'var(--cat-1)' },
  { clave: 'natural', nombre: 'Solo mensualidades', color: 'var(--ink-3)' },
];

/** El pago de cada mes: cómo baja solo (cada crédito que termina) y cómo baja si liquidas créditos con el plan. */
function GraficaPagoLinea({ inicio, natural, plan }: { inicio: string; natural: number[]; plan: number[] }) {
  const n = Math.max(natural.length, plan.length);
  if (n < 2) return null;
  const datos = Array.from({ length: n + 1 }, (_, k) => ({ k, mes: sumarMeses(inicio, k), plan: plan[k] ?? 0, natural: natural[k] ?? 0 }));
  const Tip = tipGrafica(SERIES_LINEA, (k) => mayuscula(nombreMes(sumarMeses(inicio, Number(k)))));
  const sig = datos[1];
  return (
    <figure className="linea-grafica" data-testid="linea-grafica">
      <figcaption>
        <b>Tu pago de cada mes</b>
        <span className="small muted"> · ahora {formatoMXN(datos[0].natural)}; en {nombreMes(sig.mes)} {sig.plan < sig.natural ? <>bajaría a <b>{formatoMXN(sig.plan)}</b> con el plan</> : <>pagas {formatoMXN(sig.natural)}</>}.</span>
      </figcaption>
      <div className="legend" style={{ margin: '6px 0' }}>
        {SERIES_LINEA.map((s) => <span key={s.clave}><i className="swatch" style={{ background: s.color }} aria-hidden="true" />{s.nombre}</span>)}
      </div>
      <div className="chart chart-linea" role="img" aria-label={`Pago mensual: ahora ${formatoMXN(datos[0].natural)}. Con el plan terminas en ${nombreMes(sumarMeses(inicio, Math.max(0, plan.length - 1)))}; solo con mensualidades, en ${nombreMes(sumarMeses(inicio, Math.max(0, natural.length - 1)))}. El detalle está en "Mes a mes".`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={datos} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="k" type="number" domain={[0, n]} tickFormatter={(k: number) => corto(sumarMeses(inicio, Math.round(k)))} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} minTickGap={16} allowDecimals={false} />
            <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={54} />
            <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }} />
            <Line type="stepAfter" dataKey="natural" stroke="var(--ink-3)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
            <Line type="stepAfter" dataKey="plan" stroke="var(--cat-1)" strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
