import { forwardRef, useImperativeHandle } from 'react';
import { Banknote, CreditCard, Lock, Receipt, ShoppingCart, Timer, Wallet } from 'lucide-react';
import type { PasoRef } from '../Asistente';

const QUE = [
  { icono: Banknote, t: 'Tus ingresos', d: 'Sueldo, negocio, vales: cuánto y cada cuándo.' },
  { icono: Receipt, t: 'Gastos fijos', d: 'Renta, luz, celular, internet…' },
  { icono: ShoppingCart, t: 'Gastos variables', d: 'Súper, comida fuera, antojos: aproximados.' },
  { icono: CreditCard, t: 'Deudas', d: 'Tarjetas, préstamos, meses sin intereses.' },
  { icono: Wallet, t: 'Tu dinero hoy', d: 'Lo que tienes en cuentas y en efectivo.' },
];

export const PasoBienvenida = forwardRef<PasoRef>(function PasoBienvenida(_p, ref) {
  useImperativeHandle(ref, () => ({ guardar: async () => null }));
  return (
    <section className="card wizard-card" aria-labelledby="t-bienvenida">
      <div className="grid2" style={{ alignItems: 'center' }}>
        <div>
          <h2 id="t-bienvenida" style={{ fontSize: 24 }}>Primero, saber dónde estás parado</h2>
          <p className="muted" style={{ marginTop: 10, maxWidth: '52ch' }}>
            Con 5 preguntas armamos tu radiografía: cuánto te sobra o te falta al mes, en qué se va tu dinero, un semáforo de 8 indicadores, tus 5 hallazgos más importantes y un plan con fechas.
          </p>
          <div className="row" style={{ marginTop: 18 }}>
            <span className="chip"><Timer aria-hidden="true" />10 minutos</span>
            <span className="chip"><Lock aria-hidden="true" />Se guarda solo en este equipo</span>
          </div>
          <p className="small faint" style={{ marginTop: 14 }}>
            Usa montos aproximados si no los tienes a la mano: después se afinan con tu registro real. Cada paso se guarda al avanzar.
          </p>
        </div>
        <ol className="que-pide">
          {QUE.map((q, i) => (
            <li key={q.t}>
              <span className="icon-badge brand"><q.icono size={18} aria-hidden="true" /></span>
              <span>
                <b>{i + 1}. {q.t}</b>
                <span className="small muted">{q.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
});
