import { forwardRef, useImperativeHandle, useState } from 'react';
import { Info, Plus, Trash2 } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { FRECUENCIAS, mensualizar, NOMBRE_FRECUENCIA, type Frecuencia } from '@shared/frecuencias';
import type { CategoriaFijo } from '@shared/indicadores';
import type { NuevaFila } from '@shared/db/esquema';
import type { PasoRef } from '../Asistente';
import { useDiagnostico } from '../contexto';
import { CampoAdornado } from '../../components/Campos';
import { aTextoMonto, sincronizar } from '../../lib/formularios';

interface Borrador {
  id?: string;
  clave: string;
  nombre: string;
  categoria: CategoriaFijo;
  monto: string;
  frecuencia: Frecuencia;
  dia: string;
  esencial: boolean;
  activo: boolean;
  catalogo: boolean;
}

const CATALOGO: Omit<Borrador, 'clave' | 'monto' | 'dia' | 'activo' | 'catalogo'>[] = [
  { nombre: 'Renta', categoria: 'vivienda', frecuencia: 'mensual', esencial: true },
  { nombre: 'Mantenimiento', categoria: 'vivienda', frecuencia: 'mensual', esencial: true },
  { nombre: 'Luz', categoria: 'servicios', frecuencia: 'bimestral', esencial: true },
  { nombre: 'Agua', categoria: 'servicios', frecuencia: 'mensual', esencial: true },
  { nombre: 'Gas', categoria: 'servicios', frecuencia: 'mensual', esencial: true },
  { nombre: 'Celular', categoria: 'telecom', frecuencia: 'mensual', esencial: true },
  { nombre: 'Internet', categoria: 'telecom', frecuencia: 'mensual', esencial: true },
  { nombre: 'TV de paga', categoria: 'telecom', frecuencia: 'mensual', esencial: false },
  { nombre: 'Streaming (Netflix, Spotify…)', categoria: 'telecom', frecuencia: 'mensual', esencial: false },
  { nombre: 'Transporte o gasolina', categoria: 'transporte', frecuencia: 'mensual', esencial: true },
  { nombre: 'Seguros', categoria: 'seguros', frecuencia: 'anual', esencial: true },
  { nombre: 'Colegiaturas', categoria: 'educacion', frecuencia: 'mensual', esencial: true },
  { nombre: 'Gimnasio', categoria: 'suscripciones', frecuencia: 'mensual', esencial: false },
];

const CATEGORIAS: { id: CategoriaFijo; nombre: string }[] = [
  { id: 'vivienda', nombre: 'Vivienda' },
  { id: 'servicios', nombre: 'Luz, agua, gas' },
  { id: 'telecom', nombre: 'Telefonía, internet, TV' },
  { id: 'transporte', nombre: 'Transporte' },
  { id: 'seguros', nombre: 'Seguros' },
  { id: 'educacion', nombre: 'Educación' },
  { id: 'salud', nombre: 'Salud' },
  { id: 'suscripciones', nombre: 'Suscripciones' },
  { id: 'otro', nombre: 'Otro' },
];

let n = 0;

