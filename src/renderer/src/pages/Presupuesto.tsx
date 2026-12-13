// Presupuesto base cero: cada peso tiene un trabajo. La primera línea es la prioridad de tu etapa
// (colchón, pago extra a deudas, fondo o inversión). Semáforo por categoría con aviso al 80 %.
import { useState, type ReactNode } from 'react';
import { CircleCheck, Copy, Plus, Sparkles, Star, Trash2, Wallet } from 'lucide-react';
import { formatoMXN, leerMonto, sumar, type Centavos } from '@shared/dinero';
import { hoy, mesDe, sumarMeses, ultimoDia, type Mes } from '@shared/fechas';
import { mensualizar } from '@shared/frecuencias';
import { conceptoPrioridad, estadoLinea, porAsignar, propuestaPresupuesto, type EstadoLinea } from '@shared/presupuesto';
import { gastadoPorCategoria } from '@shared/revision';
import { STREAMING } from '@shared/comercios';
import type { Fila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado } from '../components/Campos';
import { Avance, Encabezado, PideDiagnostico, SelectorMes } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { aTextoMonto } from '../lib/formularios';

const CHIP: Record<EstadoLinea, { c: string; t: (g: Centavos, a: Centavos) => string }> = {
  ok: { c: 'ok', t: (g, a) => (a > 0 ? `Te quedan ${formatoMXN(a - g)}` : 'Sin gasto') },
  aviso: { c: 'warn', t: (g, a) => `Llevas ${Math.round((g / a) * 100)} %` },
  excedido: { c: 'crit', t: (g, a) => `Te pasaste ${formatoMXN(g - a)}` },
  sinPresupuesto: { c: 'serious', t: () => 'Sin presupuesto' },
};
const BARRA: Record<EstadoLinea, 'ok' | 'warn' | 'crit' | 'brand'> = { ok: 'ok', aviso: 'warn', excedido: 'crit', sinPresupuesto: 'warn' };

