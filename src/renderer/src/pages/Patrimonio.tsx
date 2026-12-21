// Patrimonio: lo que tienes menos lo que debes, su evolución (un punto por cada mes que guardas), intereses que pagas contra los
// que ganas y una proyección. Todo con su etiqueta: DATO, CÁLCULO o ESTIMACIÓN.
import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Landmark, Save, Scale, Sprout } from 'lucide-react';
import { formatoMXN, formatoPorcentaje } from '@shared/dinero';
import { nombreMes } from '@shared/fechas';
import { calcularPatrimonio, interesesDelMes, seriePatrimonio } from '@shared/patrimonio';
import { patrimonioQueTrabaja, proyectarPatrimonio, siguienteHito } from '@shared/inversion';
import { rendimientoInstrumento } from '@shared/portafolio';
import type { InformeMes } from '@shared/revision';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useAvisar } from '../components/Toasts';
import { useDiagnostico } from '../diagnostico/contexto';
import { Avance, Encabezado, mayuscula } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { ejeMXN, tipGrafica } from '../components/Grafica';

export function Patrimonio(_props: { ir: Ir }) {
  const { v } = useDatos();
  const avisar = useAvisar();
  const { dx, filas, saldos } = useDiagnostico();
  const inversiones = useTabla('inversiones').filas ?? [];
  const instrumentos = useTabla('instrumentos').filas ?? [];
  const cierres = useTabla('cierresMes').filas ?? [];
  const activas = inversiones.filter((i) => i.activo);
  const p = calcularPatrimonio({
    cuentas: filas.cuentas.filter((c) => !c.archivada).map((c) => ({ nombre: c.nombre, tipo: c.tipo, saldo: saldos.get(c.id) ?? 0, ambito: c.ambito })),
    inversiones: activas.map((i) => ({ nombre: i.nombre, valor: i.valorActual, clase: i.clase })),
    deudas: filas.deudas.filter((d) => !d.liquidada).map((d) => ({ acreedor: d.acreedor, saldo: d.saldo })),
  });
  const tasaDe = (instrumentoId: string | null) => {
    const i = instrumentos.find((x) => x.id === instrumentoId);
    return i ? rendimientoInstrumento(i, v).netoNominal : v.tasa_cetes_28 - v.isr_retencion_intereses;
  };
  const intereses = interesesDelMes({
    deudas: filas.deudas.filter((d) => !d.liquidada).map((d) => ({ saldo: d.saldo, tasaAnual: d.tasaAnual, cobraIva: d.cobraIva, interesesFijos: d.interesesFijos })),
    inversiones: activas.map((i) => ({ valor: i.valorActual, tasaNeta: tasaDe(i.instrumentoId) })),
    ivaIntereses: v.iva_intereses,
  });
  const serie = seriePatrimonio(
    cierres.map((c) => c.informe as unknown as InformeMes).filter((x) => x.patrimonioNeto !== null).map((x) => ({ mes: x.mes, neto: x.patrimonioNeto!, activos: x.activos ?? 0, pasivos: x.pasivos ?? 0 })),
    { mes: dx.mes, neto: p.neto, activos: p.activos, pasivos: p.pasivos },
  );
  const trabaja = patrimonioQueTrabaja(activas.map((i) => ({ saldo: i.valorActual, rendimientoNeto: tasaDe(i.instrumentoId) })), p.activos);
  const hito = siguienteHito(trabaja.invertido, [v.hito_inversion_1, v.hito_inversion_2, v.hito_inversion_3]);
  const aporte = dx.etapa.etapa === 4 ? Math.max(0, dx.superavit) : 0;
  const tasaMedia = trabaja.invertido > 0 ? trabaja.rendimientoAnual / trabaja.invertido : v.tasa_cetes_28 - v.isr_retencion_intereses;
  const proy = useMemo(() => proyectarPatrimonio({ inicial: Math.max(0, p.neto), aportacion: aporte, frecuencia: 'mensual', tasaAnual: tasaMedia, inflacion: v.inflacion_anual, meses: 120 }), [p.neto, aporte, tasaMedia, v.inflacion_anual]);
  const Tip = tipGrafica([{ clave: 'neto', nombre: 'Patrimonio neto', color: 'var(--series-1)' }], (l) => mayuscula(nombreMes(String(l))));
  const maxInt = Math.max(intereses.pagados, intereses.ganados, 1);

  const guardado = cierres.find((c) => c.id === dx.mes);
  // Guarda (o actualiza) el punto de este mes; conserva lo que ya tuviera ese registro.
  const guardarMes = async () => {
    try {
      const previo = (guardado?.informe ?? {}) as Record<string, unknown>;
      await api.guardar('cierresMes', { id: dx.mes, informe: { ...previo, mes: dx.mes, patrimonioNeto: p.neto, activos: p.activos, pasivos: p.pasivos } });
      avisar('ok', `Guardaste tu patrimonio de ${nombreMes(dx.mes)}.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <div className="page">
      <Encabezado icono={Landmark} grupo="Tu camino" titulo="Patrimonio" sub="Lo que tienes menos lo que debes. La meta: que suba cada mes y que cada vez más trabaje para ti." />
      <section className="result-hero">
        <span className="micro">Tu patrimonio neto hoy</span>
        <div className="big display" data-testid="patrimonio-neto">{formatoMXN(p.neto)}</div>
        <div className="stats">
          <div className="stat"><div className="label">Tienes</div><div className="value">{formatoMXN(p.activos)}</div><div className="foot">{formatoMXN(p.liquidez)} en cuentas · {formatoMXN(p.invertido + p.retiro)} invertido</div></div>
          <div className="stat"><div className="label">Debes</div><div className="value">{formatoMXN(p.pasivos)}</div></div>
          <div className="stat"><div className="label">Trabajando para ti</div><div className="value">{p.proporcionInvertida !== null ? formatoPorcentaje(p.proporcionInvertida) : '—'}</div><div className="foot">{formatoMXN(trabaja.rendimientoMensual)} al mes de rendimiento estimado</div></div>
        </div>
        <div style={{ marginTop: 12 }}><Etiqueta tipo="CALCULO" formula="Patrimonio neto = cuentas (sin tarjetas de crédito) + inversiones + retiro − deudas." supuestos={['Saldos de tus cuentas con los movimientos registrados.', 'Valor de tus inversiones según la última actualización que capturaste.']} /></div>
      </section>

      <section className="card" aria-labelledby="t-evol">
        <div className="card-head"><div><h2 id="t-evol">Cómo ha cambiado</h2><p className="desc">Guarda tu patrimonio una vez al mes y aquí verás si sube.</p></div><button className="btn sm" onClick={guardarMes} data-testid="guardar-mes"><Save size={15} aria-hidden="true" />{guardado ? 'Actualizar este mes' : 'Guardar este mes'}</button></div>
        {serie.length < 2 ? (
          <p className="muted">Aún no hay suficientes meses guardados para ver la evolución.</p>
        ) : (
          <div className="chart" role="img" aria-label={`Patrimonio neto por mes, de ${formatoMXN(serie[0].neto)} en ${nombreMes(serie[0].mes)} a ${formatoMXN(serie.at(-1)!.neto)} en ${nombreMes(serie.at(-1)!.mes)}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={serie} margin={{ top: 14, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="mes" tickFormatter={(m: string) => mayuscula(nombreMes(m)).slice(0, 3)} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} />
                <YAxis tickFormatter={ejeMXN} tick={{ fill: 'var(--ink-3)', fontSize: 12 }} stroke="var(--line-2)" tickLine={false} axisLine={false} width={60} />
                <Tooltip content={<Tip />} cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1, strokeDasharray: '4 4' }} />
                <Line type="linear" dataKey="neto" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="grid2">
        <section className="card" aria-labelledby="t-int">
          <div className="card-head"><div className="card-title"><span className="icon-badge"><Scale size={18} aria-hidden="true" /></span><div><h2 id="t-int">Intereses de un mes</h2><p className="desc">Con tus saldos y tasas de hoy.</p></div></div><Etiqueta tipo="ESTIMACION" formula="Pagados: saldo × tasa mensual (× 1.16 si cobra IVA). Ganados: valor × rendimiento neto mensual." /></div>
          <div className="stack" style={{ gap: 12 }} data-testid="intereses">
            <div><div className="row" style={{ justifyContent: 'space-between' }}><span className="small">Pagas en intereses</span><b className="num">{formatoMXN(intereses.pagados)}</b></div><Avance valor={intereses.pagados / maxInt} estado="crit" etiqueta={`Pagas ${formatoMXN(intereses.pagados)}`} /></div>
            <div><div className="row" style={{ justifyContent: 'space-between' }}><span className="small">Ganas en rendimientos</span><b className="num">{formatoMXN(intereses.ganados)}</b></div><Avance valor={intereses.ganados / maxInt} estado="ok" etiqueta={`Ganas ${formatoMXN(intereses.ganados)}`} /></div>
            <p className="small muted">{intereses.pagados > intereses.ganados ? `Hoy pagas ${formatoMXN(intereses.pagados - intereses.ganados)} más de lo que ganas cada mes. Cada deuda que liquidas voltea esta balanza.` : 'Tus rendimientos ya superan lo que pagas de intereses. ¡Así se construye patrimonio!'}</p>
          </div>
        </section>
        <section className="card" aria-labelledby="t-hito">
          <div className="card-head"><div className="card-title"><span className="icon-badge ok"><Sprout size={18} aria-hidden="true" /></span><div><h2 id="t-hito">Dinero que trabaja para ti</h2><p className="desc desc-dato">{formatoMXN(trabaja.invertido)} invertidos.</p></div></div></div>
          {hito ? (
            <>
              <p className="small" style={{ marginBottom: 8 }}>Siguiente hito: <b>{formatoMXN(hito.hito)}</b> (te faltan {formatoMXN(hito.falta)}).</p>
              <Avance valor={hito.avance} estado="ok" etiqueta={`Avance al hito: ${Math.round(hito.avance * 100)} %`} />
            </>
          ) : <p className="small">Pasaste todos tus hitos. Edítalos en Parámetros para ponerte uno nuevo.</p>}
          <p className="small muted" style={{ marginTop: 10 }}>Rinde cerca de {formatoMXN(trabaja.rendimientoAnual)} al año ({formatoMXN(trabaja.rendimientoMensual)} al mes).</p>
        </section>
      </div>

      <section className="card" aria-labelledby="t-proy">
        <div className="card-head"><div><h2 id="t-proy">Si sigues así</h2><p className="desc desc-dato">{aporte > 0 ? `Aportando ${formatoMXN(aporte)} al mes` : 'Sin aportaciones nuevas (empiezan en la etapa 4)'} con {formatoPorcentaje(tasaMedia)} de rendimiento neto.</p></div><Etiqueta tipo="ESTIMACION" formula="Interés compuesto mensual; en pesos de hoy se descuenta la inflación de tus parámetros." supuestos={['Rendimiento constante: la realidad sube y baja (usa el simulador de inversión para ver escenarios).']} /></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Plazo</th><th className="r">Patrimonio estimado</th><th className="r">En pesos de hoy</th></tr></thead>
            <tbody>
              {[12, 36, 60, 120].map((m) => {
                const x = proy[m - 1];
                return <tr key={m}><td>{m / 12} {m === 12 ? 'año' : 'años'}</td><td className="r num">{formatoMXN(x.total)}</td><td className="r num">{formatoMXN(x.real)}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
