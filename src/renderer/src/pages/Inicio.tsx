// Inicio: cuatro cuadros y nada más. Cuánto tienes, cuánto debes, cuándo pagas y tu progreso. Lo demás vive en "Más".
import { formatoMXN } from '@shared/dinero';
import { nombreMes } from '@shared/fechas';
import type { Ir } from '../App';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvanceDeudas, usePlanSalida } from '../deudas/comun';
import { Calendario } from '../components/Calendario';
import { Progreso } from '../components/Progreso';
import { Numero } from '../components/Numero';

const pesos = (c: number) => formatoMXN(c, { sinCentavos: true });
const dia = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' }).replace(',', '');

export function Inicio({ ir }: { ir: Ir }) {
  const { perfil } = useDatos();
  if (!perfil.diagnosticoCompleto) return <Empezar ir={ir} />;
  return (
    <div className="page bento" data-testid="inicio">
      <h1 className="sr-only">Inicio</h1>
      <div className="bt-par">
        <Tienes ir={ir} />
        <Debes ir={ir} />
      </div>
      <Calendario />
      <Progreso />
    </div>
  );
}

/** Todo tu dinero (efectivo, débito y colchón) y, de eso, cuánto puedes gastar hasta que te paguen. */
function Tienes({ ir }: { ir: Ir }) {
  const { filas, saldos, libre } = useDiagnostico();
  const cuentas = filas.cuentas.filter((c) => !c.archivada && c.ambito === 'personal' && !c.restringida && (c.tipo === 'efectivo' || c.tipo === 'debito'));
  const total = cuentas.reduce((a, c) => a + (saldos.get(c.id) ?? 0), 0);
  return (
    <button className="bt bt-tienes" onClick={() => ir('dinero')} data-testid="inicio-tienes">
      <span className="bt-t">Tienes</span>
      <span className="bt-abajo">
        <Numero testid="inicio-total" texto={pesos(total)} />
        <span className="bt-nota">
          {!libre ? 'Agrega los días que te pagan' : libre.faltante > 0 ? <>Te faltan <b>{pesos(libre.faltante)}</b> para tus pagos</> : <>Puedes gastar <b data-testid="inicio-puedes">{pesos(libre.libre)}</b> hasta el {dia(libre.proximoCobro)}</>}
        </span>
        {!!libre?.vales && <span className="bt-nota" data-testid="inicio-vales">Y {pesos(libre.vales)} en vales</span>}
      </span>
    </button>
  );
}

function Debes({ ir }: { ir: Ir }) {
  const { plan } = usePlanSalida();
  const debes = useAvanceDeudas().actual;
  return (
    <button className="bt bt-debes" onClick={() => ir('deudas')} data-testid="inicio-debes">
      <span className="bt-t">Debes</span>
      <span className="bt-abajo">
        <Numero testid="inicio-deuda" texto={pesos(debes)} />
        <span className="bt-nota">
          {debes <= 0 ? 'Ya no debes nada' : plan.fechaLibre ? <>Pagas <b>{pesos(plan.pagoMensual)}</b> al mes y terminas en {nombreMes(plan.fechaLibre)}</> : <>Pagas <b>{pesos(plan.pagoMensual)}</b> al mes</>}
        </span>
      </span>
    </button>
  );
}

/** Primera vez: una sola cosa que hacer. */
function Empezar({ ir }: { ir: Ir }) {
  return (
    <div className="page bento empezar" data-testid="inicio">
      <section className="bt bt-tienes">
        <h1 className="bt-t">Empieza aquí</h1>
        <div className="bt-abajo">
          <p className="empezar-t">Dime lo que ganas, lo que gastas y lo que debes</p>
          <p className="bt-nota">Con eso verás cuánto tienes, cuánto debes, cuándo pagas y tu progreso.</p>
          <button className="btn oscuro lg" onClick={() => ir('diagnostico')} data-testid="ir-diagnostico">Comenzar mi diagnóstico</button>
        </div>
      </section>
      <section className="bt">
        <h2>¿Ya usabas la app?</h2>
        <p className="bt-nota">Recupera todo con tu respaldo.</p>
        <button className="btn" onClick={() => ir('datos')}>Restaurar un respaldo</button>
      </section>
      <section className="bt">
        <h2>¿Solo quieres probar?</h2>
        <p className="bt-nota">Compara formas de pagar tus deudas sin guardar nada.</p>
        <button className="btn" onClick={() => ir('simulador')} data-testid="ir-simulador">Abrir el simulador</button>
      </section>
    </div>
  );
}
