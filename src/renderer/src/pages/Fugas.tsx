// Dinero recuperable: fugas detectadas en tus movimientos (gastos hormiga, gustos, comisiones, suscripciones y cobros
// dobles), plan de recorte con las 3 que más liberan, racha de semanas cumpliéndolo y cargos recurrentes.
import { useMemo } from 'react';
import { CircleCheck, Droplets, Flame, Plus, Repeat, Scissors, TriangleAlert } from 'lucide-react';
import { formatoMXN, type Centavos } from '@shared/dinero';
import { formatoFecha, hoy, mesDe } from '@shared/fechas';
import { NOMBRE_FRECUENCIA } from '@shared/frecuencias';
import { detectarFugas, planRecorte, rachaRecorte, type Fuga } from '@shared/fugas';
import { cargosDuplicados, detectarRecurrentes } from '@shared/recurrentes';
import { patronDe } from '@shared/comercios';
import type { Fila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { Avance, Encabezado, Vacio } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';

const TIPO: Record<Fuga['tipo'], string> = { hormiga: 'Gasto hormiga', gusto: 'Gusto', comisiones: 'Comisiones', suscripcion: 'Suscripción', duplicado: 'Cobro doble' };

export function Fugas({ ir }: { ir: Ir }) {
  const { v } = useDatos();
  const { dx, filas } = useDiagnostico();
  const recortes = useTabla('recortes').filas ?? [];
  const avisar = useAvisar();
  const h = hoy();
  const recurrentes = useMemo(() => detectarRecurrentes(filas.movimientos, h), [filas.movimientos, h]);
  const r = useMemo(() => detectarFugas({ movs: filas.movimientos, categorias: filas.categorias, hoy: h, v, recurrentes, duplicados: cargosDuplicados(filas.movimientos) }), [filas.movimientos, filas.categorias, h, v, recurrentes]);
  const cab = <Encabezado icono={Droplets} grupo="Día a día" titulo="Dinero recuperable" sub="Lo que se te va sin darte cuenta, calculado con tus movimientos de los últimos 90 días. Tú eliges qué recortar." />;
  if (!filas.movimientos.length) {
    return (
      <div className="page">
        {cab}
        <Vacio icono={Droplets} titulo="Necesito tus movimientos" texto="Registra tus gastos o importa tu estado de cuenta: con unas semanas de datos encuentro las fugas." testid="fugas-vacio">
          <button className="btn primary" onClick={() => ir('movimientos')}>Ir a movimientos</button>
        </Vacio>
      </div>
    );
  }
  const activos = recortes.filter((x) => x.activo && x.origen?.startsWith('fuga:'));
  const plan = planRecorte(r).filter((f) => !activos.some((a) => a.origen === `fuga:${f.id}`));
  const etapa = dx.etapa.etapa;
  const destino = etapa <= 2 ? 'deudas' : etapa === 3 ? 'fondo' : 'inversion';

  const aceptar = async (f: Fuga) => {
    try {
      await api.guardar('recortes', { descripcion: f.titulo.split(':')[0], montoMensual: f.recuperable, desde: mesDe(h), destino, categoriaId: f.categoriaId, limiteMensual: Math.max(0, f.mensual - f.recuperable), origen: `fuga:${f.id}` });
      avisar('ok', `Recorte aceptado: hasta ${formatoMXN(f.mensual - f.recuperable)} al mes.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <div className="page">
      {cab}
      <section className="result-hero" aria-live="polite">
        <span className="micro">Podrías recuperar</span>
        <div className="big display" data-testid="recuperable">{formatoMXN(r.recuperableMensual)} al mes</div>
        <p className="lead">{formatoMXN(r.recuperableAnual)} al año{r.reclamable > 0 ? `, más ${formatoMXN(r.reclamable)} de posibles cobros dobles que puedes reclamar` : ''}. Calculado con {r.dias} días de movimientos.</p>
        <div style={{ marginTop: 12 }}><Etiqueta tipo="ESTIMACION" formula={`Gastos de gusto y hormiga: recorte del ${Math.round(v.hallazgo_recorte_deseos * 100)} %. Intereses y comisiones: se pueden evitar por completo. Promedio mensual = total de la ventana × 30 / días.`} supuestos={['Tu patrón de gasto sigue igual.', 'El porcentaje de recorte es un parámetro editable.']} /></div>
      </section>
      {r.preliminar && <div className="notice warn"><TriangleAlert size={18} aria-hidden="true" color="var(--warn-ink)" /><p className="small">Tienes menos de 30 días de movimientos: el resultado es preliminar.</p></div>}

      {activos.length > 0 && (
        <section className="card" aria-labelledby="t-recortes">
          <div className="card-head">
            <div className="card-title"><span className="icon-badge ok"><Flame size={18} aria-hidden="true" /></span><div><h2 id="t-recortes">Tu plan de recorte</h2><p className="desc">Cada semana dentro del límite suma a tu racha.</p></div></div>
          </div>
          <ul className="sug-list" data-testid="recortes-activos">
            {activos.map((a) => <RecorteActivo key={a.id} r={a} />)}
          </ul>
        </section>
      )}

      {plan.length > 0 && (
        <section className="card" aria-labelledby="t-plan">
          <div className="card-head">
            <div className="card-title"><span className="icon-badge brand"><Scissors size={18} aria-hidden="true" /></span><div><h2 id="t-plan">{activos.length ? 'Siguientes recortes sugeridos' : 'Empieza con estos 3'}</h2><p className="desc">Los que más liberan. Acepta uno y te pongo un límite semanal.</p></div></div>
          </div>
          <ul className="sug-list" data-testid="plan-recorte">
            {plan.map((f) => (
              <li key={f.id} className="sug">
                <div className="sug-top">
                  <div style={{ flex: 1 }}><b>{f.titulo}</b><p className="small muted">{f.detalle}</p></div>
                  <div className="sug-v"><span className="display num">{formatoMXN(f.recuperable)}<span className="small faint">/mes</span></span></div>
                </div>
                <button className="btn sm" style={{ marginTop: 8 }} onClick={() => aceptar(f)} data-testid={`aceptar-${f.id}`}><CircleCheck size={14} aria-hidden="true" />Aceptar recorte</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card" aria-labelledby="t-fugas">
        <h2 id="t-fugas" style={{ marginBottom: 12 }}>Todo lo que encontré</h2>
        {r.fugas.length === 0 ? <p className="muted">Sin fugas evidentes. ¡Bien!</p> : (
          <ul className="mov-lista" data-testid="lista-fugas">
            {r.fugas.map((f) => (
              <li key={f.id} className="mov">
                <span className={`chip ${f.tipo === 'duplicado' ? 'crit' : f.tipo === 'comisiones' ? 'serious' : 'brand'}`}>{TIPO[f.tipo]}</span>
                <div className="mov-txt"><b>{f.titulo}</b><span className="small faint">{f.detalle}</span></div>
                <span className="display num">{f.unaVez ? formatoMXN(f.unaVez) : f.recuperable ? `${formatoMXN(f.recuperable)}/mes` : `${formatoMXN(f.mensual)}/mes`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Recurrentes recurrentes={recurrentes} fijos={filas.gastosFijos} />
    </div>
  );
}

function RecorteActivo({ r }: { r: Fila<'recortes'> }) {
  const { v } = useDatos();
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const racha = rachaRecorte({ origen: r.origen, categoriaId: r.categoriaId, limiteMensual: r.limiteMensual ?? 0, desde: r.desde }, filas.movimientos, filas.categorias, hoy(), v.fuga_hormiga_max);
  return (
    <li className="sug" data-testid="recorte">
      <div className="sug-top">
        <div style={{ flex: 1 }}>
          <b>{r.descripcion}</b>
          <p className="small muted">Límite: {formatoMXN(r.limiteMensual ?? 0)} al mes ({formatoMXN(racha.limiteSemanal)} por semana). Esta semana: {formatoMXN(racha.gastadoEstaSemana)}.</p>
        </div>
        <span className={`chip ${racha.semanas > 0 ? 'ok' : ''}`} data-testid="racha"><Flame aria-hidden="true" />{racha.semanas} {racha.semanas === 1 ? 'semana' : 'semanas'}</span>
      </div>
      <div style={{ marginTop: 10 }}><Avance valor={racha.limiteSemanal ? racha.gastadoEstaSemana / racha.limiteSemanal : 0} estado={racha.vaBien ? 'ok' : 'crit'} etiqueta={`Esta semana ${formatoMXN(racha.gastadoEstaSemana)} de ${formatoMXN(racha.limiteSemanal)}`} /></div>
      <div className="row" style={{ marginTop: 8 }}>
        <span className="small faint">{racha.vaBien ? 'Vas bien esta semana.' : 'Esta semana ya te pasaste; la racha se reinicia el lunes.'} Liberas {formatoMXN(r.montoMensual)} al mes.</span>
        <button className="btn ghost sm" onClick={() => api.guardar('recortes', { id: r.id, activo: false }).catch((e) => avisar('error', mensajeError(e)))}>Terminar</button>
      </div>
    </li>
  );
}

function Recurrentes({ recurrentes, fijos }: { recurrentes: ReturnType<typeof detectarRecurrentes>; fijos: Fila<'gastosFijos'>[] }) {
  const avisar = useAvisar();
  const yaEsFijo = (clave: string) => fijos.some((g) => patronDe(g.nombre) === clave);
  const agregar = async (x: (typeof recurrentes)[number]) => {
    try {
      await api.guardar('gastosFijos', { nombre: x.nombre.slice(0, 60), categoria: x.esSuscripcion ? 'suscripciones' : 'otro', monto: x.montoTipico as Centavos, frecuencia: x.frecuencia, diaCargo: Number(x.ultima.slice(8)), esencial: !x.esSuscripcion });
      avisar('ok', `${x.nombre} quedó en tus gastos fijos.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  if (!recurrentes.length) return null;
  return (
    <section className="card" aria-labelledby="t-rec">
      <div className="card-head">
        <div className="card-title"><span className="icon-badge"><Repeat size={18} aria-hidden="true" /></span><div><h2 id="t-rec">Cargos que se repiten</h2><p className="desc">Mismo comercio, monto parecido y fechas regulares. Agrégalos a tus gastos fijos para que cuenten en tu plan.</p></div></div>
      </div>
      <ul className="mov-lista" data-testid="recurrentes">
        {recurrentes.map((x) => (
          <li key={x.clave} className="mov">
            <div className="mov-txt"><b>{x.nombre}</b><span className="small faint">{NOMBRE_FRECUENCIA[x.frecuencia]} · {x.ocurrencias} cargos · {x.vigente ? `próximo cerca del ${formatoFecha(x.proxima)}` : 'ya no apareció: ¿lo cancelaste?'}</span></div>
            <span className="display num">{formatoMXN(x.montoTipico)}</span>
            {yaEsFijo(x.clave) ? <span className="chip ok"><CircleCheck aria-hidden="true" />En tus fijos</span> : <button className="btn sm" onClick={() => agregar(x)}><Plus size={14} aria-hidden="true" />A gastos fijos</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
