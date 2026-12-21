// Tablero de Inicio: tus números clave de un vistazo. Arriba, lo que puedes gastar; abajo, tu próximo pago, lo que
// debes (con cómo baja) y tu colchón. Cada uno te lleva a su pantalla al tocarlo.
import { ChevronRight, CalendarClock, CreditCard, PiggyBank, ShoppingCart } from 'lucide-react';
import { formatoMXN, type Centavos } from '@shared/dinero';
import { diasEntre, fechasEnDias, hoy, mesDe, nombreMes, sumarDias } from '@shared/fechas';
import type { Pagina } from '../App';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { usePlanSalida } from '../deudas/comun';
import { puntosSalida } from '../deudas/GraficaSalida';

const fechaCorta = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

/** Línea de cómo baja lo que debes, mes a mes (sin ejes: el detalle está en Deudas). */
function Tendencia({ valores, etiqueta }: { valores: number[]; etiqueta: string }) {
  if (valores.length < 2) return <span className="tb-espacio" />;
  const max = Math.max(...valores, 1);
  const w = 100;
  const h = 30;
  const pts = valores.map((v, i) => `${((i / (valores.length - 1)) * w).toFixed(2)},${(h - 2 - (v / max) * (h - 4)).toFixed(2)}`);
  return (
    <svg className="tb-linea" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={etiqueta}>
      <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill="var(--brand-soft)" />
      <polyline points={pts.join(' ')} fill="none" stroke="var(--brand)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

interface Proximo {
  concepto: string;
  monto: Centavos;
  fecha: string;
  destino: Pagina;
  mas: number;
}

/** El siguiente pago con fecha (gastos fijos y deudas), sin contar las deudas que ya marcaste como pagadas ese mes. */
function useProximoPago(): Proximo | null {
  const { filas } = useDiagnostico();
  const pagos = useTabla('pagosDeuda').filas ?? [];
  const h = hoy();
  const hasta = sumarDias(h, 45);
  const desde = sumarDias(h, -1);
  const candidatos: Proximo[] = [
    ...filas.gastosFijos.filter((g) => g.activo && g.ambito === 'personal' && g.diaCargo).flatMap((g) => fechasEnDias(desde, hasta, [g.diaCargo!]).slice(0, 1).map((fecha) => ({ concepto: g.nombre, monto: g.monto, fecha, destino: 'fijos' as Pagina, mas: 0 }))),
    ...filas.deudas
      .filter((d) => !d.liquidada && d.saldo > 0 && d.ambito === 'personal' && !(d.tipo === 'tarjeta' && d.totalero) && (d.diasPago?.length || d.diaLimitePago))
      .flatMap((d) =>
        fechasEnDias(desde, hasta, d.diasPago?.length ? d.diasPago : [d.diaLimitePago!])
          .filter((fecha) => !pagos.some((p) => p.deudaId === d.id && p.periodo === mesDe(fecha) && p.tipoLinea !== 'liquidacion' && (d.periodicidad !== 'quincenal' || p.fecha >= sumarDias(fecha, -12))))
          .slice(0, 1)
          .map((fecha) => ({ concepto: d.acreedor, monto: d.pagoMinimo, fecha, destino: 'deudas' as Pagina, mas: 0 })),
      ),
  ].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : b.monto - a.monto));
  if (!candidatos.length) return null;
  const primero = candidatos[0];
  return { ...primero, mas: candidatos.filter((c) => c.fecha === primero.fecha).length - 1 };
}

