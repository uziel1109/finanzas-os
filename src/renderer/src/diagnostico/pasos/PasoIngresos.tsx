import { forwardRef, useImperativeHandle, useState } from 'react';
import { Briefcase, Gift, Plus, Trash2, Wallet } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { FRECUENCIAS, mensualizar, NOMBRE_FRECUENCIA, type Frecuencia } from '@shared/frecuencias';
import { CATEGORIAS_INGRESO, type NuevaFila } from '@shared/db/esquema';
import type { PasoRef } from '../Asistente';
import { useDiagnostico } from '../contexto';
import { CampoAdornado, Interruptor } from '../../components/Campos';
import { aTextoMonto, leerDias, sincronizar } from '../../lib/formularios';

type Categoria = (typeof CATEGORIAS_INGRESO)[number];
const NOMBRE_CAT: Record<Categoria, string> = { sueldo: 'Sueldo', negocio: 'Negocio (lo que te llevas)', ventas: 'Ventas', comisiones: 'Comisiones', rendimientos: 'Rendimientos', extraordinario: 'Extraordinario', prestacion: 'Prestación (vales, monedero)', otro: 'Otro' };

interface Borrador {
  id?: string;
  clave: string;
  nombre: string;
  categoria: Categoria;
  monto: string;
  frecuencia: Frecuencia;
  dias: string;
  variable: boolean;
  restringido: boolean;
  uso: 'esenciales' | 'otro';
}

let n = 0;
const nuevo = (b: Partial<Borrador>): Borrador => ({ clave: `n${n++}`, nombre: 'Sueldo', categoria: 'sueldo', monto: '', frecuencia: 'quincenal', dias: '15, 30', variable: false, restringido: false, uso: 'esenciales', ...b });

const PLANTILLAS: { texto: string; icono: typeof Wallet; b: Partial<Borrador> }[] = [
  { texto: 'Sueldo', icono: Wallet, b: { nombre: 'Sueldo', categoria: 'sueldo', frecuencia: 'quincenal', dias: '15, 30' } },
  { texto: 'Negocio o ventas', icono: Briefcase, b: { nombre: 'Negocio', categoria: 'negocio', frecuencia: 'mensual', dias: '', variable: true } },
  { texto: 'Vales o monedero', icono: Gift, b: { nombre: 'Vales de despensa', categoria: 'prestacion', frecuencia: 'mensual', dias: '', restringido: true, uso: 'esenciales' } },
  { texto: 'Otro ingreso', icono: Plus, b: { nombre: 'Otro ingreso', categoria: 'otro', frecuencia: 'mensual', dias: '' } },
];

