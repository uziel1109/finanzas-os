// Revisiones: semanal (5 minutos) y mensual con "cerrar mes", que guarda el informe del mes (ingresos, gastos,
// ahorro, presupuesto, deuda y patrimonio) para comparar contra el siguiente.
import { useMemo, useState } from 'react';
import { CircleCheck, ClipboardCheck, FileText, Lock, Printer, ThumbsUp, TriangleAlert } from 'lucide-react';
import { formatoMXN, formatoPorcentaje } from '@shared/dinero';
import { hoy, mesDe, nombreMes, sumarMeses, type Mes } from '@shared/fechas';
import { informeMensual, revisionSemanal, type InformeMes } from '@shared/revision';
import { estadoLinea } from '@shared/presupuesto';
import { calcularPatrimonio } from '@shared/patrimonio';
import { gastadoPorCategoria } from '@shared/revision';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { Encabezado, mayuscula, SelectorMes } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';

type Pestana = 'semanal' | 'cierre' | 'informes';

export function Revision({ ir }: { ir: Ir }) {
  const [pestana, setPestana] = useState<Pestana>('semanal');
  return (
    <div className="page">
      <Encabezado icono={ClipboardCheck} grupo="Día a día" titulo="Revisión y cierre de mes" sub="Una revisión corta cada semana y un cierre cada mes mantienen tus números iguales a tu realidad." />
      <div className="seg tabs" role="tablist" aria-label="Revisiones">
        {([['semanal', 'Revisión semanal'], ['cierre', 'Cerrar mes'], ['informes', 'Informes']] as const).map(([id, n]) => (
          <button key={id} role="tab" aria-selected={pestana === id} aria-pressed={pestana === id} onClick={() => setPestana(id)} data-testid={`tab-rev-${id}`}>{n}</button>
        ))}
      </div>
      {pestana === 'semanal' && <Semanal ir={ir} />}
      {pestana === 'cierre' && <Cierre />}
      {pestana === 'informes' && <Informes />}
    </div>
  );
}

