import { forwardRef, useImperativeHandle, useState } from 'react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import type { NuevaFila } from '@shared/db/esquema';
import type { PasoRef } from '../Asistente';
import { useDiagnostico } from '../contexto';
import { CampoAdornado } from '../../components/Campos';
import { aTextoMonto, sincronizar } from '../../lib/formularios';

interface Borrador {
  id?: string;
  nombre: string;
  tipo: 'necesario' | 'deseo';
  monto: string;
  ayuda: string;
}

const CATALOGO: Omit<Borrador, 'monto'>[] = [
  { nombre: 'Supermercado y mercado', tipo: 'necesario', ayuda: 'Despensa, carne, verdura' },
  { nombre: 'Transporte extra', tipo: 'necesario', ayuda: 'Gasolina, Uber, camión fuera de lo fijo' },
  { nombre: 'Farmacia y salud', tipo: 'necesario', ayuda: 'Medicinas, consultas' },
  { nombre: 'Comida fuera y a domicilio', tipo: 'deseo', ayuda: 'Restaurantes, apps de comida' },
  { nombre: 'Café y antojos', tipo: 'deseo', ayuda: 'Tiendas de conveniencia, snacks' },
  { nombre: 'Salidas y entretenimiento', tipo: 'deseo', ayuda: 'Cine, bares, eventos' },
  { nombre: 'Ropa y cuidado personal', tipo: 'deseo', ayuda: 'Ropa, corte, cosméticos' },
  { nombre: 'Compras en línea', tipo: 'deseo', ayuda: 'Amazon, Mercado Libre, Shein' },
  { nombre: 'Otros gastos', tipo: 'deseo', ayuda: 'Lo que no cabe en lo demás' },
];

export const PasoVariables = forwardRef<PasoRef>(function PasoVariables(_p, ref) {
  const { filas } = useDiagnostico();
  const [items, setItems] = useState<Borrador[]>(() => {
    const base = CATALOGO.map((c) => {
      const g = filas.estimaciones.find((x) => x.nombre === c.nombre);
      return { ...c, id: g?.id, tipo: g?.tipo ?? c.tipo, monto: aTextoMonto(g?.montoMensual || null) };
    });
    const otros = filas.estimaciones.filter((g) => !CATALOGO.some((c) => c.nombre === g.nombre)).map((g) => ({ id: g.id, nombre: g.nombre, tipo: g.tipo, monto: aTextoMonto(g.montoMensual), ayuda: '' }));
    return [...base, ...otros];
  });
  const cambiar = (nombre: string, c: Partial<Borrador>) => setItems((xs) => xs.map((x) => (x.nombre === nombre ? { ...x, ...c } : x)));
  const suma = (t: Borrador['tipo']) => items.filter((x) => x.tipo === t).reduce((a, x) => a + (leerMonto(x.monto) ?? 0), 0);

  useImperativeHandle(ref, () => ({
    async guardar() {
      const nuevas: NuevaFila<'estimaciones'>[] = [];
      for (const [i, x] of items.entries()) {
        const monto = x.monto.trim() ? leerMonto(x.monto) : 0;
        if (monto === null || monto < 0) return `El monto de "${x.nombre}" no es válido.`;
        if (monto === 0 && !x.id) continue;
        nuevas.push({ id: x.id, nombre: x.nombre, tipo: x.tipo, montoMensual: monto, orden: i });
      }
      await sincronizar('estimaciones', filas.estimaciones, nuevas.filter((x) => x.montoMensual! > 0 || x.id));
      return null;
    },
  }));

  return (
    <section className="card wizard-card" aria-labelledby="t-variables">
      <div className="card-head">
        <div>
          <h2 id="t-variables">¿Cuánto se te va al mes en lo demás?</h2>
          <p className="desc">Aproximado está bien. Marca cada uno como <b>necesario</b> o <b>gusto</b>: los gustos son de donde suele salir el dinero para tus deudas.</p>
        </div>
      </div>
      <div className="fixed-list" role="list">
        {items.map((x, i) => (
          <div key={x.nombre} className="fixed-row on var-row" role="listitem" data-testid={`variable-${i}`}>
            <span className="fixed-name">
              {x.nombre}
              {x.ayuda && <span className="small faint" style={{ display: 'block', fontWeight: 500 }}>{x.ayuda}</span>}
            </span>
            <div className="seg sm" role="group" aria-label={`¿${x.nombre} es necesario o gusto?`}>
              <button type="button" aria-pressed={x.tipo === 'necesario'} onClick={() => cambiar(x.nombre, { tipo: 'necesario' })}>Necesario</button>
              <button type="button" aria-pressed={x.tipo === 'deseo'} onClick={() => cambiar(x.nombre, { tipo: 'deseo' })}>Gusto</button>
            </div>
            <CampoAdornado pre="$" suf="/mes" value={x.monto} onChange={(e) => cambiar(x.nombre, { monto: e.target.value })} aria-label={`Cuánto gastas al mes en ${x.nombre}`} placeholder="0" data-testid={`variable-monto-${i}`} />
          </div>
        ))}
      </div>
      <div className="wizard-total">
        <span>Necesarios</span>
        <b className="display">{formatoMXN(suma('necesario'))}</b>
        <span style={{ marginLeft: 16 }}>Gustos</span>
        <b className="display" data-testid="total-gustos">{formatoMXN(suma('deseo'))}</b>
      </div>
    </section>
  );
});