export function Presupuesto({ ir }: { ir: Ir }) {
  const { perfil, v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const avisar = useAvisar();
  const [mes, setMes] = useState<Mes>(mesDe(hoy()));
  const { filas: todas } = useTabla('presupuestos');
  const [nueva, setNueva] = useState('');
  if (!perfil.diagnosticoCompleto) return <div className="page"><Cabeza /><PideDiagnostico ir={ir} texto="Tu presupuesto se arma con lo que capturas en el diagnóstico." /></div>;
  if (!todas) return null;

  const lineas = todas.filter((p) => p.periodo === mes).sort((a, b) => (a.categoriaId === null ? -1 : b.categoriaId === null ? 1 : 0));
  const anterior = todas.filter((p) => p.periodo === sumarMeses(mes, -1));
  const ingreso = dx.ingresoNeto + dx.valesAplicados;
  const restante = porAsignar(ingreso, lineas);
  const gastado = gastadoPorCategoria(filas.movimientos, filas.categorias, mes);
  const nombre = new Map(filas.categorias.map((c) => [c.id, c.nombre]));
  const etapa = dx.etapa.etapa;
  const prioridad = lineas.find((l) => l.categoriaId === null);
  const desde = `${mes}-01`;
  const hasta = `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`;
  const delMes = filas.movimientos.filter((m) => m.fecha >= desde && m.fecha <= hasta);
  const colchones = new Set(filas.cuentas.filter((c) => c.esColchon || c.tipo === 'inversion').map((c) => c.id));
  const avancePrioridad = etapa === 2 ? sumar(delMes.filter((m) => m.clase === 'pagoDeuda').map((m) => -m.monto)) : sumar(delMes.filter((m) => m.monto > 0 && m.transferenciaId && colchones.has(m.cuentaId)).map((m) => m.monto));
  const sinPresupuesto = [...gastado.entries()].filter(([id, g]) => id && g > 0 && !lineas.some((l) => l.categoriaId === id));
  const enAviso = lineas.filter((l) => l.categoriaId && ['aviso', 'excedido'].includes(estadoLinea(gastado.get(l.categoriaId) ?? 0, l.monto, v.aviso_presupuesto)));

  const proponer = async () => {
    try {
      const extra = etapa === 2 ? (perfil.pagoExtraDeudas ?? Math.max(0, dx.superavit)) : Math.max(0, dx.superavit);
      const propuesta = propuestaPresupuesto({
        etapa,
        prioridad: Math.min(extra, Math.max(0, dx.superavit)),
        fijos: filas.gastosFijos.filter((g) => g.activo && g.ambito === 'personal').map((g) => ({ nombre: g.nombre, categoria: g.categoria, mensual: mensualizar(g.monto, g.frecuencia), esStreaming: STREAMING.test(g.nombre) })),
        estimaciones: filas.estimaciones.map((x) => ({ nombre: x.nombre, montoMensual: x.montoMensual })),
        pagosDeuda: dx.gastos.deudas,
        categorias: filas.categorias,
      });
      await api.guardarVarios('presupuestos', propuesta.map((l) => ({ periodo: mes, categoriaId: l.categoriaId, concepto: l.concepto, monto: l.monto })));
      avisar('ok', 'Presupuesto propuesto. Ajusta lo que quieras: tú decides.');
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  const copiar = async () => {
    try {
      await api.guardarVarios('presupuestos', anterior.map((l) => ({ periodo: mes, categoriaId: l.categoriaId, concepto: l.categoriaId === null ? conceptoPrioridad(etapa) : l.concepto, monto: l.monto })));
      avisar('ok', 'Copiaste el presupuesto del mes anterior.');
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  const guardarMonto = async (l: Fila<'presupuestos'>, monto: Centavos) => {
    try {
      await api.guardar('presupuestos', { id: l.id, monto });
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  const agregar = async (categoriaId: string) => {
    if (!categoriaId) return;
    await api.guardar('presupuestos', { periodo: mes, categoriaId, concepto: nombre.get(categoriaId) ?? null, monto: Math.max(0, Math.min(restante, gastado.get(categoriaId) ?? 0)) });
    setNueva('');
  };

  return (
    <div className="page">
      <Cabeza>
        <SelectorMes mes={mes} cambiar={setMes} />
      </Cabeza>
      {lineas.length === 0 ? (
        <section className="card vacio" data-testid="presupuesto-vacio">
          <span className="icon-badge brand" style={{ width: 56, height: 56, borderRadius: 18 }}><Wallet size={26} aria-hidden="true" /></span>
          <h2>Arma tu presupuesto de {mes === mesDe(hoy()) ? 'este mes' : 'ese mes'}</h2>
          <p className="muted">Con tu diagnóstico propongo cuánto va a cada categoría. Primero tu prioridad: {conceptoPrioridad(etapa).toLowerCase()}.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={proponer} data-testid="proponer-presupuesto"><Sparkles size={16} aria-hidden="true" />Proponer desde mi diagnóstico</button>
            {anterior.length > 0 && <button className="btn" onClick={copiar}><Copy size={16} aria-hidden="true" />Copiar el mes anterior</button>}
          </div>
        </section>
      ) : (
        <>
          <section className={`result-hero${restante === 0 ? '' : ' blue'}`} aria-live="polite">
            <span className="micro">Por asignar</span>
            <div className="big display" data-testid="por-asignar">{formatoMXN(restante)}</div>
            <p className="lead">
              {restante === 0 ? 'Cada peso tiene un trabajo. ' : restante > 0 ? 'Todavía hay pesos sin trabajo: mándalos a tu prioridad. ' : `Asignaste ${formatoMXN(-restante)} más de lo que entra: recorta alguna línea. `}
              Ingreso del mes: {formatoMXN(ingreso)}{dx.valesAplicados > 0 ? ` (incluye ${formatoMXN(dx.valesAplicados)} de vales)` : ''}.
            </p>
            {restante > 0 && prioridad && (
              <div className="row" style={{ marginTop: 14 }}>
                <button className="btn on-deep" onClick={() => guardarMonto(prioridad, prioridad.monto + restante)} data-testid="asignar-resto"><Star size={16} aria-hidden="true" />Sumar a {prioridad.concepto?.toLowerCase()}</button>
              </div>
            )}
          </section>
          {enAviso.length > 0 && (
            <div className="notice warn" role="status" data-testid="avisos-presupuesto">
              <Star size={18} aria-hidden="true" color="var(--warn-ink)" />
              <p className="small">{enAviso.map((l) => nombre.get(l.categoriaId!)).join(', ')}: ya vas en {Math.round(v.aviso_presupuesto * 100)} % o más de lo planeado.</p>
            </div>
          )}
          <section className="card" aria-labelledby="t-lineas">
            <div className="card-head">
              <div><h2 id="t-lineas">Tu presupuesto</h2><p className="desc">Lo gastado sale de tus movimientos del mes. Se guarda al salir de cada campo.</p></div>
              <Etiqueta tipo="CALCULO" formula="Por asignar = ingreso del mes − suma de todas las líneas." supuestos={['El ingreso es el de tu diagnóstico (efectivo más vales que cubren gastos necesarios).']} />
            </div>
            <ul className="budget-lines" data-testid="lineas-presupuesto">
              {lineas.map((l) => {
                const esPrioridad = l.categoriaId === null;
                const g = esPrioridad ? avancePrioridad : (gastado.get(l.categoriaId!) ?? 0);
                const e = esPrioridad ? (g >= l.monto && l.monto > 0 ? 'ok' : 'ok') : estadoLinea(g, l.monto, v.aviso_presupuesto);
                return (
                  <li key={l.id} className={`bline${esPrioridad ? ' prioridad' : ''}`} data-testid={`linea-${esPrioridad ? 'prioridad' : nombre.get(l.categoriaId!)}`}>
                    <div className="bline-top">
                      <span className="bline-name">{esPrioridad && <Star size={15} aria-hidden="true" />}{esPrioridad ? (l.concepto ?? conceptoPrioridad(etapa)) : (nombre.get(l.categoriaId!) ?? l.concepto)}</span>
                      {esPrioridad ? <span className={`chip ${g >= l.monto && l.monto > 0 ? 'ok' : 'brand'}`}>{g >= l.monto && l.monto > 0 ? <><CircleCheck aria-hidden="true" />Cumplida</> : `Llevas ${formatoMXN(g)}`}</span> : <span className={`chip ${CHIP[e].c}`}>{CHIP[e].t(g, l.monto)}</span>}
                      <MontoLinea valor={l.monto} guardar={(m) => guardarMonto(l, m)} />
                      {!esPrioridad && <button className="btn ghost sm icon" aria-label="Quitar línea" onClick={() => api.borrar('presupuestos', l.id)}><Trash2 size={15} /></button>}
                    </div>
                    <Avance valor={l.monto > 0 ? g / l.monto : g > 0 ? 1 : 0} estado={esPrioridad ? 'brand' : BARRA[e]} etiqueta={`${formatoMXN(g)} de ${formatoMXN(l.monto)}`} />
                  </li>
                );
              })}
            </ul>
            <div className="row" style={{ marginTop: 14 }}>
              <select value={nueva} onChange={(e) => void agregar(e.target.value)} aria-label="Agregar categoría" style={{ maxWidth: 300 }}>
                <option value="">+ Agregar una categoría…</option>
                {filas.categorias.filter((c) => !c.archivada && c.tipo !== 'INGRESO' && !lineas.some((l) => l.categoriaId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              {!prioridad && <button className="btn sm" onClick={() => api.guardar('presupuestos', { periodo: mes, categoriaId: null, concepto: conceptoPrioridad(etapa), monto: Math.max(0, restante) })}><Plus size={14} aria-hidden="true" />Agregar tu prioridad</button>}
            </div>
          </section>
          {sinPresupuesto.length > 0 && (
            <section className="card" aria-labelledby="t-sin">
              <h2 id="t-sin" style={{ fontSize: 17 }}>Gastaste en categorías sin presupuesto</h2>
              <ul className="mov-lista" style={{ marginTop: 10 }}>
                {sinPresupuesto.map(([id, g]) => (
                  <li key={id} className="mov">
                    <div className="mov-txt"><b>{nombre.get(id)}</b></div>
                    <span className="display num">{formatoMXN(g)}</span>
                    <button className="btn sm" onClick={() => agregar(id)}><Plus size={14} aria-hidden="true" />Presupuestar</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Cabeza({ children }: { children?: ReactNode }) {
  return (
    <Encabezado icono={Wallet} grupo="Día a día" titulo="Presupuesto" sub="Base cero: antes de que empiece el mes, cada peso recibe un trabajo. Lo primero, tu prioridad.">
      {children}
    </Encabezado>
  );
}

function MontoLinea({ valor, guardar }: { valor: Centavos; guardar: (c: Centavos) => void }) {
  const [t, setT] = useState<string | null>(null);
  return (
    <div style={{ width: 130 }}>
      <CampoAdornado
        pre="$"
        value={t ?? aTextoMonto(valor)}
        onChange={(e) => setT(e.target.value)}
        onBlur={() => {
          const c = t === null ? null : leerMonto(t || '0');
          if (c !== null && c >= 0 && c !== valor) guardar(c);
          setT(null);
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label="Monto asignado"
        data-testid="monto-linea"
      />
    </div>
  );
}
