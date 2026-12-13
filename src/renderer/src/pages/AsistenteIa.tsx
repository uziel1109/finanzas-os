// Asistente con IA (opcional, apagado por defecto). Usa TU clave de Anthropic, guardada cifrada en este dispositivo.
// Antes de enviar, siempre ves exactamente lo que sale. Por defecto solo cifras agregadas y redondeadas.
import { useEffect, useState } from 'react';
import { Eye, KeyRound, Send, ShieldCheck, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import { ETAPAS } from '@shared/etapas';
import { NOMBRE_GRUPO } from '@shared/diagnostico';
import { armarPeticion, armarResumen, MODELO_IA, type PeticionIa } from '@shared/ia/resumen';
import { gastadoPorCategoria } from '@shared/revision';
import { sumar } from '@shared/dinero';
import { hoy, mesDe } from '@shared/fechas';
import type { Ir } from '../App';
import { api, mensajeError } from '../api';
import { useDatos, useTabla } from '../datos';
import { useDiagnostico } from '../diagnostico/contexto';
import { useAvisar } from '../components/Toasts';
import { Interruptor } from '../components/Campos';
import { Encabezado, PideDiagnostico } from '../components/Comun';

const SUGERENCIAS = ['¿Qué deuda me conviene pagar primero y por qué?', '¿Cómo puedo bajar mis gastos sin sufrir?', '¿Mi fondo de emergencia es suficiente?', 'Explícame mi semáforo financiero en palabras sencillas.'];

export function AsistenteIa({ ir }: { ir: Ir }) {
  const { perfil } = useDatos();
  const [estado, setEstado] = useState<{ configurada: boolean; cifradoDisponible: boolean } | null>(null);
  const recargar = () => api.ia.estado().then(setEstado, () => setEstado({ configurada: false, cifradoDisponible: false }));
  useEffect(() => void recargar(), []);
  const cab = <Encabezado icono={Sparkles} grupo="Herramientas" titulo="Asistente con IA" sub="Opcional. Pregunta sobre tus finanzas en lenguaje normal. Es la única función de la app que usa internet, y solo cuando tú envías." />;
  if (!perfil.diagnosticoCompleto) return <div className="page">{cab}<PideDiagnostico ir={ir} texto="El asistente responde con el resumen de tu diagnóstico." /></div>;
  if (!estado) return <div className="page">{cab}</div>;
  return <div className="page">{cab}{estado.configurada ? <Conversar alBorrar={recargar} /> : <Configurar estado={estado} alGuardar={recargar} />}</div>;
}

function Configurar({ estado, alGuardar }: { estado: { cifradoDisponible: boolean }; alGuardar: () => void }) {
  const avisar = useAvisar();
  const [clave, setClave] = useState('');
  const [acepto, setAcepto] = useState(false);
  const guardar = async () => {
    try {
      await api.ia.guardarClave(clave);
      setClave('');
      avisar('ok', 'Clave guardada cifrada en este dispositivo.');
      alGuardar();
    } catch (e) {
      avisar('error', mensajeError(e));
    }
  };
  return (
    <section className="card" aria-labelledby="t-config-ia" data-testid="ia-configurar">
      <div className="card-head"><div className="card-title"><span className="icon-badge brand"><KeyRound size={18} aria-hidden="true" /></span><div><h2 id="t-config-ia">Activa el asistente con tu clave</h2><p className="desc">Funciona con la API de Anthropic (Claude). El costo de cada pregunta se cobra a tu cuenta de Anthropic.</p></div></div></div>
      <ul className="checklist">
        <li><span className="check-ico" aria-hidden="true"><ShieldCheck size={13} /></span><span>Tu clave se guarda <b>cifrada en este dispositivo</b> (llavero del sistema en escritorio; llave no exportable del navegador en la web). No va en tus respaldos ni regresa a la pantalla.</span></li>
        <li><span className="check-ico" aria-hidden="true"><Eye size={13} /></span><span>Antes de cada envío ves <b>exactamente</b> lo que sale. Por defecto: cifras agregadas y redondeadas, sin nombres de bancos, comercios ni movimientos.</span></li>
        <li><span className="check-ico" aria-hidden="true"><TriangleAlert size={13} /></span><span>Lo que envías lo procesa Anthropic según sus términos. Si prefieres que nada salga de tu dispositivo, no lo actives: el resto de la app funciona igual.</span></li>
      </ul>
      {!estado.cifradoDisponible && <div className="notice warn" style={{ marginTop: 12 }}><TriangleAlert size={18} aria-hidden="true" color="var(--warn-ink)" /><p className="small">Este equipo no tiene un llavero seguro disponible: no se puede guardar la clave cifrada.</p></div>}
      <div className="stack" style={{ gap: 10, marginTop: 14, maxWidth: 520 }}>
        <label className="field">
          <span className="label">Clave de la API de Anthropic</span>
          <input type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="sk-ant-…" data-testid="ia-clave" />
          <span className="hint">Créala en console.anthropic.com → API Keys. Puedes revocarla ahí cuando quieras.</span>
        </label>
        <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} data-testid="ia-acepto" />Entiendo que mis preguntas y el resumen que apruebe se envían a Anthropic.</label>
        <button className="btn primary" disabled={!acepto || !clave.trim() || !estado.cifradoDisponible} onClick={guardar} data-testid="ia-guardar-clave"><KeyRound size={16} aria-hidden="true" />Guardar clave y activar</button>
      </div>
    </section>
  );
}

