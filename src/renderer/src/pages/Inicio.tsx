import { ArrowRight, CircleCheck, Circle, Info, Lock, TriangleAlert } from 'lucide-react';
import { ETAPAS, determinarEtapa } from '@shared/etapas';
import { hoy } from '@shared/fechas';
import { parametrosIniciales, revisarParametros, valores } from '@shared/parametros';
import type { Pagina } from '../App';

const ALTURAS = [46, 58, 70, 84, 100];

export function Inicio({ ir }: { ir: (p: Pagina) => void }) {
  const params = parametrosIniciales();
  // Sin datos capturados todavía: la app empieza en la etapa 0 (diagnóstico).
  const r = determinarEtapa(
    { diagnosticoCompleto: false, superavitMensual: 0, generaDeudaNueva: false, fondoLiquido: 0, gastosEsenciales: 0, mesesFondoObjetivo: 3, mesesSeguidosNivelSano: 0, deudasActuales: [] },
    valores(params),
  );
  const avisos = revisarParametros(params, hoy());

  return (
    <div className="page">
      <header>
        <p className="kick">Etapa actual: {r.etapa} · {ETAPAS[r.etapa].nombre}</p>
        <h1>Primero ordenar y salir de deudas; después invertir.</h1>
        <p className="lead">FINANZAS OS te guía por cinco etapas, en orden. Siempre verás en cuál estás y qué te falta para pasar a la siguiente.</p>
      </header>

      <section className="card" aria-labelledby="t-etapas">
        <h2 id="t-etapas">Tus etapas</h2>
        <div className="stairs" role="list" data-testid="escalera">
          {ETAPAS.map((e, i) => (
            <div
              key={e.n}
              role="listitem"
              className={`st${e.n < r.etapa ? ' done' : ''}${e.n === r.etapa ? ' now' : ''}`}
              style={{ ['--h' as string]: `${ALTURAS[i]}%`, ['--w' as string]: `${Math.min(100, ALTURAS[i])}%` }}
              aria-current={e.n === r.etapa ? 'step' : undefined}
            >
              <span className="n">Etapa {e.n}</span>
              <b>{e.nombre}</b>
              <span>{e.resumen}</span>
              {e.n === 4 && !r.inversionDesbloqueada && <Lock className="lk" size={20} aria-label="Bloqueada" />}
            </div>
          ))}
        </div>
        {r.motivoBloqueo && <p className="small muted" style={{ marginTop: 10 }}>{r.motivoBloqueo} Se desbloquea con deuda sana durante 2 meses y el fondo de emergencia completo.</p>}
      </section>

      <div className="grid2">
        <section className="card" aria-labelledby="t-falta">
          <h2 id="t-falta">Qué te falta para pasar a la etapa {r.etapa + 1}</h2>
          <ul className="reqs" data-testid="requisitos">
            {r.requisitosSiguiente.map((q) => (
              <li key={q.texto}>
                {q.cumple ? <CircleCheck size={18} color="var(--ok)" aria-label="Cumplido" /> : <Circle size={18} color="var(--soft)" aria-label="Pendiente" />}
                <span>{q.texto}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="t-param">
          <h2 id="t-param">Datos de mercado y fiscales</h2>
          {avisos.length > 0 ? (
            <div className="notice" style={{ marginTop: 10 }}>
              <TriangleAlert size={18} color="var(--serious)" aria-hidden="true" />
              <div>
                <b>{avisos.length} valores por confirmar</b>
                <p className="small muted">Inflación, Cetes, tasa de Banxico, IVA, retención de ISR y UMA. Son propuestas: confírmalas antes de usar las proyecciones.</p>
              </div>
            </div>
          ) : (
            <p className="muted">Todos los datos están al día.</p>
          )}
          <button className="btn" style={{ marginTop: 12 }} onClick={() => ir('parametros')}>
            Ver parámetros <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </div>

      <section className="notice" aria-label="Estado de la versión">
        <Info size={18} aria-hidden="true" />
        <div>
          <b>Vista previa del motor</b>
          <p className="small muted">
            Esta versión trae el motor de cálculo probado y el simulador de deudas. La captura del diagnóstico, los gastos fijos, las deudas y los movimientos llegan cuando se confirme la
            propuesta de arquitectura y base de datos. Todavía no se guarda ningún dato.
          </p>
          <button className="btn primary" style={{ marginTop: 12 }} onClick={() => ir('simulador')} data-testid="ir-simulador">
            Probar el simulador de deudas <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
