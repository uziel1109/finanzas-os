// "Tu progreso": qué parte de tus deudas ya pagaste, con una marca donde terminas cada una, y cómo va tu colchón.
import { useEffect, useRef, useState } from 'react';
import { hitosEnBarra } from '@shared/avance';
import { formatoMXN } from '@shared/dinero';
import { nombreMes } from '@shared/fechas';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvanceDeudas, usePlanSalida } from '../deudas/comun';

const mesCorto = (m: string) => `${nombreMes(m).slice(0, 3)} ${m.slice(0, 4)}`;
const pesos = (c: number) => formatoMXN(c, { sinCentavos: true });

export function Barra({ fraccion, marcas = [], etiqueta }: { fraccion: number; marcas?: number[]; etiqueta: string }) {
  return (
    <div className="prog-barra" role="img" aria-label={etiqueta}>
      <i style={{ width: `${Math.min(100, Math.max(0, fraccion * 100))}%` }} />
      {marcas.map((m) => <span key={m} style={{ left: `${m * 100}%` }} />)}
    </div>
  );
}

/** Tu colchón contra su meta (1 mes de gastos esenciales, o lo que tengas en Parámetros). */
export function useColchon() {
  const { v } = useDatos();
  const { dx, filas, saldos } = useDiagnostico();
  const tienes = filas.cuentas.filter((c) => c.esColchon && !c.archivada).reduce((a, c) => a + Math.max(0, saldos.get(c.id) ?? 0), 0);
  const meta = Math.round(dx.esenciales * v.colchon_minimo_meses);
  return { tienes, meta, fraccion: meta > 0 ? Math.min(1, tienes / meta) : null };
}

/** Cuándo terminas cada deuda, con su lugar en la barra. */
function useHitos(ancho: number) {
  const { plan } = usePlanSalida();
  const avance = useAvanceDeudas();
  const hoyDebes = plan.deudas.reduce((a, d) => a + d.saldo, 0);
  const saldoAlTerminar = (n: number) => plan.elegido.detalle?.find((m) => m.mes === n)?.saldoTotal ?? 0;
  const hitos = plan.porDeuda.filter((d) => d.fecha && d.mesLiquidacion).map((d) => ({ nombre: d.nombre, mes: d.fecha!, saldo: saldoAlTerminar(d.mesLiquidacion!) }));
  return { avance, hitos: hitosEnBarra(avance.fraccion ?? 0, hoyDebes, hitos, ancho) };
}

export function Progreso() {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(280);
  // Según lo que mide la barra (cambia al girar el iPad), se escriben los nombres que caben.
  useEffect(() => {
    if (!caja.current) return;
    const o = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    o.observe(caja.current);
    return () => o.disconnect();
  }, []);
  const { avance, hitos } = useHitos(ancho);
  const colchon = useColchon();
  const pct = avance.fraccion === null ? null : Math.floor(avance.fraccion * 100);
  const libre = avance.fraccion !== null && avance.actual <= 0;
  return (
    <section className="bt bt-progreso" aria-labelledby="t-prog" data-testid="progreso">
      {pct !== null && (
        <div className="prog-deudas" ref={caja}>
          <h2 id="t-prog">Tu progreso</h2>
          <p className="prog-num"><b data-testid="progreso-deudas">{pct} %</b> <span>{libre ? 'pagado: ya no debes nada' : 'de tus deudas ya está pagado'}</span></p>
          <Barra fraccion={avance.fraccion!} marcas={hitos.filter((h) => h.posicion < 0.995).map((h) => h.posicion)} etiqueta={`Ya pagaste ${pct} % de tus deudas. ${hitos.map((h) => `${h.nombres.join(' y ')}: ${nombreMes(h.mes)}`).join('. ')}`} />
          {hitos.length > 0 && (
            <div className="prog-hitos" aria-hidden="true">
              {hitos.filter((h) => h.conNombre).map((h) => (
                <span key={h.mes} className={h.posicion > 0.9 ? 'fin' : ''} style={h.posicion > 0.9 ? undefined : { left: `${h.posicion * 100}%` }}>
                  <b>{h.nombres.length > 1 ? `${h.nombres.length} deudas` : h.nombres[0]}</b>
                  {mesCorto(h.mes)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {colchon.fraccion !== null && (
        <div className="prog-colchon">
          <h2 id={pct === null ? 't-prog' : undefined}>Tu colchón</h2>
          <p className="prog-num"><b data-testid="progreso-colchon">{Math.floor(colchon.fraccion * 100)} %</b></p>
          <Barra fraccion={colchon.fraccion} etiqueta={`Llevas ${pesos(colchon.tienes)} de ${pesos(colchon.meta)}`} />
          <p className="prog-nota">{pesos(colchon.tienes)} de {pesos(colchon.meta)}</p>
        </div>
      )}
    </section>
  );
}