function Semanal({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { filas, libre } = useDiagnostico();
  const presupuestos = useTabla('presupuestos').filas ?? [];
  const planes = useTabla('planQuincena').filas ?? [];
  const avisar = useAvisar();
  const h = hoy();
  const mes = mesDe(h);
  const gastado = gastadoPorCategoria(filas.movimientos, filas.categorias, mes);
  const lineasEnAviso = presupuestos.filter((p) => p.periodo === mes && p.categoriaId && estadoLinea(gastado.get(p.categoriaId) ?? 0, p.monto, v.aviso_presupuesto) !== 'ok').length;
  const ultimoPlan = [...planes].sort((a, b) => (a.fechaPago < b.fechaPago ? 1 : -1))[0];
  const ultimo = filas.movimientos.reduce<string | null>((a, m) => (!a || m.fecha > a ? m.fecha : a), null);
  const r = revisionSemanal({
    hoy: h,
    ultimaRevision: perfil.ultimaRevisionSemanal,
    ultimoMovimiento: ultimo,
    sinCategoria: filas.movimientos.filter((m) => m.fecha.startsWith(mes) && !m.categoriaId && !m.transferenciaId).length,
    lineasEnAviso,
    partidasPendientes: ultimoPlan ? ultimoPlan.partidas.filter((p) => !p.hecho).length : 0,
    fechaSaldos: libre?.fechaSaldos ?? filas.cuentas.map((c) => c.fechaSaldoInicial).filter((x): x is string => !!x).sort().at(-1) ?? null,
  });
  const destino: Record<string, Parameters<Ir>[0]> = { registrar: 'movimientos', categorizar: 'movimientos', presupuesto: 'presupuesto', quincena: 'quincena', saldos: 'diagnostico' };
  return (
    <section className="card" aria-labelledby="t-semanal">
      <div className="card-head">
        <div><h2 id="t-semanal">Esta semana</h2><p className="desc desc-dato">{r.toca ? 'Toca tu revisión: son 5 minutos.' : `Tu última revisión fue el ${perfil.ultimaRevisionSemanal}. La siguiente, en unos días.`}</p></div>
        <span className={`chip ${r.toca ? 'warn' : 'ok'}`}>{r.toca ? 'Pendiente' : 'Al día'}</span>
      </div>
      <ul className="checklist" data-testid="revision-semanal">
        {r.pasos.map((p) => (
          <li key={p.id} className={p.hecho ? 'ok' : ''}>
            <span className="check-ico" aria-label={p.hecho ? 'Hecho' : 'Pendiente'}><CircleCheck size={13} strokeWidth={3} /></span>
            <span style={{ flex: 1 }}><b>{p.texto}</b><span className="small muted" style={{ display: 'block' }}>{p.detalle}</span></span>
            {!p.hecho && <button className="btn ghost sm" onClick={() => ir(destino[p.id], p.id === 'saldos' ? 5 : null)}>Ir</button>}
          </li>
        ))}
      </ul>
      <button className="btn primary" style={{ marginTop: 14 }} onClick={() => api.guardar('perfil', { id: 'perfil', ultimaRevisionSemanal: h }).then(() => avisar('ok', 'Revisión semanal hecha. ¡Así se mantiene el control!'), (e) => avisar('error', mensajeError(e)))} data-testid="revision-hecha">
        <ThumbsUp size={16} aria-hidden="true" />Terminé mi revisión
      </button>
    </section>
  );
}

function useInforme(mes: Mes): InformeMes {
  const { v } = useDatos();
  const { dx, filas, saldos } = useDiagnostico();
  const presupuestos = useTabla('presupuestos').filas ?? [];
  const cierres = useTabla('cierresMes').filas ?? [];
  const inversiones = useTabla('inversiones').filas ?? [];
  return useMemo(() => {
    const p = calcularPatrimonio({
      cuentas: filas.cuentas.filter((c) => !c.archivada).map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldo: saldos.get(c.id) ?? 0, ambito: c.ambito })),
      inversiones: inversiones.filter((i) => i.activo).map((i) => ({ nombre: i.nombre, valor: i.valorActual, clase: i.clase })),
      deudas: filas.deudas.filter((d) => !d.liquidada).map((d) => ({ acreedor: d.acreedor, saldo: d.saldo })),
    });
    const anterior = cierres.find((c) => c.id === sumarMeses(mes, -1))?.informe as unknown as InformeMes | undefined;
    return informeMensual({ mes, movs: filas.movimientos, categorias: filas.categorias, presupuesto: presupuestos.filter((x) => x.periodo === mes), aviso: v.aviso_presupuesto, deudaTotal: dx.totalDeuda, patrimonio: p, anterior: anterior ?? null });
  }, [mes, filas, saldos, presupuestos, cierres, inversiones, dx.totalDeuda, v.aviso_presupuesto]);
}

