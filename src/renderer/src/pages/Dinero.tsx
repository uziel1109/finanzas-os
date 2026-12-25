// "Tu dinero": de dónde sale lo que puedes gastar, "¿me alcanza?", tu colchón y tus vales.
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatoMXN, leerMonto } from '@shared/dinero';
import { meAlcanza } from '@shared/disponible';
import { formatoFecha } from '@shared/fechas';
import type { Ir } from '../App';
import { useDatos } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { ApartarColchon } from '../components/ApartarColchon';
import { CampoAdornado } from '../components/Campos';
import { Encabezado, PideDiagnostico } from '../components/Comun';
import { Etiqueta } from '../components/Etiqueta';
import { Saldos } from '../components/Saldos';
import { Cifras } from '../components/Seccion';
import { BarraPartes } from '../components/Visual';
import { YaMePagaron } from '../components/YaMePagaron';

const fechaLarga = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });

export function Dinero({ ir }: { ir: Ir }) {
  const { perfil } = useDatos();
  const { dx, libre } = useDiagnostico();
  const [monto, setMonto] = useState('');
  const [editando, setEditando] = useState(false);
  const cab = <Encabezado titulo="Tu dinero" sub="Lo que tienes, menos los pagos con fecha, el súper y tu colchón, hasta que te vuelvan a pagar." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="Con tus cuentas y tus pagos calculo cuánto puedes gastar." /></div>;
  if (!libre) return <div className="page">{cab}<section className="card"><p>Agrega los días que te pagan para calcular cuánto puedes gastar.</p><button className="btn primary" style={{ marginTop: 14 }} onClick={() => ir('diagnostico', 1)}>Agregar mis días de pago</button></section></div>;
  // Con una cuenta en negativo ninguna cifra sirve: primero se corrige el saldo.
  if (libre.motivo === 'saldo') return <div className="page">{cab}<Saldos /></div>;
  const m = leerMonto(monto);
  const r = m !== null && m > 0 ? meAlcanza(m, libre) : null;
  return (
    <div className="page" data-testid="dinero-libre">
      {cab}
      {editando && <Saldos cerrar={() => setEditando(false)} />}
      <Cifras
        testid="cifras-dinero"
        items={[
          { etiqueta: 'Puedes gastar', valor: formatoMXN(libre.libre), acento: true, testid: 'libre-monto', pie: `hasta el ${fechaLarga(libre.proximoCobro)}` },
          { etiqueta: 'Al día', valor: formatoMXN(libre.librePorDia) },
          ...(libre.vales > 0 ? [{ etiqueta: 'En vales, para el súper', valor: formatoMXN(libre.vales), testid: 'libre-vales' }] : []),
          { etiqueta: dx.superavit >= 0 ? 'Te sobra al mes' : 'Te falta al mes', valor: formatoMXN(Math.abs(dx.superavit)), testid: 'inicio-flujo' },
        ]}
      />
      <section className="card">
      <div className="libre-hero">
        <div>
          {libre.cobros && <YaMePagaron cobros={libre.cobros} />}
          {libre.faltante > 0 && <p className="small" style={{ color: 'var(--crit-ink)', fontWeight: 650 }}>Te faltan {formatoMXN(libre.faltante)} {libre.motivo === 'pagos' ? 'para tus pagos y el súper' : 'para el súper y transporte; tus pagos sí están cubiertos'}.</p>}
          <div className="alcanza">
            <label className="field">
              <span className="label">¿Me alcanza para gastar…?</span>
              <CampoAdornado pre="$" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="Ej. 1,000" data-testid="me-alcanza" />
            </label>
            {r && (
              <p className="small" style={{ marginTop: 10, fontWeight: 650, color: r.alcanza ? 'var(--ok-ink)' : 'var(--crit-ink)' }} role="status" data-testid="me-alcanza-respuesta">
                {r.alcanza ? `Sí. Te quedarían ${formatoMXN(r.quedaria)} libres hasta tu cobro.` : `No. Te faltarían ${formatoMXN(-r.quedaria)}: tocarías dinero comprometido.`}
              </p>
            )}
          </div>
        </div>
        <div>
          <BarraPartes
            titulo="A dónde va"
            testid="libre-barra"
            partes={[
              { clave: 'reserva', nombre: 'Súper y transporte', monto: libre.reserva, color: 1 },
              { clave: 'pagos', nombre: libre.apartado > 0 ? 'Pagos y sobres' : 'Pagos con fecha', monto: libre.comprometido + libre.apartado, color: 0 },
              { clave: 'libre', nombre: 'Libre para gastar', monto: libre.libre, color: 3 },
            ]}
          />
          <ul className="libre-rows" style={{ marginTop: 14 }}>
            <li><span>En tus cuentas</span><span className="num">{formatoMXN(libre.enCuentas)}</span></li>
            <li><span>− Pagos{libre.detalleComprometido.length ? ` (${libre.detalleComprometido.map((c) => c.concepto).join(', ')})` : ''}</span><span className="num">{formatoMXN(libre.comprometido)}</span></li>
            {libre.apartado > 0 && <li><span>− Sobres</span><span className="num">{formatoMXN(libre.apartado)}</span></li>}
            <li><span>− Súper y transporte</span><span className="num">{formatoMXN(libre.reserva)}</span></li>
            <li><span>Libre para gastar</span><span className="num">{formatoMXN(libre.libre)}</span></li>
          </ul>
          <ApartarColchon />
          {libre.sinDia.length > 0 && (
            <div className="notice warn" style={{ marginTop: 12 }} data-testid="pagos-sin-dia">
              <p className="small">
                <b>Sin día de pago:</b> {libre.sinDia.join(', ')}. Agrégalo en el diagnóstico.
              </p>
            </div>
          )}
          <div className="row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
            <span className="small faint">{libre.fechaSaldos ? `Con los saldos del ${formatoFecha(libre.fechaSaldos)}` : 'Sin saldos capturados'}</span>
            <button className="btn sm" onClick={() => { setEditando(true); document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' }); }} data-testid="actualizar-saldos">
              <RefreshCw size={14} aria-hidden="true" />
              Actualizar saldos
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            <Etiqueta tipo="CALCULO" formula="Efectivo y débito personales (sin colchón, vales ni dinero del negocio) − cargos con día fijo hasta tu próximo cobro − sobres intocables − reserva diaria de gastos necesarios (menos lo que cubren tus vales)." supuestos={['Los saldos son los que capturaste; actualízalos para que el cálculo sea exacto.', 'Solo cuenta los cargos a los que les pusiste día.']} />
          </div>
        </div>
      </div>
      </section>
    </div>
  );
}
