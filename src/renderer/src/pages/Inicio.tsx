import { useState } from 'react';
import { ArrowLeftRight, ArrowRight, CalendarCheck, Calculator, Check, ClipboardCheck, ClipboardList, CreditCard, Droplets, Flag, Lock, RefreshCw, ShieldCheck, SlidersHorizontal, Stethoscope, TrendingUp, Wallet } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { meAlcanza } from '@shared/disponible';
import { formatoFecha } from '@shared/fechas';
import { ETAPAS } from '@shared/etapas';
import type { Pagina } from '../App';
import { useAvisosParametros, useDatos } from '../datos';
import { useDiagnostico, useEtapa } from '../diagnostico/contexto';
import { CampoAdornado } from '../components/Campos';
import { Etiqueta } from '../components/Etiqueta';
import { QueHacer } from '../deudas/QueHacer';
import { YaMePagaron } from '../components/YaMePagaron';
import { ApartarColchon } from '../components/ApartarColchon';
import { BarraPartes } from '../components/Visual';
import { diasDesde } from '../lib/tiempo';

const ALTURAS = [42, 55, 68, 82, 100];
const CORTO = ['Gastos, fijos y deudas', 'Cerrar déficit y colchón de 1 mes', 'Hasta el nivel sano', 'De 3 a 6 meses', 'Retiro, metas y largo plazo'];

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function saludo(d = new Date()): string {
  const h = d.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export function Inicio({ ir }: { ir: (p: Pagina, paso?: number | null) => void }) {
  const { params, perfil } = useDatos();
  const r = useEtapa();
  const avisos = useAvisosParametros();
  const totalMercado = Object.values(params).filter((p) => p.caduca).length;
  const confirmados = totalMercado - avisos.length;
  const fecha = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  const dias = diasDesde(perfil.ultimoRespaldo);
  const { dx, libre } = useDiagnostico();
  const completo = perfil.diagnosticoCompleto;

  return (
    <div className="page">
      <section className="hero" aria-labelledby="t-hero">
        <div className="hero-top">
        <div>
          <span className="micro">{saludo()} · {fecha}</span>
          <h1 id="t-hero">Primero ordenar y salir de deudas; después invertir.</h1>
          <p className="lead">
            Estás en la etapa {r.etapa}: <b style={{ color: 'var(--on-deep)' }}>{ETAPAS[r.etapa].nombre}</b>. {ETAPAS[r.etapa].resumen}
          </p>
        </div>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn on-deep lg" onClick={() => ir('simulador')} data-testid="ir-simulador">
              <Calculator size={18} aria-hidden="true" />
              Simulador de deudas
            </button>
            <button className="btn primary lg" onClick={() => ir('diagnostico')} data-testid="ir-diagnostico">
              <Stethoscope size={18} aria-hidden="true" />
              {completo ? 'Ver mi diagnóstico' : 'Comenzar mi diagnóstico'}
            </button>
          </div>
        </div>

        <div className="journey" role="list" aria-label="Tus cinco etapas" data-testid="escalera">
          {ETAPAS.map((e, i) => {
            const estado = e.n < r.etapa ? 'done' : e.n === r.etapa ? 'now' : '';
            return (
              <div key={e.n} role="listitem" className={`step ${estado}`} style={{ ['--h' as string]: `${ALTURAS[i]}%`, ['--w' as string]: `${ALTURAS[i]}%` }} aria-current={e.n === r.etapa ? 'step' : undefined}>
                {e.n === r.etapa && (
                  <span className="you" aria-hidden="true">
                    <span className="pulse" />
                    Estás aquí
                  </span>
                )}
                <span className="n">{e.n < r.etapa ? <Check size={13} aria-label="Completada" /> : `0${e.n}`}</span>
                <b>{e.nombre.replace('Diagnóstico', 'Diag­nóstico').replace('emergencia', 'emer­gencia')}</b>
                <span>{CORTO[i]}</span>
                {e.n === 4 && (r.inversionDesbloqueada ? <Flag className="lk" size={20} aria-label="Desbloqueada" /> : <Lock className="lk" size={20} aria-label="Bloqueada" />)}
              </div>
            );
          })}
        </div>
      </section>

      {completo && libre && <DineroLibre libre={libre} actualizar={() => ir('diagnostico', 5)} />}

      {completo && r.etapa <= 2 && <QueHacer ir={ir} compacto />}

      {completo && (
        <nav className="grid3" aria-label="Atajos" data-testid="atajos">
          {(
            [
            ['movimientos', ArrowLeftRight, 'Registrar un gasto', 'Monto, categoría y listo'],
            ['quincena', CalendarCheck, 'Plan de la quincena', 'A dónde va cada peso de tu cobro'],
            ['presupuesto', Wallet, 'Presupuesto del mes', 'Cada peso con un trabajo'],
            ['fugas', Droplets, 'Dinero recuperable', 'Lo que se te va sin notarlo'],
            r.etapa <= 2 ? ['deudas', CreditCard, 'Plan de salida de deudas', 'Tu fecha para quedar libre'] : r.etapa === 3 ? ['fondo', ShieldCheck, 'Fondo de emergencia', 'Tu red de seguridad'] : ['inversiones', TrendingUp, 'Inversiones', 'Que tu dinero trabaje'],
            ['revision', ClipboardCheck, 'Revisión de la semana', '5 minutos para tener todo al día'],
            ] as [Pagina, typeof Wallet, string, string][]
          ).map(([id, I, t, d]) => (
            <button key={id} className="tile-link" onClick={() => ir(id)} data-testid={`atajo-${id}`}>
              <span className="icon-badge brand"><I size={18} aria-hidden="true" /></span>
              <span><b style={{ display: 'block' }}>{t}</b><span className="small muted">{d}</span></span>
              <ArrowRight size={18} className="arrow" aria-hidden="true" />
            </button>
          ))}
        </nav>
      )}

      {completo && (
        <section className="card" aria-labelledby="t-mes">
          <div className="card-head" style={{ marginBottom: 12 }}>
            <h2 id="t-mes">Tu mes en tres números</h2>
            <button className="btn ghost sm" onClick={() => ir('diagnostico')}>Ver diagnóstico <ArrowRight size={15} aria-hidden="true" /></button>
          </div>
          <div className="stats">
            <div className="stat">
              <div className="label">{dx.superavit >= 0 ? 'Te sobran al mes' : 'Te faltan al mes'}</div>
              <div className="value" style={{ color: dx.superavit >= 0 ? 'var(--ok-ink)' : 'var(--crit-ink)' }} data-testid="inicio-flujo">{formatoMXN(Math.abs(dx.superavit))}</div>
            </div>
            <div className="stat">
              <div className="label">Debes en total</div>
              <div className="value">{formatoMXN(dx.totalDeuda)}</div>
              <div className="foot">{plural(dx.deudas.filter((d) => d.clase === 'toxica').length, 'tóxica', 'tóxicas')} · {plural(dx.deudas.filter((d) => d.clase === 'cara').length, 'cara', 'caras')}</div>
            </div>
            <div className="stat">
              <div className="label">Semáforo</div>
              <div className="value">{dx.salud.sanos} de {dx.indicadores.length - dx.salud.sinDatos}</div>
              <div className="foot">indicadores sanos · {dx.salud.criticos} críticos</div>
            </div>
          </div>
        </section>
      )}

      <div className="grid3">
        <section className="card" aria-labelledby="t-falta">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge brand"><ClipboardList size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-falta">Tu siguiente paso</h2>
                <p className="desc">Para pasar a la etapa {r.etapa + 1}: {ETAPAS[Math.min(4, r.etapa + 1)].nombre}</p>
              </div>
            </div>
          </div>
          <ul className="checklist" data-testid="requisitos">
            {r.requisitosSiguiente.map((q) => (
              <li key={q.texto} className={q.cumple ? 'ok' : ''}>
                <span className="check-ico" aria-label={q.cumple ? 'Cumplido' : 'Pendiente'}>
                  <Check size={13} strokeWidth={3} />
                </span>
                <span>{q.texto}</span>
              </li>
            ))}
          </ul>
          {!completo && (
            <button className="btn primary" style={{ marginTop: 14 }} onClick={() => ir('diagnostico')}>
              Comenzar mi diagnóstico <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
          {r.motivoBloqueo && <p className="small faint" style={{ marginTop: 12 }}>{r.motivoBloqueo}</p>}
        </section>

        <section className="card" aria-labelledby="t-param">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge warn"><SlidersHorizontal size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-param">Datos de mercado</h2>
                <p className="desc">Inflación, Cetes, Banxico, IVA, ISR y UMA</p>
              </div>
            </div>
          </div>
          <div className="ring-row">
            <div className="ring" style={{ ['--p' as string]: (confirmados / totalMercado) * 100 }} aria-label={`${confirmados} de ${totalMercado} al día`}>
              <span>{confirmados}/{totalMercado}</span>
            </div>
            <p className="small muted" data-testid="avisos-parametros">
              {avisos.length === 0 ? 'Todos al día.' : `${avisos.length} ${avisos.length === 1 ? 'valor por revisar' : 'valores por revisar'}: confírmalos antes de usar las proyecciones.`}
            </p>
          </div>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => ir('parametros')}>
            Revisar parámetros <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>

        <section className="card" aria-labelledby="t-resp">
          <div className="card-head">
            <div className="card-title">
              <span className={`icon-badge ${dias === null || dias > 30 ? 'crit' : 'ok'}`}><ShieldCheck size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-resp">Tu respaldo</h2>
                <p className="desc">{dias === null ? 'Todavía no tienes ninguno' : dias === 0 ? 'Hiciste uno hoy' : `El último fue hace ${dias} ${dias === 1 ? 'día' : 'días'}`}</p>
              </div>
            </div>
          </div>
          <p className="small muted">Tus datos viven solo aquí. Un respaldo cifrado te protege si pierdes o cambias de equipo.</p>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => ir('datos')}>
            {dias === null ? 'Crear mi primer respaldo' : 'Ver tus datos'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  );
}

function DineroLibre({ libre, actualizar }: { libre: NonNullable<ReturnType<typeof useDiagnostico>['libre']>; actualizar: () => void }) {
  const [monto, setMonto] = useState('');
  const m = leerMonto(monto);
  const r = m !== null && m > 0 ? meAlcanza(m, libre) : null;
  const cobro = new Date(`${libre.proximoCobro}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <section className="card" aria-labelledby="t-libre" data-testid="dinero-libre">
      <div className="libre-hero">
        <div>
          <span className="eyebrow micro"><Wallet size={14} aria-hidden="true" />Dinero intocable</span>
          <h2 id="t-libre" className="small muted" style={{ fontFamily: 'var(--font-ui)', fontWeight: 600 }}>Puedes gastar hasta tu cobro del {cobro}</h2>
          {libre.cobros && <YaMePagaron cobros={libre.cobros} />}
          <div className="libre-big" style={{ color: libre.libre > 0 ? 'var(--ink)' : 'var(--crit-ink)' }} data-testid="libre-monto">{formatoMXN(libre.libre)}</div>
          <p className="small muted">{libre.faltante > 0 ? `Te faltan ${formatoMXN(libre.faltante)} para cubrir lo comprometido.` : `Unos ${formatoMXN(libre.librePorDia)} al día durante ${libre.dias} ${libre.dias === 1 ? 'día' : 'días'}.`}</p>
          <div className="alcanza">
            <label className="field">
              <span className="label">¿Me alcanza para gastar…?</span>
              <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="Ej. 1,000" data-testid="me-alcanza" />
            </label>
            {r && (
              <p className="small" style={{ marginTop: 10, fontWeight: 650, color: r.alcanza ? 'var(--ok-ink)' : 'var(--crit-ink)' }} role="status" data-testid="me-alcanza-respuesta">
                {r.alcanza ? `Sí. Te quedarían ${formatoMXN(r.quedaria)} libres hasta tu cobro.` : `No. Te faltarían ${formatoMXN(-r.quedaria)}: tocarías dinero comprometido.`}
              </p>
            )}
          </div>
        </div>
        <div>
          <BarraPartes
            titulo={`A dónde va tu dinero hasta el ${cobro}`}
            testid="libre-barra"
            partes={[
              { clave: 'pagos', nombre: 'Pagos con fecha', monto: libre.comprometido, color: 0 },
              { clave: 'reserva', nombre: 'Súper y transporte', monto: libre.reserva, color: 1 },
              { clave: 'sobres', nombre: 'Apartado en sobres', monto: libre.apartado, color: 2 },
              { clave: 'libre', nombre: 'Libre para gastar', monto: libre.libre, color: 3 },
            ]}
          />
          <ul className="libre-rows" style={{ marginTop: 14 }}>
            <li><span>En tus cuentas y efectivo</span><span className="num">{formatoMXN(libre.enCuentas)}</span></li>
            <li><span>− Pagos antes de tu cobro{libre.detalleComprometido.length ? ` (${libre.detalleComprometido.map((c) => c.concepto).join(', ')})` : ''}</span><span className="num">{formatoMXN(libre.comprometido)}</span></li>
            <li><span>− Apartado en sobres</span><span className="num">{formatoMXN(libre.apartado)}</span></li>
            <li><span>− Reserva para súper y transporte</span><span className="num">{formatoMXN(libre.reserva)}</span></li>
            <li><span>Libre para gastar</span><span className="num">{formatoMXN(libre.libre)}</span></li>
          </ul>
          <ApartarColchon />
          {libre.sinDia.length > 0 && (
            <div className="notice warn" style={{ marginTop: 12 }} data-testid="pagos-sin-dia">
              <p className="small">
                <b>{plural(libre.sinDia.length, 'pago sin día', 'pagos sin día')}</b> ({libre.sinDia.join(', ')}): no se descuentan porque no se sabe si caen antes de tu cobro. Agrégales el día en el diagnóstico.
              </p>
            </div>
          )}
          <div className="row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
            <span className="small faint">{libre.fechaSaldos ? `Con los saldos del ${formatoFecha(libre.fechaSaldos)}` : 'Sin saldos capturados'}</span>
            <button className="btn sm" onClick={actualizar} data-testid="actualizar-saldos">
              <RefreshCw size={14} aria-hidden="true" />
              Actualizar saldos
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            <Etiqueta tipo="CALCULO" formula="Efectivo y débito personales (sin colchón, vales ni dinero del negocio) − cargos con día fijo hasta tu próximo cobro − sobres intocables − reserva diaria de gastos necesarios (menos lo que cubren tus vales)." supuestos={['Los saldos son los que capturaste; actualízalos para que el cálculo sea exacto.', 'Solo cuenta los cargos a los que les pusiste día.']} />
          </div>
        </div>
      </div>
    </section>
  );
}
