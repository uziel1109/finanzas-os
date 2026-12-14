// Plan de cada día de pago: a dónde va cada peso, en orden, y cuánto te queda para gastar hasta el siguiente cobro.
// Las casillas se guardan para que sepas qué ya hiciste.
import { useState } from 'react';
import { CalendarCheck, CalendarClock, CircleCheck, Repeat, Star, Wallet } from 'lucide-react';
import { formatoMXN, sumar } from '@shared/dinero';
import { cobrosDesde, fechasEnDias, formatoFecha, hoy, proximoCobro, sumarDias, ultimoDia } from '@shared/fechas';
import { planQuincena } from '@shared/quincena';
import type { PartidaQuincena } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { cargosProgramados, useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { Encabezado, PideDiagnostico, Vacio } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { useInstrucciones } from '../deudas/QueHacer';
import { YaMePagaron } from '../components/YaMePagaron';
import { BarraPartes } from '../components/Visual';

export function Quincena({ ir }: { ir: Ir }) {
  const { perfil } = useDatos();
  const { dx, filas } = useDiagnostico();
  const avisar = useAvisar();
  const guardados = useTabla('planQuincena').filas ?? [];
  const [siguiente, setSiguiente] = useState(false);
  // La misma instrucción que el plan de salida: a qué deuda va el pago extra (o si primero va al colchón).
  const { q, esperar } = useInstrucciones();
  const cab = <Encabezado icono={CalendarCheck} grupo="Día a día" titulo="Plan de la quincena" sub="El día que cobras, primero lo obligatorio y tu prioridad; lo que queda es tuyo para gastar sin culpa." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="El plan se arma con tus ingresos, fechas de pago y deudas." /></div>;

  const cobros = filas.ingresos.filter((i) => i.activo && !i.restringido && i.ambito === 'personal' && i.diasPago?.length);
  const dias = [...new Set(cobros.flatMap((i) => i.diasPago ?? []))];
  if (!dias.length) {
    return (
      <div className="page">
        {cab}
        <Vacio icono={CalendarClock} titulo="¿Qué días cobras?" texto="Captura los días de pago de tu ingreso (p. ej. 15 y 30) para armar el plan de cada quincena.">
          <button className="btn primary" onClick={() => ir('diagnostico', 1)}>Agregar días de pago</button>
        </Vacio>
      </div>
    );
  }

  const h = hoy();
  // Si ya te depositaron la siguiente quincena (antes de tiempo), esa es la quincena en curso.
  const tocan = cobrosDesde(h, dias, perfil.cobroAdelantado);
  const ultimo = tocan.yaPagado ? tocan.calendario : (fechasEnDias(sumarDias(h, -45), h, dias).at(-1) ?? h);
  const fechaPago = siguiente ? proximoCobro(ultimo, dias) : ultimo;
  const sigCobro = proximoCobro(fechaPago, dias);
  const dia = Number(fechaPago.slice(8));
  const finDeMes = ultimoDia(fechaPago.slice(0, 7));
  const cobraEseDia = (d: number[]) => d.some((x) => x === dia || (x > finDeMes && dia === finDeMes));
  const ingreso = sumar(cobros.filter((i) => cobraEseDia(i.diasPago ?? [])).map((i) => i.monto));
  const etapa = dx.etapa.etapa;
  const pagaDeuda = !!q.foco && (etapa === 2 || (etapa <= 1 && !esperar));
  const prioridadMensual = pagaDeuda ? q.extra : Math.max(0, dx.superavit);
  const plan = planQuincena({ fechaPago, siguienteCobro: sigCobro, ingreso, ingresoMensual: dx.ingresoNeto, cargos: cargosProgramados(filas, fechaPago), etapa: pagaDeuda ? 2 : etapa, prioridadMensual, deudaPrioritaria: q.foco?.nombre ?? null });
  const fila = guardados.find((g) => g.fechaPago === fechaPago);
  const hecho = (destino: string) => !!fila?.partidas.find((p) => p.destino === destino)?.hecho;
  const hechas = plan.partidas.filter((p) => p.tipo !== 'gasto' && hecho(p.destino)).length;
  const porHacer = plan.partidas.filter((p) => p.tipo !== 'gasto').length;

  const marcar = async (destino: string, valor: boolean) => {
    try {
      const partidas: PartidaQuincena[] = plan.partidas.map((p) => ({ destino: p.destino, monto: p.monto, hecho: p.destino === destino ? valor : hecho(p.destino) }));
      await api.guardar('planQuincena', { id: fila?.id, fechaPago, partidas });
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <div className="page">
      {cab}
      <div className="seg tabs" role="group" aria-label="Quincena">
        <button aria-pressed={!siguiente} onClick={() => setSiguiente(false)}>Cobro del {formatoFecha(ultimo)}</button>
        <button aria-pressed={siguiente} onClick={() => setSiguiente(true)}>Siguiente cobro</button>
      </div>
      <YaMePagaron cobros={tocan} />
      <section className="result-hero" aria-live="polite">
        <span className="micro">Para gastar hasta el {formatoFecha(plan.hasta)}</span>
        <div className="big display" data-testid="para-gastar">{formatoMXN(plan.paraGastar)}</div>
        <p className="lead">
          {plan.faltante > 0 ? `No alcanza: faltan ${formatoMXN(plan.faltante)} para cubrir los pagos de esta quincena. Revisa tu presupuesto o usa tu colchón solo si es indispensable.` : `Cobras ${formatoMXN(ingreso)} el ${formatoFecha(fechaPago)}. Son unos ${formatoMXN(Math.floor(plan.paraGastar / Math.max(1, Math.round((Date.parse(sigCobro) - Date.parse(fechaPago)) / 86_400_000))))} al día para súper, transporte y gustos.`}
        </p>
        <div className="stats">
          <div className="stat"><div className="label">Pagos de la quincena</div><div className="value">{formatoMXN(sumar(plan.partidas.filter((p) => p.tipo === 'obligacion').map((p) => p.monto)))}</div></div>
          <div className="stat"><div className="label">Tu prioridad</div><div className="value">{formatoMXN(plan.partidas.find((p) => p.tipo === 'prioridad')?.monto ?? 0)}</div></div>
          <div className="stat"><div className="label">Hecho</div><div className="value" data-testid="avance-quincena">{hechas} de {porHacer}</div></div>
        </div>
      </section>
      {ingreso > 0 && (
        <section className="card">
          <BarraPartes
            titulo={`Así se reparten tus ${formatoMXN(ingreso)} del ${formatoFecha(fechaPago)}`}
            testid="quincena-barra"
            partes={[
              { clave: 'pagos', nombre: 'Pagos de la quincena', monto: sumar(plan.partidas.filter((p) => p.tipo === 'obligacion').map((p) => p.monto)), color: 0 },
              { clave: 'prioridad', nombre: 'Tu prioridad', monto: plan.partidas.find((p) => p.tipo === 'prioridad')?.monto ?? 0, color: 2 },
              { clave: 'gastar', nombre: 'Para gastar', monto: plan.paraGastar, color: 3 },
            ]}
          />
          {plan.faltante > 0 && <p className="small" style={{ marginTop: 8, color: 'var(--crit-ink)' }}>Faltan {formatoMXN(plan.faltante)} para cubrir los pagos.</p>}
        </section>
      )}
      <section className="card" aria-labelledby="t-pasos">
        <div className="card-head">
          <div><h2 id="t-pasos">En este orden</h2><p className="desc">Marca cada paso cuando lo hagas. Si un pago no tiene día, agrégalo en el diagnóstico para que aparezca aquí.</p></div>
          <Etiqueta tipo="CALCULO" formula="Para gastar = lo que cobras − pagos con fecha antes del siguiente cobro − tu prioridad (parte proporcional del mes)." supuestos={['Los pagos sin día capturado no aparecen.', 'La prioridad depende de tu etapa.']} />
        </div>
        <ul className="checklist" data-testid="partidas-quincena">
          {plan.partidas.map((p) => (
            <li key={p.clave} className={p.tipo === 'gasto' ? 'gasto' : hecho(p.destino) ? 'ok' : ''}>
              {p.tipo === 'gasto' ? (
                <span className="icon-badge ok" style={{ width: 28, height: 28 }}><Wallet size={15} aria-hidden="true" /></span>
              ) : (
                <button className="check-ico boton" role="checkbox" aria-checked={hecho(p.destino)} aria-label={`Hecho: ${p.destino}`} onClick={() => marcar(p.destino, !hecho(p.destino))} data-testid="partida-check">
                  <CircleCheck size={13} strokeWidth={3} />
                </button>
              )}
              <span style={{ flex: 1 }}>
                <b>{p.tipo === 'prioridad' && <Star size={14} aria-hidden="true" style={{ marginRight: 4, verticalAlign: -2 }} />}{p.destino}</b>
                <span className="small muted" style={{ display: 'block' }}>{p.fecha ? (p.tipo === 'gasto' ? `Hasta el ${formatoFecha(p.fecha)}` : `Antes del ${formatoFecha(p.fecha)}`) : ''}{p.detalle ? ` ${p.detalle}` : ''}</span>
              </span>
              <span className="display num" style={{ fontSize: 17 }}>{formatoMXN(p.monto)}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="notice brand">
        <Repeat size={18} aria-hidden="true" />
        <p className="small"><b>Automatízalo:</b> programa en tu banca una transferencia el día de pago a tu cuenta de ahorro (o el pago extra a tu deuda). Lo que se aparta solo, no se gasta. La app nunca mueve tu dinero: tú decides.</p>
      </div>
    </div>
  );
}
