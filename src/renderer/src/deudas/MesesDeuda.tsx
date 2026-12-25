// "Cuándo terminas cada una": un calendario de meses. En verde, el mes en que liquidas cada deuda. Al tocar un mes
// ves cuánto deberás entonces y cuánto dinero liberas. Sale de la misma simulación del plan.
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatoMXN } from '@shared/dinero';
import { mesesEntre, nombreMes, sumarMeses, type Mes } from '@shared/fechas';
import { Etiqueta } from '../components/Etiqueta';
import { useInstrucciones } from './QueHacer';

const pesos = (c: number) => formatoMXN(c, { sinCentavos: true });
const POR_VISTA = 12;

export function MesesDeuda() {
  const { plan, q } = useInstrucciones();
  const [vista, setVista] = useState(0);
  const [elegido, setElegido] = useState<Mes | null>(null);
  if (!plan.fechaLibre) return null;
  const inicio = sumarMeses(plan.inicio, -1);
  const vistas = Math.ceil((mesesEntre(inicio, plan.fechaLibre) + 2) / POR_VISTA);
  const hoyDebes = plan.deudas.reduce((a, d) => a + d.saldo, 0);
  const debes = (m: Mes) => {
    const n = mesesEntre(plan.inicio, m) + 1;
    return n <= 0 ? hoyDebes : (plan.elegido.detalle?.find((x) => x.mes === n)?.saldoTotal ?? 0);
  };
  const terminan = (m: Mes) => plan.porDeuda.filter((d) => d.fecha === m).map((d) => d.nombre);
  const libera = (m: Mes) => q.cascada.filter((c) => c.fecha === m).reduce((a, c) => a + c.libera, 0);
  const desde = sumarMeses(inicio, vista * POR_VISTA);
  const meses = Array.from({ length: POR_VISTA }, (_, i) => sumarMeses(desde, i));
  const primera = plan.porDeuda.map((d) => d.fecha).filter((f): f is Mes => !!f).sort()[0];
  const m = elegido && meses.includes(elegido) ? elegido : meses.includes(primera) ? primera : (meses.find((x) => terminan(x).length) ?? meses[0]);
  const acaba = terminan(m);
  const yaLibre = m > plan.fechaLibre;
  const ir = (n: number) => { setVista(vista + n); setElegido(null); };

  return (
    <section className="bt bt-meses" aria-labelledby="t-meses" data-testid="meses-deuda">
      <div className="cal-head">
        <h2 id="t-meses">Cuándo terminas cada una</h2>
        {vistas > 1 && (
          <div className="cal-mes" role="group" aria-label="Meses">
            <button onClick={() => ir(-1)} disabled={vista === 0} aria-label="Meses anteriores"><ChevronLeft size={20} aria-hidden="true" /></button>
            <span aria-live="polite">{meses[0].slice(0, 4) === meses[11].slice(0, 4) ? meses[0].slice(0, 4) : `${meses[0].slice(0, 4)} a ${meses[11].slice(0, 4)}`}</span>
            <button onClick={() => ir(1)} disabled={vista >= vistas - 1} aria-label="Meses siguientes" data-testid="meses-siguientes"><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <div className="meses-grid">
        {meses.map((x) => {
          const t = terminan(x);
          const libre = x > plan.fechaLibre!;
          const texto = t.length > 1 ? `${t.length} deudas` : (t[0] ?? (libre && mesesEntre(plan.fechaLibre!, x) === 1 ? 'Libre' : ''));
          return (
            <button key={x} className={texto ? 'fin' : libre ? 'libre' : ''} aria-pressed={x === m} aria-label={`${nombreMes(x)}${t.length ? `, terminas ${t.join(' y ')}` : `, debes ${pesos(debes(x))}`}`} onClick={() => setElegido(x)}>
              <span>{nombreMes(x).slice(0, 3)}</span>
              {texto && <b>{texto}</b>}
            </button>
          );
        })}
      </div>
      <div className="meses-nota" aria-live="polite">
        <b>{yaLibre ? 'Ya no debes nada' : `En ${nombreMes(m)} deberás ${pesos(debes(m))}`}</b>
        <span>{yaLibre ? `Tus ${pesos(plan.pagoMensual)} al mes ya son para ti.` : acaba.length ? `Terminas ${acaba.join(' y ')}${libera(m) > 0 ? ` y liberas ${pesos(libera(m))} al mes` : ''}.` : `Pagas ${pesos(plan.pagoMensual)} al mes y sigue bajando.`}</span>
      </div>
      <Etiqueta tipo="ESTIMACION" formula="Mes a mes: interés sobre el saldo (× 1.16 si cobra IVA), mínimos de todas y el extra a la deuda prioritaria; al liquidarla, su pago pasa a la siguiente ese mismo mes." supuestos={['Tasas y mínimos como hoy.', 'Sin compras nuevas con tarjeta.', 'Las deudas con intereses fijos quedan al final: pagarles antes no ahorra intereses.']} />
    </section>
  );
}