export function Tablero({ ir }: { ir: (p: Pagina) => void }) {
  const { v } = useDatos();
  const { dx, filas, saldos, libre } = useDiagnostico();
  const { plan } = usePlanSalida();
  const proximo = useProximoPago();
  const h = hoy();
  const colchones = filas.cuentas.filter((c) => c.esColchon && !c.archivada);
  const enColchon = colchones.reduce((a, c) => a + Math.max(0, saldos.get(c.id) ?? 0), 0);
  const meta = Math.round(dx.esenciales * v.colchon_minimo_meses);
  const deuda = puntosSalida(plan).map((p) => p.debes);
  const enDias = proximo ? diasEntre(h, proximo.fecha) : null;
  const cuando = enDias === null ? '' : enDias <= 0 ? 'Hoy' : enDias === 1 ? 'Mañana' : `En ${enDias} días`;
  const irA = (id: string) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLDetailsElement && !el.open) el.open = true;
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const pctColchon = meta > 0 ? Math.min(100, Math.round((enColchon / meta) * 100)) : null;
  const libreP = libre && libre.enCuentas > 0 ? Math.max(0, libre.libre / libre.enCuentas) : 0;

  return (
    <section className="tablero" aria-label="Tus números clave" data-testid="tablero">
      <button className="tb-hero" onClick={() => irA('dinero-libre')} data-testid="mos-libre">
        <span className="tb-fila">
          <span className="tb-etq">Para gastar</span>
          {libre && <span className="tb-chip">Hasta el {fechaCorta(libre.proximoCobro)}</span>}
        </span>
        <b className="tb-grande" data-testid="libre-monto">{libre ? formatoMXN(libre.libre) : '—'}</b>
        {libre && libre.vales > 0 && (
          <span className="tb-vales" data-testid="libre-vales"><ShoppingCart size={15} aria-hidden="true" />Más {formatoMXN(libre.vales)} en vales para el súper</span>
        )}
        {libre && (
          <span className="tb-barra" role="img" aria-label={`Libre: ${Math.round(libreP * 100)} % de tu dinero`}>
            <i className="si" style={{ flexGrow: Math.max(libreP, 0.001) }} />
            <i style={{ flexGrow: Math.max(1 - libreP, 0.001) }} />
          </span>
        )}
        <span className="tb-fila tb-pie">
          {libre ? (
            <>
              <span>{formatoMXN(libre.librePorDia)} al día</span>
              <span>{libre.faltante > 0 ? `Te faltan ${formatoMXN(libre.faltante)}` : libre.reserva > 0 ? 'Pagos y súper ya apartados' : 'Pagos ya apartados'}</span>
            </>
          ) : (
            <span>Agrega tus días de cobro</span>
          )}
        </span>
      </button>

      <div className="tb-grid">
        <button className="tb-tile" onClick={() => ir(proximo?.destino ?? 'deudas')} data-testid="mos-proximo">
          <span className="tb-ico"><CalendarClock size={18} aria-hidden="true" /></span>
          <span className="tb-etq">Próximo pago</span>
          <b className="tb-valor">{proximo ? formatoMXN(proximo.monto) : '—'}</b>
          <span className="tb-pie">{proximo ? <>{proximo.concepto}{proximo.mas > 0 ? ` y ${proximo.mas} más` : ''} · <b className={enDias !== null && enDias <= 2 ? 'tb-urge' : ''}>{cuando.toLowerCase()}</b></> : 'Sin pagos con fecha'}</span>
        </button>
        <button className="tb-tile" onClick={() => ir('deudas')} data-testid="mos-deuda">
          <span className="tb-ico"><CreditCard size={18} aria-hidden="true" /></span>
          <span className="tb-etq">Lo que debes</span>
          <b className="tb-valor">{formatoMXN(dx.totalDeuda)}</b>
          <Tendencia valores={deuda} etiqueta={plan.fechaLibre ? `Con tu plan llegas a cero en ${nombreMes(plan.fechaLibre)}` : 'Sin fecha para terminar'} />
          <span className="tb-pie">{plan.fechaLibre ? `Sin deudas en ${nombreMes(plan.fechaLibre)}` : dx.totalDeuda > 0 ? 'Sube tu pago extra' : '¡Sin deudas!'}</span>
        </button>
        <button className="tb-tile ancho" onClick={() => ir('deudas')} data-testid="mos-colchon">
          <span className="tb-anillo" role="img" aria-label={pctColchon !== null ? `Colchón al ${pctColchon} %` : 'Colchón'} style={{ ['--p' as string]: pctColchon ?? 0 }}>
            <span>{pctColchon !== null ? `${pctColchon}%` : <PiggyBank size={18} aria-hidden="true" />}</span>
          </span>
          <span className="tb-colchon">
            <span className="tb-etq">Tu colchón</span>
            <b className="tb-valor">{formatoMXN(enColchon)}{meta > 0 && <span className="tb-de"> de {formatoMXN(meta)}</span>}</b>
          </span>
          <ChevronRight size={20} className="tb-flecha" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
