import { forwardRef, useImperativeHandle, useState } from 'react';
import { Banknote, Gift, Landmark, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { ahora, hoy } from '@shared/fechas';
import { capturarSaldo } from '@shared/movimientos';
import type { NuevaFila } from '@shared/db/esquema';
import type { PasoRef } from '../Asistente';
import { useDiagnostico } from '../contexto';
import { useDatos } from '../../datos';
import { CampoAdornado } from '../../components/Campos';
import { aTextoMonto, sincronizar } from '../../lib/formularios';
import { api } from '../../api';

type Clase = 'debito' | 'efectivo' | 'colchon' | 'vales';
interface Borrador {
  id?: string;
  clave: string;
  nombre: string;
  clase: Clase;
  saldo: string;
}

const BASE: { clase: Clase; nombre: string; ayuda: string; icono: typeof Landmark }[] = [
  { clase: 'debito', nombre: 'Cuenta de nómina o débito', ayuda: 'Lo que tienes hoy para tus gastos', icono: Landmark },
  { clase: 'efectivo', nombre: 'Efectivo', ayuda: 'En la cartera o en casa', icono: Banknote },
  { clase: 'colchon', nombre: 'Ahorro o colchón', ayuda: 'Dinero apartado para imprevistos', icono: PiggyBank },
  { clase: 'vales', nombre: 'Vales o monedero', ayuda: 'No es efectivo: solo cubre lo que permiten', icono: Gift },
];
const ICONO: Record<Clase, typeof Landmark> = { debito: Landmark, efectivo: Banknote, colchon: PiggyBank, vales: Gift };

let n = 0;

export const PasoDinero = forwardRef<PasoRef>(function PasoDinero(_p, ref) {
  const { filas, saldos } = useDiagnostico();
  const { perfil } = useDatos();
  const hayVales = filas.ingresos.some((i) => i.restringido);
  const claseDe = (c: (typeof filas.cuentas)[number]): Clase => (c.restringida ? 'vales' : c.esColchon ? 'colchon' : c.tipo === 'efectivo' ? 'efectivo' : 'debito');
  const [items, setItems] = useState<Borrador[]>(() => {
    const propias = filas.cuentas.filter((c) => !c.archivada && c.ambito === 'personal' && c.tipo !== 'credito' && c.tipo !== 'inversion');
    const base = BASE.filter((b) => b.clase !== 'vales' || hayVales || propias.some((c) => c.restringida)).map((b) => {
      const c = propias.find((x) => claseDe(x) === b.clase);
      return { id: c?.id, clave: b.clase, nombre: c?.nombre ?? b.nombre, clase: b.clase, saldo: aTextoMonto(c ? (saldos.get(c.id) ?? c.saldoInicial) : null) };
    });
    const usadas = new Set(base.map((b) => b.id).filter(Boolean));
    const otras = propias.filter((c) => !usadas.has(c.id)).map((c) => ({ id: c.id, clave: c.id, nombre: c.nombre, clase: claseDe(c), saldo: aTextoMonto(saldos.get(c.id) ?? c.saldoInicial) }));
    return [...base, ...otras];
  });
  const [estabilidad, setEstabilidad] = useState(perfil.estabilidadIngreso);
  const [meses, setMeses] = useState(perfil.mesesFondoObjetivo);
  const cambiar = (clave: string, c: Partial<Borrador>) => setItems((xs) => xs.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  const liquido = items.filter((x) => x.clase !== 'vales').reduce((a, x) => a + (leerMonto(x.saldo) ?? 0), 0);

  useImperativeHandle(ref, () => ({
    async guardar() {
      const nuevas: NuevaFila<'cuentas'>[] = [];
      for (const x of items) {
        const saldo = x.saldo.trim() ? leerMonto(x.saldo) : 0;
        if (saldo === null) return `El saldo de "${x.nombre}" no es válido.`;
        if (!x.nombre.trim()) return 'Cada cuenta necesita un nombre.';
        if (saldo === 0 && !x.id) continue;
        nuevas.push({ id: x.id, nombre: x.nombre.trim(), tipo: x.clase === 'efectivo' ? 'efectivo' : 'debito', esColchon: x.clase === 'colchon', restringida: x.clase === 'vales', ...capturarSaldo(x.id ?? '', saldo, filas.movimientos, hoy(), ahora()), ambito: 'personal' });
      }
      const editables = filas.cuentas.filter((c) => !c.archivada && c.ambito === 'personal' && c.tipo !== 'credito' && c.tipo !== 'inversion');
      await sincronizar('cuentas', editables, nuevas);
      await api.guardar('perfil', { id: 'perfil', estabilidadIngreso: estabilidad, mesesFondoObjetivo: meses });
      return null;
    },
  }));

  return (
    <section className="card wizard-card" aria-labelledby="t-dinero">
      <div className="card-head">
        <div>
          <h2 id="t-dinero">¿Cuánto dinero tienes hoy?</h2>
          <p className="desc">Saldos de hoy. Con esto se calcula tu colchón y cuánto puedes gastar hasta tu próximo cobro.</p>
        </div>
      </div>
      <div className="fixed-list" role="list">
        {items.map((x, i) => {
          const I = ICONO[x.clase];
          const ayuda = BASE.find((b) => b.clase === x.clase && b.nombre === x.nombre)?.ayuda;
          const esBase = BASE.some((b) => b.clase === x.clave);
          return (
            <div key={x.clave} className="fixed-row on var-row" role="listitem" data-testid={`cuenta-${i}`}>
              <span className="fixed-name" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span className={`icon-badge ${x.clase === 'colchon' ? 'ok' : x.clase === 'vales' ? 'warn' : ''}`}><I size={17} aria-hidden="true" /></span>
                <span>
                  {esBase ? x.nombre : <input type="text" value={x.nombre} onChange={(e) => cambiar(x.clave, { nombre: e.target.value })} aria-label="Nombre de la cuenta" />}
                  {ayuda && <span className="small faint" style={{ display: 'block', fontWeight: 500 }}>{ayuda}</span>}
                </span>
              </span>
              {!esBase ? (
                <select value={x.clase} onChange={(e) => cambiar(x.clave, { clase: e.target.value as Clase })} aria-label="Tipo de cuenta">
                  <option value="debito">Débito</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="colchon">Ahorro o colchón</option>
                  <option value="vales">Vales o monedero</option>
                </select>
              ) : (
                <span />
              )}
              <CampoAdornado pre="$" value={x.saldo} onChange={(e) => cambiar(x.clave, { saldo: e.target.value })} placeholder="0" aria-label={`Saldo de ${x.nombre}`} data-testid={`cuenta-saldo-${i}`} />
              {!esBase && <button className="btn ghost sm icon" aria-label={`Quitar ${x.nombre}`} onClick={() => setItems((xs) => xs.filter((y) => y.clave !== x.clave))}><Trash2 size={16} /></button>}
            </div>
          );
        })}
      </div>
      <button className="add-debt" style={{ marginTop: 12 }} onClick={() => setItems((xs) => [...xs, { clave: `n${n++}`, nombre: 'Otra cuenta', clase: 'debito', saldo: '' }])}>
        <Plus size={18} aria-hidden="true" />
        Agregar otra cuenta
      </button>
      <div className="wizard-total">
        <span>Dinero disponible (sin vales)</span>
        <b className="display" data-testid="total-dinero">{formatoMXN(liquido)}</b>
      </div>

      <div className="card-inset" style={{ marginTop: 18 }}>
        <h3>¿Qué tan estable es tu ingreso?</h3>
        <p className="small muted" style={{ marginTop: 4 }}>Define el tamaño de tu fondo de emergencia.</p>
        <div className="seg" role="group" aria-label="Estabilidad del ingreso" style={{ marginTop: 12 }}>
          <button type="button" aria-pressed={estabilidad === 'estable'} onClick={() => (setEstabilidad('estable'), setMeses(3))} data-testid="ingreso-estable">Estable: fondo de 3 meses</button>
          <button type="button" aria-pressed={estabilidad === 'variable'} onClick={() => (setEstabilidad('variable'), setMeses(6))} data-testid="ingreso-variable">Variable: fondo de 6 meses</button>
        </div>
      </div>
    </section>
  );
});
