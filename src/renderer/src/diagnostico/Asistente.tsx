// Asistente del diagnóstico: 6 pasos que guardan al avanzar. Puedes salir y volver: nada se pierde.
import { useRef, useState, type ForwardRefExoticComponent, type RefAttributes } from 'react';
import { ArrowLeft, ArrowRight, Check, ClipboardList, Sparkles } from 'lucide-react';
import { hoy, mesDe, sumarMeses } from '@shared/fechas';
import { api, mensajeError } from '../api';
import { useDatos } from '../datos';
import { useAvisar } from '../components/Toasts';
import { calcular, useDiagnostico } from './contexto';
import { PasoBienvenida } from './pasos/PasoBienvenida';
import { PasoIngresos } from './pasos/PasoIngresos';
import { PasoFijos } from './pasos/PasoFijos';
import { PasoVariables } from './pasos/PasoVariables';
import { PasoDeudas } from './pasos/PasoDeudas';
import { PasoDinero } from './pasos/PasoDinero';

/** Cada paso guarda lo capturado y devuelve un mensaje si algo no es válido. */
export interface PasoRef {
  guardar(): Promise<string | null>;
}
type Paso = ForwardRefExoticComponent<RefAttributes<PasoRef>>;

export const PASOS: { id: string; nombre: string; comp: Paso }[] = [
  { id: 'bienvenida', nombre: 'Inicio', comp: PasoBienvenida },
  { id: 'ingresos', nombre: 'Ingresos', comp: PasoIngresos },
  { id: 'fijos', nombre: 'Gastos fijos', comp: PasoFijos },
  { id: 'variables', nombre: 'Gastos variables', comp: PasoVariables },
  { id: 'deudas', nombre: 'Deudas', comp: PasoDeudas },
  { id: 'dinero', nombre: 'Tu dinero', comp: PasoDinero },
];

export function Asistente({ pasoInicial = 0, terminar }: { pasoInicial?: number; terminar: () => void }) {
  const { perfil, v } = useDatos();
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const [paso, setPaso] = useState(pasoInicial);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<PasoRef>(null);
  const Actual = PASOS[paso].comp;
  const ultimo = paso === PASOS.length - 1;

  const ir = async (destino: number) => {
    setError(null);
    setOcupado(true);
    try {
      const err = destino > paso ? await ref.current?.guardar() : await ref.current?.guardar().catch(() => null);
      if (err && destino > paso) {
        setError(err);
        return;
      }
      setPaso(destino);
      document.querySelector('.main')?.scrollTo({ top: 0 });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  // Volver al reporte guarda primero lo que acabas de escribir.
  const volver = async () => {
    setError(null);
    setOcupado(true);
    try {
      const err = await ref.current?.guardar();
      if (err) setError(err);
      else terminar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const finalizar = async () => {
    setError(null);
    setOcupado(true);
    try {
      const err = await ref.current?.guardar();
      if (err) {
        setError(err);
        return;
      }
      const mes = mesDe(hoy());
      const p = await api.guardar('perfil', { id: 'perfil', diagnosticoCompleto: true, inicioPlan: perfil.inicioPlan ?? sumarMeses(mes, 1) });
      // Foto del mes: para ver tu evolución y contar los meses seguidos de nivel sano de deuda.
      const leidas = await Promise.all((['ingresos', 'gastosFijos', 'estimaciones', 'deudas', 'msi', 'cuentas', 'sobres', 'fotosMensuales'] as const).map((t) => api.listar(t)));
      const [ingresos, gastosFijos, estimaciones, deudas, msi, cuentas, sobres, fotosMensuales] = leidas;
      const { dx } = calcular({ ...filas, ingresos, gastosFijos, estimaciones, deudas, msi, cuentas, sobres, fotosMensuales } as typeof filas, p, v);
      await api.guardar('fotosMensuales', { id: mes, foto: { ...dx.foto, resumen: { superavit: dx.superavit, gastos: dx.gastos, etapa: dx.etapa.etapa, indicadores: Object.fromEntries(dx.indicadores.map((i) => [i.id, i.estado])) } } });
      avisar('ok', 'Listo: tu diagnóstico está guardado.');
      terminar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow micro"><ClipboardList size={14} aria-hidden="true" />Diagnóstico guiado</span>
          <h1>{paso === 0 ? 'Tu radiografía financiera' : PASOS[paso].nombre}</h1>
        </div>
        {perfil.diagnosticoCompleto && (
          <button className="btn ghost" onClick={volver} disabled={ocupado} data-testid="volver-reporte">Guardar y volver al reporte</button>
        )}
      </header>

      <nav className="wizard-steps" aria-label="Pasos del diagnóstico">
        {PASOS.map((p, i) => (
          <button key={p.id} className={`wstep${i < paso ? ' done' : ''}${i === paso ? ' now' : ''}`} aria-current={i === paso ? 'step' : undefined} onClick={() => i !== paso && ir(i)} disabled={ocupado} data-testid={`paso-${p.id}`}>
            <span className="wdot">{i < paso ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
            <span className="wname">{p.nombre}</span>
          </button>
        ))}
      </nav>
      <div className="wizard-bar" aria-hidden="true"><i style={{ width: `${(paso / (PASOS.length - 1)) * 100}%` }} /></div>

      <Actual ref={ref} key={PASOS[paso].id} />

      {error && (
        <div className="notice crit" role="alert" data-testid="error-paso">
          <p>{error}</p>
        </div>
      )}

      <div className="wizard-nav">
        {paso > 0 ? (
          <button className="btn ghost lg" onClick={() => ir(paso - 1)} disabled={ocupado} data-testid="paso-anterior">
            <ArrowLeft size={18} aria-hidden="true" />
            Atrás
          </button>
        ) : (
          <span />
        )}
        {ultimo ? (
          <button className="btn primary lg" onClick={finalizar} disabled={ocupado} data-testid="ver-diagnostico">
            <Sparkles size={18} aria-hidden="true" />
            Ver mi diagnóstico
          </button>
        ) : (
          <button className="btn primary lg" onClick={() => ir(paso + 1)} disabled={ocupado} data-testid="paso-siguiente">
            {paso === 0 ? 'Empezar' : 'Guardar y seguir'}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