export const PasoFijos = forwardRef<PasoRef>(function PasoFijos(_p, ref) {
  const { filas } = useDiagnostico();
  const [items, setItems] = useState<Borrador[]>(() => {
    const guardados = filas.gastosFijos.filter((g) => !['hipoteca', 'msi', 'deudaConsumo'].includes(g.categoria));
    const deCatalogo = CATALOGO.map((c) => {
      const g = guardados.find((x) => x.nombre === c.nombre);
      return { ...c, clave: c.nombre, id: g?.id, monto: aTextoMonto(g?.monto), frecuencia: g?.frecuencia ?? c.frecuencia, dia: g?.diaCargo ? String(g.diaCargo) : '', esencial: g?.esencial ?? c.esencial, activo: g ? g.activo : false, catalogo: true };
    });
    const otros = guardados.filter((g) => !CATALOGO.some((c) => c.nombre === g.nombre)).map((g) => ({ clave: g.id, id: g.id, nombre: g.nombre, categoria: g.categoria, monto: aTextoMonto(g.monto), frecuencia: g.frecuencia, dia: g.diaCargo ? String(g.diaCargo) : '', esencial: g.esencial, activo: g.activo, catalogo: false }));
    return [...deCatalogo, ...otros];
  });
  const cambiar = (clave: string, c: Partial<Borrador>) => setItems((xs) => xs.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  const total = items.filter((x) => x.activo).reduce((a, x) => a + mensualizar(leerMonto(x.monto) ?? 0, x.frecuencia), 0);

  useImperativeHandle(ref, () => ({
    async guardar() {
      const nuevas: NuevaFila<'gastosFijos'>[] = [];
      for (const x of items) {
        if (!x.activo && !x.id) continue;
        const monto = x.monto.trim() ? leerMonto(x.monto) : 0;
        if (x.activo && (monto === null || monto <= 0)) return `Escribe cuánto pagas de "${x.nombre}" o apágalo.`;
        if (!x.nombre.trim()) return 'Cada gasto necesita un nombre.';
        const dia = x.dia.trim() ? Number(x.dia) : null;
        if (dia !== null && (!Number.isInteger(dia) || dia < 1 || dia > 31)) return `El día de cobro de "${x.nombre}" debe ser del 1 al 31.`;
        nuevas.push({ id: x.id, nombre: x.nombre.trim(), categoria: x.categoria, monto: monto ?? 0, frecuencia: x.frecuencia, diaCargo: dia, esencial: x.esencial, activo: x.activo, ambito: 'personal' });
      }
      const editables = filas.gastosFijos.filter((g) => !['hipoteca', 'msi', 'deudaConsumo'].includes(g.categoria));
      await sincronizar('gastosFijos', editables, nuevas);
      return null;
    },
  }));

  return (
    <section className="card wizard-card" aria-labelledby="t-fijos">
      <div className="card-head">
        <div>
          <h2 id="t-fijos">¿Qué pagas cada mes sí o sí?</h2>
          <p className="desc">Prende los que tienes y escribe cuánto pagas cada vez. La luz de CFE llega cada dos meses: escríbela así y la app calcula el mensual.</p>
        </div>
      </div>
      <div className="notice" style={{ marginBottom: 14 }}>
        <Info size={18} aria-hidden="true" />
        <p className="small">Los pagos de tarjetas, préstamos, hipoteca y meses sin intereses van en el paso de <b>Deudas</b>, para no contarlos dos veces.</p>
      </div>
      <div className="fixed-list" role="list">
        {items.map((x, i) => (
          <div key={x.clave} className={`fixed-row${x.activo ? ' on' : ''}`} role="listitem" data-testid={`fijo-${i}`}>
            <button type="button" role="switch" aria-checked={x.activo} className="switch" onClick={() => cambiar(x.clave, { activo: !x.activo })} aria-label={`${x.nombre}: ${x.activo ? 'lo pago' : 'no lo pago'}`} data-testid={`fijo-switch-${i}`}>
              <span className="track" aria-hidden="true" />
            </button>
            {x.catalogo ? (
              <span className="fixed-name">{x.nombre}{!x.esencial && <span className="chip" style={{ marginLeft: 8, height: 20, fontSize: 11 }}>Gusto</span>}</span>
            ) : (
              <span className="fixed-name custom">
                <input type="text" value={x.nombre} onChange={(e) => cambiar(x.clave, { nombre: e.target.value })} aria-label="Nombre del gasto" />
                <select value={x.categoria} onChange={(e) => cambiar(x.clave, { categoria: e.target.value as CategoriaFijo })} aria-label="Categoría">
                  {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </span>
            )}
            {x.activo && (
              <>
                <CampoAdornado pre="$" value={x.monto} onChange={(e) => cambiar(x.clave, { monto: e.target.value })} aria-label={`Monto de ${x.nombre}`} placeholder="0" data-testid={`fijo-monto-${i}`} />
                <select value={x.frecuencia} onChange={(e) => cambiar(x.clave, { frecuencia: e.target.value as Frecuencia })} aria-label={`Cada cuándo pagas ${x.nombre}`}>
                  {FRECUENCIAS.map((f) => <option key={f} value={f}>{NOMBRE_FRECUENCIA[f]}</option>)}
                </select>
                <input type="text" inputMode="numeric" className="dia-input" value={x.dia} onChange={(e) => cambiar(x.clave, { dia: e.target.value })} placeholder="Día" aria-label={`Día del mes en que se cobra ${x.nombre} (opcional)`} title="Día del mes en que se cobra (opcional)" />
              </>
            )}
            {!x.catalogo && (
              <button className="btn ghost sm icon" aria-label={`Quitar ${x.nombre}`} onClick={() => setItems((xs) => xs.filter((y) => y.clave !== x.clave))}><Trash2 size={16} /></button>
            )}
          </div>
        ))}
      </div>
      <button className="add-debt" style={{ marginTop: 12 }} onClick={() => setItems((xs) => [...xs, { clave: `n${n++}`, nombre: 'Otro gasto fijo', categoria: 'otro', monto: '', frecuencia: 'mensual', dia: '', esencial: true, activo: true, catalogo: false }])} data-testid="agregar-fijo">
        <Plus size={18} aria-hidden="true" />
        Agregar otro gasto fijo
      </button>
      <div className="wizard-total">
        <span>Gastos fijos al mes</span>
        <b className="display" data-testid="total-fijos">{formatoMXN(total)}</b>
      </div>
    </section>
  );
});
