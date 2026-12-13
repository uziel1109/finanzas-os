import { CalendarPlus, CalendarDays, Pencil } from 'lucide-react';
import { formatoMXN } from '@shared/dinero';
import { hoy } from '@shared/fechas';
import { eventosDeudas, generarIcs, proximosRecordatorios } from '@shared/recordatorios';
import { useDiagnostico } from '../diagnostico/contexto';
import { guardarArchivo } from '../lib/archivos';
import { useAvisar } from '../components/Toasts';
import { mensajeError } from '../api';

export function Recordatorios({ editar }: { editar: () => void }) {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const deudas = filas.deudas.filter((d) => !d.liquidada && d.ambito === 'personal');
  const lista = proximosRecordatorios(deudas, hoy(), 45);
  const eventos = eventosDeudas(deudas, hoy());

  const descargar = async () => {
    try {
      const n = await guardarArchivo(new TextEncoder().encode(generarIcs(eventos)), 'finanzas-os-pagos.ics', 'ics', 'text/calendar');
      if (n) avisar('ok', `Calendario guardado: ${n}. Ábrelo para agregar los recordatorios.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <section className="card" aria-labelledby="t-rec">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><CalendarDays size={18} aria-hidden="true" /></span>
          <div><h2 id="t-rec">Próximos cortes y pagos</h2><p className="desc">Los siguientes 45 días, con el monto para no generar intereses cuando lo capturaste.</p></div>
        </div>
        <button className="btn primary" onClick={descargar} disabled={eventos.length === 0} data-testid="descargar-ics">
          <CalendarPlus size={17} aria-hidden="true" />
          Agregar a mi calendario
        </button>
      </div>
      {lista.length === 0 ? (
        <div className="notice" data-testid="sin-recordatorios">
          <CalendarDays size={18} aria-hidden="true" />
          <div>
            <p className="small">Todavía no hay fechas: agrega el <b>día límite de pago</b> y, en tarjetas, el <b>día de corte</b> de tus deudas.</p>
            <button className="btn sm" style={{ marginTop: 10 }} onClick={editar}><Pencil size={14} aria-hidden="true" />Agregar fechas</button>
          </div>
        </div>
      ) : (
        <ol className="rec-list" data-testid="recordatorios">
          {lista.map((r) => {
            const f = new Date(`${r.fecha}T12:00:00`);
            return (
              <li key={`${r.fecha}-${r.tipo}-${r.deudaId}`} className={`rec ${r.tipo}`}>
                <span className="rec-fecha"><b>{f.getDate()}</b><span>{f.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}</span></span>
                <div>
                  <span className={`chip ${r.tipo === 'pago' ? 'brand' : ''}`} style={{ height: 22, fontSize: 11.5 }}>{r.tipo === 'pago' ? 'Pago' : 'Corte'}</span>
                  <b style={{ display: 'block', marginTop: 4 }}>{r.titulo}</b>
                  <span className="small muted">{r.detalle}</span>
                </div>
                {r.monto !== null && <span className="display rec-monto">{formatoMXN(r.monto)}</span>}
              </li>
            );
          })}
        </ol>
      )}
      <p className="small faint" style={{ marginTop: 12 }}>El archivo .ics funciona con el calendario del iPhone, iPad, Google y Outlook: crea recordatorios mensuales con aviso dos días antes. Se genera aquí, sin enviarse a ningún lado.</p>
    </section>
  );
}
