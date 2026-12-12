// Reporte de una página: flujo, distribución del gasto, semáforo, 5 hallazgos, plan con fechas y deudas.
import { CalendarClock, ClipboardList, CreditCard, Lightbulb, ListChecks, OctagonAlert, Pencil, Scale, TriangleAlert, Wallet } from 'lucide-react';
import { formatoMXN, formatoPorcentaje } from '@shared/dinero';
import { NOMBRE_GRUPO, type GrupoGasto, type Hallazgo } from '@shared/diagnostico';
import { NOMBRE_CLASE, type ClaseDeuda } from '@shared/deudas';
import { ETAPAS } from '@shared/etapas';
import { nombreMes } from '@shared/fechas';
import type { Indicador } from '@shared/indicadores';
import { useDiagnostico } from './contexto';
import { Estado, type NivelEstado } from '../components/Estado';
import { Etiqueta } from '../components/Etiqueta';

const COLOR: Record<GrupoGasto, string> = { fijos: 'var(--cat-1)', necesarios: 'var(--cat-2)', deseos: 'var(--cat-3)', deudas: 'var(--cat-4)' };
const NIVEL_IND: Record<Indicador['estado'], NivelEstado> = { sano: 'ok', alerta: 'warn', critico: 'crit', sinDatos: 'none' };
const TEXTO_IND: Record<Indicador['estado'], string> = { sano: 'Sano', alerta: 'Alerta', critico: 'Crítico', sinDatos: 'Sin datos' };
const CHIP_CLASE: Record<ClaseDeuda, NivelEstado> = { toxica: 'crit', cara: 'serious', manejable: 'ok' };
const ICONO_HALLAZGO = { crit: OctagonAlert, serious: TriangleAlert, warn: Lightbulb };
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function valorIndicador(i: Indicador): string {
  if (i.valor === null) return '—';
  return i.unidad === 'meses' ? `${i.valor.toLocaleString('es-MX', { maximumFractionDigits: 1 })} meses` : formatoPorcentaje(i.valor);
}

function umbral(i: Indicador): string {
  const f = (x: number) => (i.unidad === 'meses' ? `${x} ${x === 1 ? 'mes' : 'meses'}` : formatoPorcentaje(x, 0));
  return i.mayorEsMejor ? `Sano desde ${f(i.umbralSano)} · alerta desde ${f(i.umbralAlerta)}` : `Sano hasta ${f(i.umbralSano)} · alerta hasta ${f(i.umbralAlerta)}`;
}

