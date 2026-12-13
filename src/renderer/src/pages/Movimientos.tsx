// Movimientos: captura rápida (monto, categoría y Enter), transferencias entre tus cuentas, pagos a deudas,
// lista del mes con filtros, importación de estados de cuenta en CSV y reglas de categoría que aprenden.
import { useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, FileDown, FileUp, ListFilter, Plus, Search, Trash2, Upload, Wand2 } from 'lucide-react';
import { formatoMXN, leerMonto, type Centavos } from '@shared/dinero';
import { ahora, formatoFecha, hoy, mesDe, ultimoDia } from '@shared/fechas';
import { categoriasFrecuentes, resumenPeriodo, transferencia } from '@shared/movimientos';
import { aprenderRegla, categorizar, convertirFilas, parsearCsv, sugerirMapeo, type FormatoFecha, type Mapeo } from '@shared/importacion';
import { movimientosACsv } from '@shared/exportar';
import { nombreArchivo } from '@shared/respaldo';
import { TIPOS_CUENTA, type Fila, type NuevaFila } from '@shared/db/esquema';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { CampoAdornado, Interruptor } from '../components/Campos';
import { Encabezado, SelectorMes, Vacio } from '../components/Comun';
import { abrirArchivo, guardarArchivo } from '../lib/archivos';

type Modo = 'gasto' | 'ingreso' | 'transferencia' | 'pago';
type Pestana = 'registrar' | 'importar' | 'reglas';
const NOMBRE_TIPO: Record<(typeof TIPOS_CUENTA)[number], string> = { efectivo: 'Efectivo', debito: 'Débito', credito: 'Crédito', inversion: 'Inversión' };
const CATS_INICIALES = ['Supermercado', 'Comida fuera y a domicilio', 'Transporte', 'Café y antojos', 'Entretenimiento', 'Salud'];