function Cierre() {
  const { dx } = useDiagnostico();
  const cierres = useTabla('cierresMes').filas ?? [];
  const avisar = useAvisar();
  const actual = mesDe(hoy());
  const [mes, setMes] = useState<Mes>(() => (cierres.some((c) => c.id === sumarMeses(actual, -1)) ? actual : sumarMeses(actual, -1)));
  const inf = useInforme(mes);
  const cerrado = cierres.find((c) => c.id === mes);
  const cerrar = async () => {
    try {
      await api.guardar('cierresMes', { id: mes, informe: inf as unknown as Record<string, unknown> });
      if (mes === dx.mes) await api.guardar('fotosMensuales', { id: mes, foto: { ...dx.foto } as unknown as Record<string, unknown> });
      avisar('ok', `Cerraste ${nombreMes(mes)}. Tu informe quedó guardado.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <>
      <div className="row"><SelectorMes mes={mes} cambiar={setMes} max={actual} />{cerrado && <span className="chip ok"><Lock aria-hidden="true" />Cerrado el {cerrado.actualizado.slice(0, 10)}</span>}</div>
      <VistaInforme inf={inf} />
      <div className="row">
        <button className="btn primary" onClick={cerrar} data-testid="cerrar-mes"><Lock size={16} aria-hidden="true" />{cerrado ? 'Volver a cerrar con los datos de hoy' : `Cerrar ${nombreMes(mes)}`}</button>
        <span className="small faint">La deuda y el patrimonio se toman como están hoy.</span>
      </div>
    </>
  );
}

function Informes() {
  const cierres = useTabla('cierresMes').filas ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const orden = [...cierres].sort((a, b) => (a.id < b.id ? 1 : -1));
  const elegido = orden.find((c) => c.id === (sel ?? orden[0]?.id));
  if (!orden.length) return <section className="card"><p className="muted">Aún no cierras ningún mes. Al cerrar uno, su informe aparece aquí.</p></section>;
  return (
    <>
      <div className="row no-print">
        <select value={elegido?.id} onChange={(e) => setSel(e.target.value)} aria-label="Informe" style={{ maxWidth: 240 }}>
          {orden.map((c) => <option key={c.id} value={c.id}>{mayuscula(nombreMes(c.id))}</option>)}
        </select>
        <button className="btn" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />Imprimir o guardar PDF</button>
      </div>
      {elegido && <VistaInforme inf={elegido.informe as unknown as InformeMes} />}
    </>
  );
}

function VistaInforme({ inf }: { inf: InformeMes }) {
  return (
    <section className="card informe" aria-labelledby="t-inf" data-testid="informe">
      <div className="card-head">
        <div className="card-title"><span className="icon-badge brand"><FileText size={18} aria-hidden="true" /></span><div><h2 id="t-inf">Informe de {nombreMes(inf.mes)}</h2><p className="desc desc-dato">{inf.movimientos} movimientos (sin contar transferencias entre tus cuentas).</p></div></div>
        <Etiqueta tipo="CALCULO" formula="Ingresos y gastos salen de tus movimientos del mes; ahorro = ingresos − gastos." />
      </div>
      <div className="stats">
        <div className="stat"><div className="label">Entró</div><div className="value" data-testid="inf-ingresos">{formatoMXN(inf.ingresos)}</div></div>
        <div className="stat"><div className="label">Salió</div><div className="value" data-testid="inf-gastos">{formatoMXN(inf.gastos)}</div>{inf.cambios.gastos !== null && <div className="foot">{inf.cambios.gastos <= 0 ? `${formatoMXN(-inf.cambios.gastos)} menos que el mes anterior` : `${formatoMXN(inf.cambios.gastos)} más que el mes anterior`}</div>}</div>
        <div className="stat"><div className="label">Ahorro</div><div className="value">{formatoMXN(inf.ahorro)}</div><div className="foot">{inf.tasaAhorro !== null ? `${formatoPorcentaje(inf.tasaAhorro)} de lo que entró` : ''}</div></div>
        {inf.patrimonioNeto !== null && <div className="stat"><div className="label">Patrimonio neto</div><div className="value">{formatoMXN(inf.patrimonioNeto)}</div>{inf.cambios.patrimonio !== null && <div className="foot">{inf.cambios.patrimonio >= 0 ? '+' : '−'}{formatoMXN(Math.abs(inf.cambios.patrimonio))}</div>}</div>}
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <div>
          <h3 className="small" style={{ fontWeight: 700, marginBottom: 8 }}>En qué se fue</h3>
          {inf.top.length === 0 ? <p className="small muted">Sin gastos registrados.</p> : (
            <ul className="mov-lista">{inf.top.map((t) => <li key={t.nombre} className="mov"><div className="mov-txt"><b>{t.nombre}</b></div><span className="display num">{formatoMXN(t.monto)}</span></li>)}</ul>
          )}
        </div>
        <div className="stack" style={{ gap: 10 }}>
          {inf.logros.length > 0 && <div className="notice"><ThumbsUp size={18} aria-hidden="true" color="var(--ok-ink)" /><div className="small">{inf.logros.map((l) => <p key={l}>{l}</p>)}</div></div>}
          {inf.atencion.length > 0 && <div className="notice warn"><TriangleAlert size={18} aria-hidden="true" color="var(--warn-ink)" /><div className="small">{inf.atencion.map((l) => <p key={l}>{l}</p>)}</div></div>}
        </div>
      </div>
    </section>
  );
}