export const PasoIngresos = forwardRef<PasoRef>(function PasoIngresos(_p, ref) {
  const { filas } = useDiagnostico();
  const [items, setItems] = useState<Borrador[]>(() =>
    filas.ingresos.length
      ? filas.ingresos.map((i) => ({ id: i.id, clave: i.id, nombre: i.nombre, categoria: i.categoria, monto: aTextoMonto(i.monto), frecuencia: i.frecuencia, dias: (i.diasPago ?? []).join(', '), variable: i.tipo === 'variable', restringido: i.restringido, uso: i.usoPermitido ?? 'esenciales' }))
      : [nuevo({})],
  );
  const cambiar = (clave: string, c: Partial<Borrador>) => setItems((xs) => xs.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  const efectivo = items.filter((x) => !x.restringido).reduce((a, x) => a + mensualizar(leerMonto(x.monto) ?? 0, x.frecuencia), 0);
  const prestaciones = items.filter((x) => x.restringido).reduce((a, x) => a + mensualizar(leerMonto(x.monto) ?? 0, x.frecuencia), 0);

  useImperativeHandle(ref, () => ({
    async guardar() {
      if (!items.some((x) => !x.restringido)) return 'Agrega al menos un ingreso en efectivo (sueldo, negocio u otro).';
      const nuevas: NuevaFila<'ingresos'>[] = [];
      for (const x of items) {
        const monto = leerMonto(x.monto);
        if (!x.nombre.trim()) return 'Cada ingreso necesita un nombre.';
        if (monto === null || monto <= 0) return `Escribe el monto de "${x.nombre}".`;
        const dias = leerDias(x.dias);
        if (dias === null) return `Los días de pago de "${x.nombre}" deben ser números del 1 al 31 (p. ej. 15, 30).`;
        nuevas.push({ id: x.id, nombre: x.nombre.trim(), categoria: x.restringido ? 'prestacion' : x.categoria === 'prestacion' ? 'otro' : x.categoria, monto, frecuencia: x.frecuencia, diasPago: dias.length ? dias : null, tipo: x.variable ? 'variable' : 'fijo', restringido: x.restringido, usoPermitido: x.restringido ? x.uso : null, ambito: 'personal', activo: true });
      }
      await sincronizar('ingresos', filas.ingresos, nuevas);
      return null;
    },
  }));

  return (
    <section className="card wizard-card" aria-labelledby="t-ingresos">
      <div className="card-head">
        <div>
          <h2 id="t-ingresos">¿Cuánto dinero te entra?</h2>
          <p className="desc">Montos netos (lo que de verdad te llega). Del negocio, solo lo que te llevas para ti ya descontados sus costos: la facturación del negocio no es dinero personal.</p>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        {PLANTILLAS.map((p) => (
          <button key={p.texto} className="btn sm" onClick={() => setItems((xs) => [...xs, nuevo(p.b)])} data-testid={`agregar-ingreso-${p.b.categoria}`}>
            <p.icono size={15} aria-hidden="true" />
            {p.texto}
          </button>
        ))}
      </div>
      <div className="debts">
        {items.map((x, i) => (
          <article key={x.clave} className="debt" data-testid={`ingreso-${i}`}>
            <div className="debt-head">
              <input type="text" className="debt-name" aria-label="Nombre del ingreso" value={x.nombre} onChange={(e) => cambiar(x.clave, { nombre: e.target.value })} />
              {x.restringido && <span className="chip warn"><Gift aria-hidden="true" />No es efectivo</span>}
              <button className="btn ghost sm icon" aria-label={`Quitar ${x.nombre}`} onClick={() => setItems((xs) => xs.filter((y) => y.clave !== x.clave))}><Trash2 size={16} /></button>
            </div>
            <div className="form-grid">
              <label className="field">
                <span className="label">Monto</span>
                <CampoAdornado pre="$" value={x.monto} onChange={(e) => cambiar(x.clave, { monto: e.target.value })} placeholder="0" data-testid={`ingreso-monto-${i}`} />
              </label>
              <label className="field">
                <span className="label">Cada cuándo</span>
                <select value={x.frecuencia} onChange={(e) => cambiar(x.clave, { frecuencia: e.target.value as Frecuencia, dias: e.target.value === 'quincenal' && !x.dias ? '15, 30' : x.dias })}>
                  {FRECUENCIAS.map((f) => <option key={f} value={f}>{NOMBRE_FRECUENCIA[f]}</option>)}
                </select>
              </label>
              {!x.restringido && x.frecuencia !== 'semanal' && (
                <label className="field">
                  <span className="label">Días de pago</span>
                  <input type="text" inputMode="numeric" value={x.dias} onChange={(e) => cambiar(x.clave, { dias: e.target.value })} placeholder="15, 30" aria-invalid={leerDias(x.dias) === null} />
                  <span className="hint">Para saber cuánto puedes gastar hasta tu próximo cobro.</span>
                </label>
              )}
              {!x.restringido && (
                <label className="field">
                  <span className="label">Tipo</span>
                  <select value={x.categoria} onChange={(e) => cambiar(x.clave, { categoria: e.target.value as Categoria })}>
                    {CATEGORIAS_INGRESO.filter((c) => c !== 'prestacion').map((c) => <option key={c} value={c}>{NOMBRE_CAT[c]}</option>)}
                  </select>
                </label>
              )}
              {x.restringido && (
                <label className="field">
                  <span className="label">¿En qué se puede usar?</span>
                  <select value={x.uso} onChange={(e) => cambiar(x.clave, { uso: e.target.value as 'esenciales' | 'otro' })}>
                    <option value="esenciales">Súper y gastos necesarios</option>
                    <option value="otro">Solo en una tienda o servicio</option>
                  </select>
                </label>
              )}
            </div>
            <div className="row" style={{ marginTop: 6 }}>
              {!x.restringido && <Interruptor activo={x.variable} cambiar={(b) => cambiar(x.clave, { variable: b })} texto="Varía cada mes" />}
              <Interruptor activo={x.restringido} cambiar={(b) => cambiar(x.clave, { restringido: b, categoria: b ? 'prestacion' : x.categoria === 'prestacion' ? 'otro' : x.categoria })} texto="Es prestación (vales, monedero)" />
            </div>
          </article>
        ))}
      </div>
      <div className="wizard-total">
        <span>Al mes en efectivo</span>
        <b className="display" data-testid="total-ingresos">{formatoMXN(efectivo)}</b>
        {prestaciones > 0 && <span className="small muted">+ {formatoMXN(prestaciones)} en prestaciones</span>}
      </div>
    </section>
  );
});