function Conversar({ alBorrar }: { alBorrar: () => void }) {
  const { dx, filas } = useDiagnostico();
  const objetivos = useTabla('objetivos').filas ?? [];
  const inversiones = useTabla('inversiones').filas ?? [];
  const avisar = useAvisar();
  const [pregunta, setPregunta] = useState('');
  const [detalle, setDetalle] = useState(false);
  const [vista, setVista] = useState<PeticionIa | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [respuestas, setRespuestas] = useState<{ pregunta: string; texto: string; respaldo: boolean }[]>([]);

  const preparar = () => {
    if (!pregunta.trim()) return;
    const gastos = gastadoPorCategoria(filas.movimientos, filas.categorias, mesDe(hoy()));
    const nombre = new Map(filas.categorias.map((c) => [c.id, c.nombre]));
    const resumen = armarResumen(
      {
        etapa: dx.etapa.etapa,
        nombreEtapa: ETAPAS[dx.etapa.etapa].nombre,
        ingresoMensual: dx.ingresoNeto,
        prestaciones: dx.prestaciones,
        gastos: { fijos: dx.gastos.fijos, necesarios: dx.gastos.necesarios, deseos: dx.gastos.deseos, deudas: dx.gastos.deudas },
        superavit: dx.superavit,
        esenciales: dx.esenciales,
        fondoLiquido: dx.fondoLiquido,
        deudas: dx.deudas.map((d) => ({ acreedor: d.acreedor, tipo: d.tipo, saldo: d.saldo, costoAnual: d.costo, clase: d.clase, pagoMensual: d.pagoMensual })),
        indicadores: dx.indicadores.map((i) => ({ nombre: i.nombre, estado: i.estado, valor: i.valor })),
        gastoMesPorCategoria: [...gastos.entries()].filter(([id]) => id).map(([id, monto]) => ({ categoria: nombre.get(id) ?? '—', monto })),
        invertido: sumar(inversiones.filter((i) => i.activo).map((i) => i.valorActual)),
        objetivos: objetivos.filter((o) => o.activo).map((o) => ({ nombre: o.nombre, meta: o.montoObjetivo, aportado: o.aportado })),
      },
      detalle,
    );
    setVista(armarPeticion(pregunta, resumen));
  };

  const enviar = async () => {
    if (!vista) return;
    setEnviando(true);
    try {
      const r = await api.ia.preguntar(vista);
      setRespuestas((x) => [{ pregunta: pregunta.trim(), texto: r.texto, respaldo: r.respaldo }, ...x]);
      setPregunta('');
      setVista(null);
    } catch (e) {
      avisar('error', mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  const borrarClave = async () => {
    await api.ia.borrarClave();
    avisar('ok', 'Clave borrada de este dispositivo.');
    alBorrar();
  };

  return (
    <>
      <section className="card" aria-labelledby="t-preg">
        <div className="card-head">
          <h2 id="t-preg" style={{ fontSize: 17 }}>Tu pregunta</h2>
          <button className="btn ghost sm" onClick={borrarClave} data-testid="ia-borrar-clave"><Trash2 size={14} aria-hidden="true" />Borrar clave</button>
        </div>
        <textarea className="input area" rows={3} value={pregunta} onChange={(e) => { setPregunta(e.target.value); setVista(null); }} placeholder="Escribe tu pregunta…" maxLength={2000} data-testid="ia-pregunta" />
        <div className="cat-chips" style={{ marginTop: 10 }}>
          {SUGERENCIAS.map((s) => <button key={s} type="button" className="cat-chip" onClick={() => { setPregunta(s); setVista(null); }}>{s}</button>)}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <Interruptor activo={detalle} cambiar={(b) => { setDetalle(b); setVista(null); }} texto="Incluir detalle (nombres de acreedores, categorías y metas)" />
          <button className="btn primary" disabled={!pregunta.trim()} onClick={preparar} data-testid="ia-revisar"><Eye size={16} aria-hidden="true" />Revisar lo que se enviará</button>
        </div>
        {vista && (
          <div className="card-inset" style={{ marginTop: 14 }} data-testid="ia-vista-previa">
            <p className="small"><b>Esto sale hacia api.anthropic.com</b> (modelo {MODELO_IA}). Nada más.</p>
            <details className="tool"><summary>Instrucciones del asistente</summary><div className="tool-body"><pre className="guion">{vista.sistema}</pre></div></details>
            <pre className="guion" style={{ marginTop: 10, maxHeight: 320, overflow: 'auto' }}>{vista.mensaje}</pre>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" onClick={enviar} disabled={enviando} data-testid="ia-enviar"><Send size={16} aria-hidden="true" />{enviando ? 'Pensando…' : 'Enviar'}</button>
              <button className="btn ghost" onClick={() => setVista(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </section>
      {respuestas.map((r, i) => (
        <section key={i} className="card" aria-label={`Respuesta: ${r.pregunta}`}>
          <p className="small faint">Preguntaste: {r.pregunta}</p>
          <div className="respuesta-ia">{r.texto.split('\n').map((l, k) => (l.trim() ? <p key={k}>{l}</p> : <br key={k} />))}</div>
          <p className="small faint" style={{ marginTop: 10 }}>Respuesta generada por IA{r.respaldo ? ' (con modelo de respaldo)' : ''}: revisa los números con tu diagnóstico. La app propone, tú decides.</p>
        </section>
      ))}
      <p className="small faint">{NOMBRE_GRUPO.fijos}, variables y deudas se envían como totales del mes. Las preguntas no se guardan.</p>
    </>
  );
}
