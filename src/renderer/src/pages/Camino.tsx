// "Tu camino": las cinco etapas, qué te falta para la siguiente y lo que conviene tener al día (datos y respaldo).
import { ArrowRight, Check, ClipboardList, Flag, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { ETAPAS } from '@shared/etapas';
import type { Ir } from '../App';
import { useAvisosParametros, useDatos } from '../datos';
import { useEtapa } from '../diagnostico/contexto';
import { Encabezado } from '../components/Comun';
import { diasDesde } from '../lib/tiempo';

const ALTURAS = [42, 55, 68, 82, 100];
const CORTO = ['Gastos, fijos y deudas', 'Cerrar déficit y colchón de 1 mes', 'Hasta el nivel sano', 'De 3 a 6 meses', 'Retiro, metas y largo plazo'];


export function Camino({ ir }: { ir: Ir }) {
  const { params, perfil } = useDatos();
  const r = useEtapa();
  const avisos = useAvisosParametros();
  const totalMercado = Object.values(params).filter((p) => p.caduca).length;
  const confirmados = totalMercado - avisos.length;
  const dias = diasDesde(perfil.ultimoRespaldo);
  return (
    <div className="page">
      <Encabezado titulo="Tu camino" sub="Primero ordenar y salir de deudas; después ahorrar e invertir." />
      <section className="hero hero-camino" aria-labelledby="t-hero">
        <h2 id="t-hero" className="hero-camino-t">Etapa {r.etapa}: {ETAPAS[r.etapa].nombre}</h2>
        <p className="lead">{ETAPAS[r.etapa].resumen}</p>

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
      <div className="grid3">
        <section className="card" aria-labelledby="t-falta">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge"><ClipboardList size={18} aria-hidden="true" /></span>
              <div>
                <h2 id="t-falta">Tu siguiente paso</h2>
                <p className="desc desc-dato">Para pasar a la etapa {r.etapa + 1}: {ETAPAS[Math.min(4, r.etapa + 1)].nombre}</p>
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
          {r.motivoBloqueo && <p className="small faint" style={{ marginTop: 12 }}>{r.motivoBloqueo}</p>}
        </section>

        <section className="card" aria-labelledby="t-param">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-badge"><SlidersHorizontal size={18} aria-hidden="true" /></span>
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
                <p className="desc desc-dato">{dias === null ? 'Todavía no tienes ninguno' : dias === 0 ? 'Hiciste uno hoy' : `El último fue hace ${dias} ${dias === 1 ? 'día' : 'días'}`}</p>
              </div>
            </div>
          </div>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => ir('datos')}>
            {dias === null ? 'Crear mi primer respaldo' : 'Ver tus datos'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  );
}
