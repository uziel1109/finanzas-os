import { forwardRef, useImperativeHandle, useState } from 'react';
import { CircleCheck, CreditCard, OctagonAlert, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { clasificarCosto, costoRealAnual, NOMBRE_CLASE, type ClaseDeuda, type TipoDeuda } from '@shared/deudas';
import { hoy, mesDe, mesesEntre } from '@shared/fechas';
import type { NuevaFila } from '@shared/db/esquema';
import type { PasoRef } from '../Asistente';
import { useDiagnostico } from '../contexto';
import { useDatos } from '../../datos';
import { CampoAdornado, Interruptor } from '../../components/Campos';
import { SinDeudas } from '../../components/Ilustraciones';
import { aTextoMonto, aTextoPorcentaje, leerDias, leerPorcentaje, sincronizar } from '../../lib/formularios';
import { api } from '../../api';

type Periodicidad = 'semanal' | 'quincenal' | 'mensual';

interface MsiBorrador {
  id?: string;
  clave: string;
  descripcion: string;
  mensualidad: string;
  restantes: string;
  /** Valores guardados, para no moverlos si no cambian. */
  original?: { primerMes: string; totalMensualidades: number; restantes: number };
}

interface Borrador {
  id?: string;
  clave: string;
  acreedor: string;
  tipo: TipoDeuda;
  saldo: string;
  tasa: string;
  cobraIva: boolean;
  pagoMinimo: string;
  periodicidad: Periodicidad;
  dias: string;
  limite: string;
  pagoNoIntereses: string;
  diaCorte: string;
  totalero: boolean;
  interesesFijos: boolean;
  atraso: boolean;
  creciente: boolean;
  soloMinimo: boolean;
  conCredito: boolean;
  msi: MsiBorrador[];
}

const TIPOS: { id: TipoDeuda; nombre: string }[] = [
  { id: 'tarjeta', nombre: 'Tarjeta de crédito' },
  { id: 'prestamoPersonal', nombre: 'Préstamo personal' },
  { id: 'appPrestamos', nombre: 'App de préstamos' },
  { id: 'nomina', nombre: 'Crédito de nómina' },
  { id: 'automotriz', nombre: 'Crédito automotriz' },
  { id: 'hipotecario', nombre: 'Hipoteca o Infonavit' },
  { id: 'familiar', nombre: 'Familiar o amigo' },
  { id: 'empeno', nombre: 'Empeño' },
  { id: 'otro', nombre: 'Otra' },
];
const PRESTAMO: TipoDeuda[] = ['prestamoPersonal', 'appPrestamos', 'nomina', 'automotriz', 'empeno', 'otro'];
const ICONO = { toxica: OctagonAlert, cara: TriangleAlert, manejable: CircleCheck };
const CHIP: Record<ClaseDeuda, string> = { toxica: 'crit', cara: 'serious', manejable: 'ok' };

let n = 0;
const nueva = (tipo: TipoDeuda): Borrador => ({
  clave: `n${n++}`,
  acreedor: TIPOS.find((t) => t.id === tipo)!.nombre,
  tipo,
  saldo: '',
  tasa: tipo === 'familiar' ? '0' : '',
  cobraIva: tipo !== 'familiar' && tipo !== 'hipotecario',
  pagoMinimo: '',
  periodicidad: 'mensual',
  dias: '',
  limite: '',
  pagoNoIntereses: '',
  diaCorte: '',
  totalero: false,
  interesesFijos: false,
  atraso: false,
  creciente: false,
  soloMinimo: false,
  conCredito: false,
  msi: [],
});

export const PasoDeudas = forwardRef<PasoRef>(function PasoDeudas(_p, ref) {
  const { filas } = useDiagnostico();
  const { v } = useDatos();
  const mes = mesDe(hoy());
  const [items, setItems] = useState<Borrador[]>(() =>
    filas.deudas
      .filter((d) => !d.liquidada)
      .map((d) => ({
        id: d.id,
        clave: d.id,
        acreedor: d.acreedor,
        tipo: d.tipo,
        saldo: aTextoMonto(d.saldo),
        tasa: aTextoPorcentaje(d.tasaAnual),
        cobraIva: d.cobraIva,
        pagoMinimo: aTextoMonto(d.pagoMinimo),
        periodicidad: d.periodicidad,
        dias: (d.diasPago ?? (d.diaLimitePago ? [d.diaLimitePago] : [])).join(', '),
        limite: aTextoMonto(d.limiteCredito),
        pagoNoIntereses: aTextoMonto(d.pagoNoIntereses),
        diaCorte: d.diaCorte ? String(d.diaCorte) : '',
        totalero: d.totalero,
        interesesFijos: d.interesesFijos,
        atraso: d.atrasosRecientes > 0,
        creciente: d.saldoCreciente,
        soloMinimo: d.soloMinimo,
        conCredito: d.pagadaConCredito,
        msi: filas.msi
          .filter((m) => m.deudaId === d.id)
          .map((m) => {
            const restantes = m.totalMensualidades - mesesEntre(m.primerMes, mes);
            return { id: m.id, clave: m.id, descripcion: m.descripcion, mensualidad: aTextoMonto(m.mensualidad), restantes: String(Math.max(0, restantes)), original: { primerMes: m.primerMes, totalMensualidades: m.totalMensualidades, restantes } };
          }),
      })),
  );
  const cambiar = (clave: string, c: Partial<Borrador>) => setItems((xs) => xs.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  const total = items.reduce((a, x) => a + (leerMonto(x.saldo) ?? 0), 0);

  useImperativeHandle(ref, () => ({
    async guardar() {
      const deudas: NuevaFila<'deudas'>[] = [];
      const msiPorDeuda: { indice: number; msi: NuevaFila<'msi'> }[] = [];
      for (const [i, x] of items.entries()) {
        const nombre = x.acreedor.trim() || TIPOS.find((t) => t.id === x.tipo)!.nombre;
        const saldo = leerMonto(x.saldo);
        if (saldo === null || saldo < 0) return `Escribe cuánto debes en "${nombre}".`;
        const tasa = leerPorcentaje(x.tasa, { permitirCero: true });
        if (tasa === null) return `Escribe la tasa anual de "${nombre}" (o el CAT). Si es un préstamo familiar sin intereses, pon 0.`;
        const minimo = leerMonto(x.pagoMinimo || '0');
        if (minimo === null || minimo < 0) return `El pago de "${nombre}" no es válido.`;
        const dias = leerDias(x.dias);
        if (dias === null) return `Los días de pago de "${nombre}" deben ser del 1 al 31.`;
        const limite = x.limite.trim() ? leerMonto(x.limite) : null;
        const pni = x.pagoNoIntereses.trim() ? leerMonto(x.pagoNoIntereses) : null;
        const corte = x.diaCorte.trim() ? Number(x.diaCorte) : null;
        if (corte !== null && (!Number.isInteger(corte) || corte < 1 || corte > 31)) return `El día de corte de "${nombre}" debe ser del 1 al 31.`;
        const tarjeta = x.tipo === 'tarjeta';
        deudas.push({
          id: x.id,
          acreedor: nombre,
          tipo: x.tipo,
          saldo,
          fechaSaldo: hoy(),
          tasaAnual: tasa,
          cobraIva: x.cobraIva,
          pagoMinimo: minimo,
          periodicidad: x.periodicidad,
          diasPago: dias.length ? dias : null,
          diaLimitePago: dias.length === 1 ? dias[0] : null,
          limiteCredito: tarjeta ? limite : null,
          pagoNoIntereses: tarjeta ? pni : null,
          diaCorte: tarjeta ? corte : null,
          totalero: tarjeta && x.totalero,
          interesesFijos: PRESTAMO.includes(x.tipo) && x.interesesFijos,
          atrasosRecientes: x.atraso ? 1 : 0,
          saldoCreciente: tarjeta && x.creciente,
          soloMinimo: tarjeta && !x.totalero && x.soloMinimo,
          pagadaConCredito: x.conCredito,
          ambito: 'personal',
        });
        for (const m of tarjeta ? x.msi : []) {
          const mensualidad = leerMonto(m.mensualidad);
          const restantes = Number(m.restantes);
          if (!m.descripcion.trim()) return `Ponle nombre a la compra a meses de "${nombre}".`;
          if (mensualidad === null || mensualidad <= 0) return `Escribe la mensualidad de "${m.descripcion}".`;
          if (!Number.isInteger(restantes) || restantes < 1 || restantes > 60) return `Escribe cuántas mensualidades faltan de "${m.descripcion}" (1 a 60).`;
          const igual = m.original && m.original.restantes === restantes;
          msiPorDeuda.push({ indice: i, msi: { id: m.id, descripcion: m.descripcion.trim(), mensualidad, primerMes: igual ? m.original!.primerMes : mes, totalMensualidades: igual ? m.original!.totalMensualidades : restantes } });
        }
      }
      // Orden seguro: primero los MSI que se quitan (apuntan a deudas), luego las deudas, luego los MSI.
      const msiQuedan = new Set(msiPorDeuda.map((m) => m.msi.id).filter(Boolean));
      for (const m of filas.msi) if (!msiQuedan.has(m.id)) await api.borrar('msi', m.id);
      const guardadas = await sincronizar('deudas', filas.deudas.filter((d) => !d.liquidada), deudas);
      if (msiPorDeuda.length) await api.guardarVarios('msi', msiPorDeuda.map((m) => ({ ...m.msi, deudaId: guardadas[m.indice].id })));
      return null;
    },
  }));

  return (
    <section className="card wizard-card" aria-labelledby="t-deudas">
      <div className="card-head">
        <div>
          <h2 id="t-deudas">¿Qué debes?</h2>
          <p className="desc">Una por una. Los datos vienen en tu estado de cuenta: la tasa aparece como "tasa de interés ordinaria anual"; si no la encuentras, usa el CAT.</p>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        {TIPOS.slice(0, 7).map((t) => (
          <button key={t.id} className="btn sm" onClick={() => setItems((xs) => [...xs, nueva(t.id)])} data-testid={`agregar-deuda-${t.id}`}>
            <Plus size={14} aria-hidden="true" />
            {t.nombre}
          </button>
        ))}
      </div>
      {items.length === 0 && (
        <div style={{ display: 'grid', placeItems: 'center', gap: 8, padding: '12px 0', textAlign: 'center' }}>
          <SinDeudas />
          <p className="muted">¿Sin deudas? Excelente: sigue al siguiente paso.</p>
        </div>
      )}
      <div className="debts">
        {items.map((x, i) => {
          const saldo = leerMonto(x.saldo);
          const tasa = leerPorcentaje(x.tasa, { permitirCero: true });
          const costo = saldo !== null && saldo > 0 && tasa !== null ? (x.totalero && x.tipo === 'tarjeta' ? 0 : costoRealAnual({ tasaAnual: tasa, cobraIva: x.cobraIva, saldo }, v.iva_intereses)) : null;
          const clase = costo !== null ? clasificarCosto(costo, v) : null;
          const I = clase ? ICONO[clase] : null;
          const tarjeta = x.tipo === 'tarjeta';
          return (
            <article key={x.clave} className={`debt ${clase ?? ''}`} data-testid={`deuda-dx-${i}`}>
              <div className="debt-head">
                <input type="text" className="debt-name" aria-label="Nombre de la deuda" value={x.acreedor} onChange={(e) => cambiar(x.clave, { acreedor: e.target.value })} />
                {clase && I && <span className={`chip ${CHIP[clase]}`}><I aria-hidden="true" />{NOMBRE_CLASE[clase]}{costo !== null && ` · ${(costo * 100).toLocaleString('es-MX', { maximumFractionDigits: 1 })} %`}</span>}
                <button className="btn ghost sm icon" aria-label={`Quitar ${x.acreedor}`} onClick={() => setItems((xs) => xs.filter((y) => y.clave !== x.clave))}><Trash2 size={16} /></button>
              </div>
              <div className="form-grid">
                <label className="field">
                  <span className="label">Tipo</span>
                  <select value={x.tipo} onChange={(e) => cambiar(x.clave, { tipo: e.target.value as TipoDeuda })}>
                    {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="label">{x.interesesFijos ? 'Lo que te falta pagar (con intereses)' : 'Lo que debes hoy'}</span>
                  <CampoAdornado pre="$" value={x.saldo} onChange={(e) => cambiar(x.clave, { saldo: e.target.value })} placeholder="0" data-testid={`deuda-saldo-${i}`} />
                </label>
                <label className="field">
                  <span className="label">Tasa anual o CAT</span>
                  <CampoAdornado suf="%" value={x.tasa} onChange={(e) => cambiar(x.clave, { tasa: e.target.value })} placeholder="0" data-testid={`deuda-tasa-${i}`} />
                </label>
                <label className="field">
                  <span className="label">{tarjeta ? 'Pago mínimo' : 'Pago'}</span>
                  <CampoAdornado pre="$" value={x.pagoMinimo} onChange={(e) => cambiar(x.clave, { pagoMinimo: e.target.value })} placeholder="0" data-testid={`deuda-pago-${i}`} />
                </label>
                <label className="field">
                  <span className="label">Cada cuándo pagas</span>
                  <select value={x.periodicidad} onChange={(e) => cambiar(x.clave, { periodicidad: e.target.value as Periodicidad, dias: e.target.value === 'quincenal' && !x.dias ? '15, 30' : x.dias })}>
                    <option value="mensual">Cada mes</option>
                    <option value="quincenal">Cada quincena</option>
                    <option value="semanal">Cada semana</option>
                  </select>
                </label>
                <label className="field">
                  <span className="label">{x.periodicidad === 'quincenal' ? 'Días de pago' : 'Día límite de pago'}</span>
                  <input type="text" inputMode="numeric" value={x.dias} onChange={(e) => cambiar(x.clave, { dias: e.target.value })} placeholder={x.periodicidad === 'quincenal' ? '15, 30' : 'Ej. 20'} aria-invalid={leerDias(x.dias) === null} data-testid={`deuda-dias-${i}`} />
                </label>
                {tarjeta && (
                  <>
                    <label className="field">
                      <span className="label">Límite de crédito</span>
                      <CampoAdornado pre="$" value={x.limite} onChange={(e) => cambiar(x.clave, { limite: e.target.value })} placeholder="0" data-testid={`deuda-limite-${i}`} />
                    </label>
                    <label className="field">
                      <span className="label">Pago para no generar intereses</span>
                      <CampoAdornado pre="$" value={x.pagoNoIntereses} onChange={(e) => cambiar(x.clave, { pagoNoIntereses: e.target.value })} placeholder="0" />
                    </label>
                    <label className="field">
                      <span className="label">Día de corte</span>
                      <input type="text" inputMode="numeric" value={x.diaCorte} onChange={(e) => cambiar(x.clave, { diaCorte: e.target.value })} placeholder="Ej. 5" data-testid={`deuda-corte-${i}`} />
                    </label>
                  </>
                )}
              </div>
              <div className="row" style={{ marginTop: 6 }}>
                {x.tipo !== 'familiar' && <Interruptor activo={x.cobraIva} cambiar={(b) => cambiar(x.clave, { cobraIva: b })} texto="Cobra IVA sobre intereses" />}
                {tarjeta && <Interruptor activo={x.totalero} cambiar={(b) => cambiar(x.clave, { totalero: b })} texto="La pago completa cada mes" />}
                {tarjeta && <Interruptor activo={x.creciente} cambiar={(b) => cambiar(x.clave, { creciente: b })} texto="El saldo ha subido en los últimos meses" />}
                {tarjeta && !x.totalero && <Interruptor activo={x.soloMinimo} cambiar={(b) => cambiar(x.clave, { soloMinimo: b })} texto="Normalmente pago solo el mínimo" />}
                <Interruptor activo={x.conCredito} cambiar={(b) => cambiar(x.clave, { conCredito: b })} texto="La pago con otra tarjeta o préstamo" />
                {PRESTAMO.includes(x.tipo) && <Interruptor activo={x.interesesFijos} cambiar={(b) => cambiar(x.clave, { interesesFijos: b })} texto="Los intereses ya vienen sumados en lo que debo" />}
                <Interruptor activo={x.atraso} cambiar={(b) => cambiar(x.clave, { atraso: b })} texto="Me atrasé en algún pago (últimos 3 meses)" />
              </div>
              {tarjeta && (
                <div className="msi-box">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="label small" style={{ fontWeight: 650 }}><CreditCard size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Compras a meses sin intereses en esta tarjeta</span>
                    <button className="btn ghost sm" onClick={() => cambiar(x.clave, { msi: [...x.msi, { clave: `m${n++}`, descripcion: '', mensualidad: '', restantes: '' }] })}>
                      <Plus size={14} aria-hidden="true" />
                      Agregar
                    </button>
                  </div>
                  {x.msi.map((m) => (
                    <div key={m.clave} className="msi-row">
                      <input type="text" value={m.descripcion} placeholder="¿Qué compraste?" aria-label="Compra a meses" onChange={(e) => cambiar(x.clave, { msi: x.msi.map((y) => (y.clave === m.clave ? { ...y, descripcion: e.target.value } : y)) })} />
                      <CampoAdornado pre="$" suf="/mes" value={m.mensualidad} placeholder="0" aria-label="Mensualidad" onChange={(e) => cambiar(x.clave, { msi: x.msi.map((y) => (y.clave === m.clave ? { ...y, mensualidad: e.target.value } : y)) })} />
                      <CampoAdornado suf="meses" value={m.restantes} placeholder="Faltan" aria-label="Mensualidades que faltan" onChange={(e) => cambiar(x.clave, { msi: x.msi.map((y) => (y.clave === m.clave ? { ...y, restantes: e.target.value } : y)) })} />
                      <button className="btn ghost sm icon" aria-label="Quitar compra a meses" onClick={() => cambiar(x.clave, { msi: x.msi.filter((y) => y.clave !== m.clave) })}><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <div className="wizard-total">
        <span>Debes en total</span>
        <b className="display" data-testid="total-deudas">{formatoMXN(total)}</b>
      </div>
    </section>
  );
});