export function Movimientos({ ir }: { ir: Ir }) {
  const { filas, saldos } = useDiagnostico();
  const [pestana, setPestana] = useState<Pestana>('registrar');
  const avisar = useAvisar();
  const cuentas = filas.cuentas.filter((c) => !c.archivada);

  const exportar = async () => {
    try {
      const csv = movimientosACsv(filas.movimientos, new Map(filas.cuentas.map((c) => [c.id, c.nombre])), new Map(filas.categorias.map((c) => [c.id, c.nombre])));
      const n = await guardarArchivo(new TextEncoder().encode(csv), nombreArchivo('movimientos', hoy(), 'csv'), 'csv', 'text/csv');
      if (n) avisar('ok', `Exportaste ${filas.movimientos.length} movimientos (${n}).`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  return (
    <div className="page">
      <Encabezado icono={ArrowLeftRight} grupo="Día a día" titulo="Movimientos" sub="Registra en segundos lo que entra y sale. Las transferencias entre tus cuentas no cuentan como gasto.">
        <button className="btn" onClick={exportar} disabled={!filas.movimientos.length} data-testid="exportar-csv"><FileDown size={16} aria-hidden="true" />Exportar CSV</button>
      </Encabezado>
      <div className="seg tabs" role="tablist" aria-label="Secciones de movimientos">
        {([['registrar', 'Registrar', Plus], ['importar', 'Importar estado de cuenta', Upload], ['reglas', 'Reglas', Wand2]] as const).map(([id, nombre, I]) => (
          <button key={id} role="tab" aria-selected={pestana === id} aria-pressed={pestana === id} onClick={() => setPestana(id)} data-testid={`tab-mov-${id}`}>
            <I size={16} aria-hidden="true" />{nombre}
          </button>
        ))}
      </div>
      <Cuentas cuentas={cuentas} saldos={saldos} deudas={filas.deudas} />
      {cuentas.length === 0 ? (
        <Vacio icono={CreditCard} titulo="Agrega una cuenta" texto="Tus movimientos se registran en una cuenta (débito, efectivo, tarjeta…). Agrégala arriba o captura tu dinero en el diagnóstico.">
          <button className="btn" onClick={() => ir('diagnostico', 5)}>Capturar mi dinero</button>
        </Vacio>
      ) : (
        <>
          {pestana === 'registrar' && <Registrar />}
          {pestana === 'importar' && <Importar />}
          {pestana === 'reglas' && <Reglas />}
        </>
      )}
    </div>
  );
}

function Cuentas({ cuentas, saldos, deudas }: { cuentas: Fila<'cuentas'>[]; saldos: Map<string, Centavos>; deudas: Fila<'deudas'>[] }) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<(typeof TIPOS_CUENTA)[number]>('debito');
  const [saldo, setSaldo] = useState('');
  const [deudaId, setDeudaId] = useState('');
  const avisar = useAvisar();
  const guardar = async () => {
    const s = saldo.trim() ? leerMonto(saldo) : 0;
    if (!nombre.trim() || s === null) return avisar('error', 'Escribe el nombre y un saldo válido.');
    try {
      await api.guardar('cuentas', { nombre: nombre.trim(), tipo, saldoInicial: tipo === 'credito' ? -Math.abs(s) : s, fechaSaldoInicial: hoy(), saldoCapturado: ahora(), deudaId: tipo === 'credito' && deudaId ? deudaId : null, ambito: 'personal' });
      avisar('ok', `Cuenta "${nombre.trim()}" agregada.`);
      setNombre('');
      setSaldo('');
      setAbierto(false);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <section className="cuentas-strip" aria-label="Tus cuentas">
      {cuentas.map((c) => {
        const s = saldos.get(c.id) ?? 0;
        return (
          <div key={c.id} className="cuenta-card" data-testid={`saldo-${c.nombre}`}>
            <span className="small faint">{NOMBRE_TIPO[c.tipo]}{c.esColchon ? ' · colchón' : c.restringida ? ' · vales' : ''}</span>
            <b>{c.nombre}</b>
            <span className={`display num cuenta-saldo${s < 0 ? ' neg' : ''}`}>{formatoMXN(s)}</span>
          </div>
        );
      })}
      {!abierto ? (
        <button className="cuenta-card nueva" onClick={() => setAbierto(true)} data-testid="agregar-cuenta"><Plus size={18} aria-hidden="true" />Agregar cuenta</button>
      ) : (
        <div className="cuenta-card form">
          <input type="text" placeholder="Nombre (p. ej. Tarjeta azul)" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre de la cuenta" data-testid="cuenta-nombre" autoFocus />
          <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo de cuenta" data-testid="cuenta-tipo">
            {TIPOS_CUENTA.map((t) => <option key={t} value={t}>{NOMBRE_TIPO[t]}</option>)}
          </select>
          <CampoAdornado pre="$" placeholder={tipo === 'credito' ? 'Lo que debes hoy' : 'Saldo de hoy'} value={saldo} onChange={(e) => setSaldo(e.target.value)} aria-label="Saldo de hoy" data-testid="cuenta-saldo" />
          {tipo === 'credito' && deudas.length > 0 && (
            <select value={deudaId} onChange={(e) => setDeudaId(e.target.value)} aria-label="Deuda de esta tarjeta">
              <option value="">¿Es una de tus deudas? (opcional)</option>
              {deudas.filter((d) => !d.liquidada).map((d) => <option key={d.id} value={d.id}>{d.acreedor}</option>)}
            </select>
          )}
          <div className="row">
            <button className="btn primary sm" onClick={guardar} data-testid="cuenta-guardar">Guardar</button>
            <button className="btn ghost sm" onClick={() => setAbierto(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

function ultimaCuenta(cuentas: Fila<'cuentas'>[]): string {
  const g = localStorage.getItem('finanzasos-ultima-cuenta');
  return cuentas.find((c) => c.id === g)?.id ?? cuentas.find((c) => c.tipo === 'debito' && !c.esColchon && !c.restringida)?.id ?? cuentas[0]?.id ?? '';
}

function Registrar() {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const cuentas = filas.cuentas.filter((c) => !c.archivada);
  const [modo, setModo] = useState<Modo>('gasto');
  const [monto, setMonto] = useState('');
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [cuentaId, setCuentaId] = useState(() => ultimaCuenta(cuentas));
  const [destinoId, setDestinoId] = useState('');
  const [deudaId, setDeudaId] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [comercio, setComercio] = useState('');
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const reglas = useTabla('reglasCategoria').filas ?? [];
  const deudas = filas.deudas.filter((d) => !d.liquidada && d.saldo > 0);

  const cats = filas.categorias.filter((c) => !c.archivada);
  const deTipo = cats.filter((c) => (modo === 'ingreso' ? c.tipo === 'INGRESO' : c.tipo !== 'INGRESO'));
  const frecuentes = categoriasFrecuentes(filas.movimientos.filter((m) => (modo === 'ingreso' ? m.monto > 0 : m.monto < 0)), 6).filter((id) => deTipo.some((c) => c.id === id));
  const atajos = (frecuentes.length >= 4 ? frecuentes : [...new Set([...frecuentes, ...(modo === 'ingreso' ? deTipo.map((c) => c.id) : CATS_INICIALES.map((n) => cats.find((c) => c.nombre === n)?.id).filter((x): x is string => !!x))])]).slice(0, 6);
  const sugerida = comercio.trim() && !categoriaId ? categorizar(comercio, reglas) : null;

  const limpiar = () => {
    setMonto('');
    setCategoriaId(null);
    setComercio('');
    setError(null);
    campo.current?.focus();
  };

  const registrar = async () => {
    const c = leerMonto(monto);
    if (c === null || c <= 0) return setError('Escribe un monto mayor que cero.');
    if (!cuentaId) return setError('Elige la cuenta.');
    localStorage.setItem('finanzasos-ultima-cuenta', cuentaId);
    const cuenta = cuentas.find((x) => x.id === cuentaId)!;
    try {
      if (modo === 'transferencia') {
        if (!destinoId || destinoId === cuentaId) return setError('Elige una cuenta destino distinta.');
        await api.guardarVarios('movimientos', transferencia(cuentaId, destinoId, c, fecha, crypto.randomUUID(), comercio.trim() || undefined).map((m) => ({ fecha, monto: m.monto, cuentaId: m.cuentaId, transferenciaId: m.transferenciaId, comercio: m.comercio, clase: 'transferencia' as const, origen: 'manual' as const, ambito: cuenta.ambito })));
        avisar('ok', `Transferiste ${formatoMXN(c)} a ${cuentas.find((x) => x.id === destinoId)?.nombre}.`);
      } else if (modo === 'pago') {
        const d = deudas.find((x) => x.id === deudaId);
        if (!d) return setError('Elige la deuda que pagaste.');
        const cat = cats.find((x) => x.nombre === 'Pago de deudas');
        const mov = await api.guardar('movimientos', { fecha, monto: -c, cuentaId, categoriaId: cat?.id ?? null, comercio: comercio.trim() || `Pago a ${d.acreedor}`, clase: 'pagoDeuda', deudaId: d.id, ambito: cuenta.ambito, origen: 'manual' });
        await api.guardar('pagosDeuda', { deudaId: d.id, fecha, monto: c, aTiempo: true, movimientoId: mov.id });
        const nuevo = Math.max(0, d.saldo - c);
        await api.guardar('deudas', { id: d.id, saldo: nuevo, fechaSaldo: fecha, ...(nuevo === 0 ? { liquidada: fecha } : {}) });
        avisar('ok', nuevo === 0 ? `¡Liquidaste ${d.acreedor}!` : `Pago registrado. ${d.acreedor} queda en ${formatoMXN(nuevo)}.`);
      } else {
        const cat = categoriaId ?? sugerida;
        await api.guardar('movimientos', { fecha, monto: modo === 'gasto' ? -c : c, cuentaId, categoriaId: cat, comercio: comercio.trim() || null, clase: modo, ambito: cuenta.ambito, origen: 'manual' });
        // Compra con una tarjeta ligada a una deuda: la deuda sube.
        const d = cuenta.tipo === 'credito' && cuenta.deudaId ? filas.deudas.find((x) => x.id === cuenta.deudaId) : null;
        if (d && modo === 'gasto') await api.guardar('deudas', { id: d.id, saldo: d.saldo + c, fechaSaldo: fecha, liquidada: null });
        avisar('ok', `${modo === 'gasto' ? 'Gasto' : 'Ingreso'} de ${formatoMXN(c)} registrado${cat ? ` en ${cats.find((x) => x.id === cat)?.nombre}` : ''}.`);
      }
      limpiar();
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <div className="grid-mov">
      <section className="card captura" aria-labelledby="t-captura">
        <div className="card-head" style={{ marginBottom: 12 }}>
          <h2 id="t-captura">Registro rápido</h2>
          <div className="seg sm" role="group" aria-label="Tipo de movimiento">
            {([['gasto', 'Gasto', ArrowUpRight], ['ingreso', 'Ingreso', ArrowDownLeft], ['transferencia', 'Transferencia', ArrowLeftRight], ['pago', 'Pago a deuda', CreditCard]] as const).map(([id, n, I]) => (
              <button key={id} aria-pressed={modo === id} onClick={() => { setModo(id); setCategoriaId(null); setError(null); }} data-testid={`modo-${id}`}><I size={14} aria-hidden="true" />{n}</button>
            ))}
          </div>
        </div>
        <form
          className="stack"
          style={{ gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void registrar();
          }}
        >
          <div className="budget">
            <CampoAdornado pre="$" className="budget-input" value={monto} onChange={(e) => { setMonto(e.target.value); setError(null); }} placeholder="0" aria-label="Monto" autoFocus data-testid="mov-monto" ref={campo} aria-invalid={!!error} />
          </div>
          {(modo === 'gasto' || modo === 'ingreso') && (
            <div className="cat-chips" role="group" aria-label="Categoría">
              {atajos.map((id) => {
                const c = cats.find((x) => x.id === id)!;
                return (
                  <button type="button" key={id} className="cat-chip" aria-pressed={categoriaId === id || (!categoriaId && sugerida === id)} onClick={() => setCategoriaId(categoriaId === id ? null : id)} data-testid={`cat-${c.nombre}`}>
                    {c.nombre}
                  </button>
                );
              })}
              <select className="cat-mas" value={categoriaId && !atajos.includes(categoriaId) ? categoriaId : ''} onChange={(e) => setCategoriaId(e.target.value || null)} aria-label="Otra categoría" data-testid="mov-categoria">
                <option value="">Otra categoría…</option>
                {deTipo.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
          )}
          <div className="form-grid" style={{ marginTop: 0 }}>
            <label className="field">
              <span className="label">{modo === 'transferencia' ? 'De la cuenta' : modo === 'ingreso' ? 'Entró a' : 'Pagaste con'}</span>
              <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} data-testid="mov-cuenta">
                {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
            {modo === 'transferencia' && (
              <label className="field">
                <span className="label">A la cuenta</span>
                <select value={destinoId} onChange={(e) => setDestinoId(e.target.value)} data-testid="mov-destino">
                  <option value="">Elige…</option>
                  {cuentas.filter((c) => c.id !== cuentaId).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </label>
            )}
            {modo === 'pago' && (
              <label className="field">
                <span className="label">Deuda</span>
                <select value={deudaId} onChange={(e) => setDeudaId(e.target.value)} data-testid="mov-deuda">
                  <option value="">Elige…</option>
                  {deudas.map((d) => <option key={d.id} value={d.id}>{d.acreedor} ({formatoMXN(d.saldo)})</option>)}
                </select>
              </label>
            )}
            <label className="field">
              <span className="label">Fecha</span>
              <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value || hoy())} data-testid="mov-fecha" />
            </label>
            <label className="field">
              <span className="label">{modo === 'ingreso' ? 'De quién (opcional)' : 'Dónde o qué (opcional)'}</span>
              <input type="text" value={comercio} onChange={(e) => setComercio(e.target.value)} placeholder={modo === 'gasto' ? 'Oxxo, súper, gasolina…' : ''} data-testid="mov-comercio" />
            </label>
          </div>
          {sugerida && <p className="small muted"><Wand2 size={13} aria-hidden="true" /> Por tus reglas, lo pongo en <b>{cats.find((c) => c.id === sugerida)?.nombre}</b>.</p>}
          {error && <p className="err" role="alert">{error}</p>}
          <button className="btn primary lg" data-testid="mov-guardar">
            <Plus size={18} aria-hidden="true" />
            {modo === 'gasto' ? 'Registrar gasto' : modo === 'ingreso' ? 'Registrar ingreso' : modo === 'transferencia' ? 'Registrar transferencia' : 'Registrar pago'}
          </button>
          <p className="small faint">Escribe el monto, toca la categoría y presiona Enter.</p>
        </form>
      </section>
      <Lista />
    </div>
  );
}

function Lista() {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const [mes, setMes] = useState(mesDe(hoy()));
  const [cuenta, setCuenta] = useState('');
  const [categoria, setCategoria] = useState('');
  const [busca, setBusca] = useState('');
  const [borrando, setBorrando] = useState<string | null>(null);
  const reglas = useTabla('reglasCategoria').filas ?? [];
  const nombreCuenta = new Map(filas.cuentas.map((c) => [c.id, c.nombre]));
  const cats = filas.categorias.filter((c) => !c.archivada);
  const desde = `${mes}-01`;
  const hasta = `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`;
  const r = resumenPeriodo(filas.movimientos, filas.categorias, desde, hasta);

  const visibles = useMemo(() => {
    const b = busca.trim().toLowerCase();
    const ms = filas.movimientos.filter((m) => m.fecha >= desde && m.fecha <= hasta && (!cuenta || m.cuentaId === cuenta) && (!categoria || (categoria === '_sin' ? !m.categoriaId && !m.transferenciaId : m.categoriaId === categoria)) && (!b || `${m.comercio ?? ''} ${m.nota ?? ''}`.toLowerCase().includes(b)));
    // Una transferencia se muestra una vez (la pata que sale), salvo que filtres por la cuenta que recibe.
    return ms.filter((m) => !m.transferenciaId || m.monto < 0 || cuenta === m.cuentaId).sort((a, b2) => (a.fecha < b2.fecha ? 1 : a.fecha > b2.fecha ? -1 : a.creado < b2.creado ? 1 : -1));
  }, [filas.movimientos, desde, hasta, cuenta, categoria, busca]);
  const porDia = new Map<string, typeof visibles>();
  for (const m of visibles) porDia.set(m.fecha, [...(porDia.get(m.fecha) ?? []), m]);

  const recategorizar = async (m: Fila<'movimientos'>, categoriaId: string) => {
    try {
      await api.guardar('movimientos', { id: m.id, categoriaId: categoriaId || null });
      if (categoriaId && m.comercio) {
        const a = aprenderRegla(m.comercio, categoriaId, reglas);
        if (a.accion !== 'igual') {
          await api.guardar('reglasCategoria', { id: a.regla.id, patron: a.regla.patron, categoriaId: a.regla.categoriaId, prioridad: a.regla.prioridad });
          avisar('info', `Aprendí: "${a.regla.patron}" va en ${cats.find((c) => c.id === categoriaId)?.nombre}.`);
        }
      }
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  const borrar = async (m: Fila<'movimientos'>) => {
    if (borrando !== m.id) return setBorrando(m.id);
    try {
      const patas = m.transferenciaId ? filas.movimientos.filter((x) => x.transferenciaId === m.transferenciaId) : [m];
      for (const p of patas) {
        const pagos = await api.listar('pagosDeuda', { donde: { movimientoId: p.id } });
        for (const pg of pagos) await api.borrar('pagosDeuda', pg.id);
        await api.borrar('movimientos', p.id);
      }
      avisar('ok', m.clase === 'pagoDeuda' ? 'Movimiento borrado. Revisa el saldo de la deuda en el diagnóstico.' : 'Movimiento borrado.');
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setBorrando(null);
    }
  };

  return (
    <section className="card" aria-labelledby="t-lista" data-testid="lista-movimientos">
      <div className="card-head">
        <h2 id="t-lista">Tus movimientos</h2>
        <SelectorMes mes={mes} cambiar={setMes} max={mesDe(hoy())} />
      </div>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div className="stat"><div className="label">Entró</div><div className="value ok-ink" data-testid="mes-ingresos">{formatoMXN(r.ingresos)}</div></div>
        <div className="stat"><div className="label">Salió</div><div className="value" data-testid="mes-gastos">{formatoMXN(r.gastos)}</div></div>
        <div className="stat"><div className="label">Te queda</div><div className={`value${r.neto < 0 ? ' crit-ink' : ''}`} data-testid="mes-neto">{formatoMXN(r.neto)}</div><div className="foot">sin contar transferencias</div></div>
      </div>
      <div className="filtros">
        <ListFilter size={16} aria-hidden="true" className="faint" />
        <select value={cuenta} onChange={(e) => setCuenta(e.target.value)} aria-label="Filtrar por cuenta">
          <option value="">Todas las cuentas</option>
          {filas.cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoría" data-testid="filtro-categoria">
          <option value="">Todas las categorías</option>
          <option value="_sin">Sin categoría ({r.sinCategoria})</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <div className="adorn has-pre" style={{ flex: '1 1 160px' }}>
          <Search size={15} className="pre" aria-hidden="true" />
          <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar" />
        </div>
      </div>
      {visibles.length === 0 ? (
        <p className="muted" style={{ padding: '18px 0' }}>No hay movimientos con estos filtros.</p>
      ) : (
        <div className="mov-dias">
          {[...porDia.entries()].map(([dia, ms]) => (
            <div key={dia}>
              <div className="mov-dia micro faint">{formatoFecha(dia)}</div>
              <ul className="mov-lista">
                {ms.map((m) => {
                  const otra = m.transferenciaId ? filas.movimientos.find((x) => x.transferenciaId === m.transferenciaId && x.id !== m.id) : null;
                  return (
                    <li key={m.id} className="mov" data-testid="movimiento">
                      <span className={`icon-badge ${m.transferenciaId ? '' : m.monto > 0 ? 'ok' : 'brand'}`} style={{ width: 32, height: 32 }}>
                        {m.transferenciaId ? <ArrowLeftRight size={15} aria-hidden="true" /> : m.monto > 0 ? <ArrowDownLeft size={15} aria-hidden="true" /> : <ArrowUpRight size={15} aria-hidden="true" />}
                      </span>
                      <div className="mov-txt">
                        <b>{m.transferenciaId ? `Transferencia a ${otra ? nombreCuenta.get(otra.cuentaId) : '—'}` : m.comercio || (m.monto > 0 ? 'Ingreso' : 'Gasto')}</b>
                        <span className="small faint">{nombreCuenta.get(m.cuentaId)}{m.origen === 'importado' ? ' · importado' : ''}{m.clase === 'pagoDeuda' ? ' · pago a deuda' : ''}</span>
                      </div>
                      {!m.transferenciaId && (
                        <select className="mov-cat" value={m.categoriaId ?? ''} onChange={(e) => recategorizar(m, e.target.value)} aria-label="Categoría" data-testid="mov-recategorizar">
                          <option value="">Sin categoría</option>
                          {cats.filter((c) => (m.monto > 0 ? c.tipo === 'INGRESO' : c.tipo !== 'INGRESO')).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                        </select>
                      )}
                      <span className={`display num mov-monto${m.monto > 0 && !m.transferenciaId ? ' ok-ink' : ''}`}>{m.transferenciaId ? formatoMXN(Math.abs(m.monto)) : `${m.monto > 0 ? '+' : '−'}${formatoMXN(Math.abs(m.monto))}`}</span>
                      <button className={`btn ${borrando === m.id ? 'danger' : 'ghost'} sm icon`} onClick={() => borrar(m)} onBlur={() => setBorrando(null)} aria-label={borrando === m.id ? 'Confirmar borrar' : 'Borrar movimiento'} title={borrando === m.id ? 'Toca otra vez para borrar' : 'Borrar'}>
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const FORMATOS: { id: FormatoFecha; n: string }[] = [
  { id: 'DMY', n: 'Día/mes/año' },
  { id: 'MDY', n: 'Mes/día/año' },
  { id: 'YMD', n: 'Año-mes-día' },
];

function Importar() {
  const { filas } = useDiagnostico();
  const avisar = useAvisar();
  const mapeos = useTabla('mapeosImportacion').filas ?? [];
  const reglas = useTabla('reglasCategoria').filas ?? [];
  const cuentas = filas.cuentas.filter((c) => !c.archivada);
  const [cuentaId, setCuentaId] = useState(() => ultimaCuenta(cuentas));
  const [archivo, setArchivo] = useState<{ nombre: string; filas: string[][] } | null>(null);
  const [mapeo, setMapeo] = useState<Mapeo | null>(null);
  const [banco, setBanco] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cuenta = cuentas.find((c) => c.id === cuentaId);

  const abrir = async () => {
    try {
      const a = await abrirArchivo(['csv', 'txt'], 'Estado de cuenta (CSV)');
      if (!a) return;
      const texto = new TextDecoder('utf-8').decode(a.bytes);
      const f = parsearCsv(texto.includes('�') ? new TextDecoder('windows-1252').decode(a.bytes) : texto);
      if (f.length < 2) throw new Error('El archivo no tiene renglones para importar.');
      const nombreBanco = cuenta?.institucion ?? cuenta?.nombre ?? '';
      const guardado = mapeos.find((m) => m.banco === nombreBanco && f[0].includes(String(m.columnas.fecha)) && f[0].includes(String(m.columnas.descripcion)));
      setBanco(nombreBanco);
      setArchivo({ nombre: a.nombre, filas: f });
      setMapeo(guardado ? (guardado.columnas as unknown as Mapeo) : sugerirMapeo(f[0], f.slice(1, 20)));
      if (guardado) avisar('info', `Usé las columnas que guardaste para ${nombreBanco}.`);
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };

  const enc = archivo?.filas[0] ?? [];
  const conv = archivo && mapeo && cuenta ? convertirFilas(enc, archivo.filas.slice(1), mapeo, cuenta.id) : null;
  const huellas = new Set(filas.movimientos.map((m) => m.huella).filter(Boolean));
  const nuevos = conv?.movimientos.filter((m) => !huellas.has(m.huella)) ?? [];
  const duplicados = (conv?.movimientos.length ?? 0) - nuevos.length;
  const cats = new Map(filas.categorias.map((c) => [c.id, c.nombre]));

  const importar = async () => {
    if (!conv || !cuenta || !mapeo) return;
    setOcupado(true);
    try {
      const movs: NuevaFila<'movimientos'>[] = nuevos.map((m) => ({ fecha: m.fecha, monto: m.monto, cuentaId: cuenta.id, comercio: m.comercio, categoriaId: categorizar(m.comercio, reglas), origen: 'importado', huella: m.huella, clase: m.monto < 0 ? 'gasto' : 'ingreso', ambito: cuenta.ambito }));
      if (movs.length) await api.guardarVarios('movimientos', movs);
      const nombre = banco.trim() || cuenta.nombre;
      const previo = mapeos.find((m) => m.banco === nombre);
      await api.guardar('mapeosImportacion', { id: previo?.id, banco: nombre, columnas: mapeo as unknown as Record<string, string> });
      avisar('ok', `Importaste ${movs.length} movimientos${duplicados ? ` (${duplicados} ya estaban y se omitieron)` : ''}.`);
      setArchivo(null);
      setMapeo(null);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };

  const sel = (k: 'fecha' | 'descripcion' | 'monto' | 'cargo' | 'abono', opcional = false) => (
    <select value={(mapeo?.[k] as string) ?? ''} onChange={(e) => setMapeo((m) => (m ? { ...m, [k]: e.target.value || null } : m))} data-testid={`map-${k}`}>
      {opcional && <option value="">—</option>}
      {enc.map((h) => <option key={h} value={h}>{h}</option>)}
    </select>
  );

  return (
    <section className="card" aria-labelledby="t-importar">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge brand"><FileUp size={18} aria-hidden="true" /></span>
          <div><h2 id="t-importar">Importar estado de cuenta</h2><p className="desc">Descarga los movimientos de tu banca en línea como CSV. Se leen aquí mismo; nada se sube a internet.</p></div>
        </div>
      </div>
      {!archivo ? (
        <div className="stack" style={{ gap: 12 }}>
          <label className="field" style={{ maxWidth: 320 }}>
            <span className="label">¿A qué cuenta pertenece?</span>
            <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} data-testid="imp-cuenta">
              {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </label>
          <button className="dropzone" onClick={abrir} data-testid="imp-abrir"><Upload size={22} aria-hidden="true" /><b>Elegir archivo CSV</b><span className="small">Coma, punto y coma o tabulador</span></button>
          <p className="small muted">¿Tu banco te da Excel (.xlsx)? Ábrelo en Excel o Numbers y usa <b>Archivo → Guardar como → CSV</b>. Si ya importaste ese periodo, los movimientos repetidos se detectan y no se duplican.</p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 14 }}>
          <p className="small"><b>{archivo.nombre}</b> · {archivo.filas.length - 1} renglones · cuenta {cuenta?.nombre}</p>
          <div className="form-grid">
            <label className="field"><span className="label">Fecha</span>{sel('fecha')}</label>
            <label className="field"><span className="label">Descripción</span>{sel('descripcion')}</label>
            <label className="field">
              <span className="label">Formato de fecha</span>
              <select value={mapeo?.formatoFecha} onChange={(e) => setMapeo((m) => (m ? { ...m, formatoFecha: e.target.value as FormatoFecha } : m))}>
                {FORMATOS.map((f) => <option key={f.id} value={f.id}>{f.n}</option>)}
              </select>
            </label>
            {mapeo?.cargo || mapeo?.abono ? (
              <>
                <label className="field"><span className="label">Cargos (salidas)</span>{sel('cargo', true)}</label>
                <label className="field"><span className="label">Abonos (entradas)</span>{sel('abono', true)}</label>
              </>
            ) : (
              <label className="field"><span className="label">Monto</span>{sel('monto')}</label>
            )}
            <label className="field"><span className="label">Nombre del banco (para recordar las columnas)</span><input type="text" value={banco} onChange={(e) => setBanco(e.target.value)} /></label>
          </div>
          <div className="row">
            <button className="btn ghost sm" onClick={() => setMapeo((m) => (m ? (m.cargo || m.abono ? { ...m, cargo: null, abono: null, monto: enc[2] ?? enc[0] } : { ...m, monto: null, cargo: enc[2] ?? enc[0], abono: enc[3] ?? enc[0] }) : m))}>
              {mapeo?.cargo || mapeo?.abono ? 'Usar una sola columna de monto' : 'Usar columnas de cargo y abono'}
            </button>
            <Interruptor activo={!!mapeo?.invertirSigno} cambiar={(b) => setMapeo((m) => (m ? { ...m, invertirSigno: b } : m))} texto="Los gastos vienen en positivo (tarjeta de crédito)" />
          </div>
          {conv && (
            <>
              <div className="table-wrap">
                <table data-testid="imp-vista">
                  <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th className="r">Monto</th><th /></tr></thead>
                  <tbody>
                    {conv.movimientos.slice(0, 8).map((m) => (
                      <tr key={m.huella}>
                        <td>{formatoFecha(m.fecha)}</td>
                        <td>{m.comercio}</td>
                        <td className="small muted">{cats.get(categorizar(m.comercio, reglas) ?? '') ?? 'Sin categoría'}</td>
                        <td className="r num">{formatoMXN(m.monto)}</td>
                        <td>{huellas.has(m.huella) && <span className="chip warn">Ya importado</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {conv.errores.length > 0 && <p className="small muted">{conv.errores.length} renglones no se pudieron leer (p. ej. fila {conv.errores[0].fila}: {conv.errores[0].motivo}). Revisa el formato de fecha o las columnas.</p>}
              <div className="row">
                <button className="btn primary" disabled={!nuevos.length || ocupado} onClick={importar} data-testid="imp-confirmar">
                  <Upload size={16} aria-hidden="true" />Importar {nuevos.length} movimientos
                </button>
                {duplicados > 0 && <span className="small faint">{duplicados} ya estaban y se omiten.</span>}
                <button className="btn ghost" onClick={() => { setArchivo(null); setMapeo(null); }}>Cancelar</button>
              </div>
              <p className="small faint">Los movimientos anteriores al saldo que capturaste no cambian ese saldo: solo alimentan tus reportes, fugas y recurrentes.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Reglas() {
  const { filas } = useDiagnostico();
  const reglas = useTabla('reglasCategoria').filas ?? [];
  const avisar = useAvisar();
  const [patron, setPatron] = useState('');
  const [cat, setCat] = useState('');
  const cats = filas.categorias.filter((c) => !c.archivada);
  const agregar = async () => {
    if (!patron.trim() || !cat) return;
    try {
      await api.guardar('reglasCategoria', { patron: patron.trim().toLowerCase(), categoriaId: cat, prioridad: 2 });
      setPatron('');
      avisar('ok', 'Regla agregada.');
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <section className="card" aria-labelledby="t-reglas">
      <div className="card-head">
        <div><h2 id="t-reglas">Reglas de categoría</h2><p className="desc">Cuando corriges la categoría de un movimiento, la app aprende el comercio. Las reglas se aplican al registrar e importar.</p></div>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <input type="text" value={patron} onChange={(e) => setPatron(e.target.value)} placeholder="Si dice… (p. ej. oxxo)" aria-label="Texto del comercio" style={{ maxWidth: 240 }} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoría" style={{ maxWidth: 260 }}>
          <option value="">va en…</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <button className="btn" onClick={agregar}><Plus size={16} aria-hidden="true" />Agregar</button>
      </div>
      {reglas.length === 0 ? (
        <p className="muted">Aún no hay reglas. Corrige la categoría de un movimiento y aparecerá aquí.</p>
      ) : (
        <ul className="mov-lista" data-testid="reglas">
          {reglas.map((r) => (
            <li key={r.id} className="mov">
              <Wand2 size={16} aria-hidden="true" className="faint" />
              <div className="mov-txt"><b>“{r.patron}”</b><span className="small faint">{r.prioridad >= 2 ? 'Escrita por ti' : 'Aprendida'}</span></div>
              <span className="chip">{cats.find((c) => c.id === r.categoriaId)?.nombre ?? '—'}</span>
              <button className="btn ghost sm icon" aria-label="Borrar regla" onClick={() => api.borrar('reglasCategoria', r.id).catch((e) => avisar('error', mensajeError(e)))}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