export function Reporte({ editar }: { editar: (paso: number) => void }) {
  const { dx } = useDiagnostico();
  const sobra = dx.superavit >= 0;
  const total = dx.gastos.total;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow micro"><ClipboardList size={14} aria-hidden="true" />Diagnóstico de {nombreMes(dx.mes)}</span>
          <h1>Tu radiografía financiera</h1>
          <p className="sub">Con lo que capturaste. Cada número dice de dónde sale; tócalo para ver la fórmula.</p>
        </div>
        <button className="btn" onClick={() => editar(1)} data-testid="editar-diagnostico">
          <Pencil size={16} aria-hidden="true" />
          Editar respuestas
        </button>
      </header>

      <section className={`hero dx-hero${sobra ? '' : ' deficit'}`} aria-labelledby="t-flujo">
        <div className="hero-top">
          <div>
            <span className="micro">Flujo mensual</span>
            <h2 id="t-flujo" className="dx-big" data-testid="dx-flujo">{sobra ? `Te sobran ${formatoMXN(dx.superavit)}` : `Te faltan ${formatoMXN(-dx.superavit)}`}</h2>
            <p className="lead">{sobra ? 'al mes después de todos tus gastos y pagos.' : 'cada mes. Cerrar este déficit es la prioridad número uno.'}</p>
          </div>
          <span className="chip on-deep" data-testid="dx-etapa">Etapa {dx.etapa.etapa}: {ETAPAS[dx.etapa.etapa].nombre}</span>
        </div>
        <div className="dx-flow">
          <div className="stat">
            <div className="label">Ingreso en efectivo</div>
            <div className="value" data-testid="dx-ingreso">{formatoMXN(dx.ingresoNeto)}</div>
            {dx.valesAplicados > 0 && <div className="foot">+ {formatoMXN(dx.valesAplicados)} de vales para lo necesario</div>}
          </div>
          <span className="dx-op" aria-hidden="true">−</span>
          <div className="stat">
            <div className="label">Gastos y pagos</div>
            <div className="value" data-testid="dx-gastos">{formatoMXN(total)}</div>
          </div>
          <span className="dx-op" aria-hidden="true">=</span>
          <div className="stat">
            <div className="label">{sobra ? 'Sobrante' : 'Déficit'}</div>
            <div className="value">{formatoMXN(dx.superavit)}</div>
          </div>
        </div>
        <div style={{ marginTop: 6 }}>
          <Etiqueta tipo="CALCULO" formula="Ingreso en efectivo + vales que cubren gastos necesarios − (gastos fijos + variables necesarios + gustos + pagos de deudas y MSI). No cuenta el dinero del negocio ni las tarjetas que pagas completas." />
        </div>
      </section>

      <section className="card" aria-labelledby="t-dist">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Wallet size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="t-dist">En qué se va tu dinero</h2>
              <p className="desc">{formatoMXN(total)} al mes</p>
            </div>
          </div>
        </div>
        <div className="stackbar" role="img" aria-label={dx.distribucion.map((d) => `${NOMBRE_GRUPO[d.grupo]} ${formatoPorcentaje(d.fraccion)}`).join(', ')}>
          {dx.distribucion.filter((d) => d.monto > 0).map((d) => (
            <i key={d.grupo} style={{ flexGrow: d.monto, background: COLOR[d.grupo] }} title={`${NOMBRE_GRUPO[d.grupo]}: ${formatoMXN(d.monto)}`} />
          ))}
        </div>
        <div className="dist-legend">
          {dx.distribucion.map((d) => (
            <div key={d.grupo} data-testid={`dist-${d.grupo}`}>
              <span className="swatch-sq" style={{ background: COLOR[d.grupo] }} aria-hidden="true" />
              <span className="dl-name">{NOMBRE_GRUPO[d.grupo]}</span>
              <b className="num">{formatoMXN(d.monto)}</b>
              <span className="num faint">{formatoPorcentaje(d.fraccion)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="t-semaforo">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Scale size={18} aria-hidden="true" /></span>
            <div>
              <h2 id="t-semaforo">Semáforo</h2>
              <p className="desc">
                {dx.salud.sanos} sanos · {dx.salud.alertas} en alerta · {dx.salud.criticos} críticos{dx.salud.sinDatos ? ` · ${dx.salud.sinDatos} sin datos` : ''}
              </p>
            </div>
          </div>
        </div>
        <div className="ind-grid">
          {dx.indicadores.map((i) => (
            <article key={i.id} className={`ind ind-${i.estado}`} data-testid={`ind-${i.id}`}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <span className="small" style={{ fontWeight: 650 }}>{i.nombre}</span>
                <Estado nivel={NIVEL_IND[i.estado]} texto={TEXTO_IND[i.estado]} />
              </div>
              <div className="ind-v">{valorIndicador(i)}</div>
              <div className="small faint">{umbral(i)}</div>
              <Etiqueta tipo="CALCULO" formula={i.formula} supuestos={i.numerador !== null && i.denominador !== null ? [i.unidad === 'meses' ? `${formatoMXN(i.numerador)} ÷ ${formatoMXN(i.denominador)} al mes` : `${formatoMXN(i.numerador)} ÷ ${formatoMXN(i.denominador)}`] : ['Falta el dato en el diagnóstico.']} />
            </article>
          ))}
        </div>
      </section>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <section className="card" aria-labelledby="t-hallazgos">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge brand"><Lightbulb size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-hallazgos">Tus 5 hallazgos más importantes</h2>
                <p className="desc">Ordenados por lo que te cuestan o liberan al año.</p>
              </div>
            </div>
          </div>
          {dx.hallazgos.length === 0 ? (
            <p className="muted">Nada urgente: tus indicadores están sanos.</p>
          ) : (
            <ol className="hallazgos" data-testid="hallazgos">
              {dx.hallazgos.map((h: Hallazgo) => {
                const I = ICONO_HALLAZGO[h.nivel];
                return (
                  <li key={h.id} className={`hz hz-${h.nivel}`} data-testid={`hallazgo-${h.id}`}>
                    <span className={`icon-badge ${h.nivel === 'crit' ? 'crit' : h.nivel === 'serious' ? 'warn' : ''}`}><I size={17} aria-hidden="true" /></span>
                    <div>
                      <b>{h.titulo}</b>
                      <p className="small muted">{h.detalle}</p>
                      <div className="row" style={{ marginTop: 6, gap: 8 }}>
                        {h.impactoAnual !== null && <span className="chip">{formatoMXN(h.impactoAnual, { sinCentavos: true })} al año</span>}
                        <span className="tag" style={{ cursor: 'default' }}>{h.etiqueta === 'CALCULO' ? 'CÁLCULO' : 'ESTIMACIÓN'}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="card" aria-labelledby="t-plan">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge ok"><ListChecks size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-plan">Tu plan de acción</h2>
                <p className="desc">Fechas estimadas si mantienes tu sobrante actual.</p>
              </div>
            </div>
          </div>
          <ol className="plan-tl" data-testid="plan-accion">
            {dx.plan.map((p, i) => (
              <li key={p.titulo}>
                <span className="pt-n">{i + 1}</span>
                <div>
                  <b>{p.titulo}</b>
                  <p className="small muted">{p.detalle}</p>
                  {p.mes && (
                    <span className="chip brand" style={{ marginTop: 6 }}>
                      <CalendarClock aria-hidden="true" />
                      {mayuscula(nombreMes(p.mes))}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <div style={{ marginTop: 12 }}>
            <Etiqueta tipo="ESTIMACION" formula="Primero un colchón de 1 mes de gastos esenciales con tu sobrante; luego avalancha a las deudas caras (sobrante + mínimos); al liquidarlas, ese dinero va al fondo de emergencia y después a invertir." supuestos={['Ingresos, gastos y tasas como hoy.', 'Sin compras nuevas con tarjeta.', 'Las deudas manejables se pagan puntual y no reciben pago extra.']} />
          </div>
        </section>
      </div>

      {dx.deudas.length > 0 && (
        <section className="card" aria-labelledby="t-dx-deudas">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge crit"><CreditCard size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-dx-deudas">Tus deudas, de la más cara a la más barata</h2>
                <p className="desc">{formatoMXN(dx.totalDeuda)} en total</p>
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table data-testid="dx-tabla-deudas">
              <thead>
                <tr><th>Deuda</th><th className="r">Saldo</th><th className="r">Costo real</th><th>Clase</th><th className="r">Pago al mes</th></tr>
              </thead>
              <tbody>
                {dx.deudas.map((d) => (
                  <tr key={d.id}>
                    <td>{d.acreedor}{d.interesesFijos && <span className="small faint" style={{ display: 'block' }}>Intereses ya incluidos</span>}{d.totalero && <span className="small faint" style={{ display: 'block' }}>La pagas completa</span>}</td>
                    <td className="r num">{formatoMXN(d.saldo)}</td>
                    <td className="r num">{formatoPorcentaje(d.costo)}</td>
                    <td><Estado nivel={CHIP_CLASE[d.clase]} texto={NOMBRE_CLASE[d.clase]} /></td>
                    <td className="r num">{formatoMXN(d.pagoMensual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
