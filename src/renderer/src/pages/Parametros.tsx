import { Info } from 'lucide-react';
import { formatoMXN } from '@shared/dinero';
import { hoy } from '@shared/fechas';
import { IDS_PARAMETROS, parametrosIniciales, revisarParametros, type DefinicionParametro, type GrupoParametro, type ParametroId } from '@shared/parametros';
import { Estado } from '../components/Estado';

const GRUPOS: { id: GrupoParametro; nombre: string }[] = [
  { id: 'mercado', nombre: 'Mercado' },
  { id: 'fiscal', nombre: 'Fiscales' },
  { id: 'indicadores', nombre: 'Semáforo de indicadores' },
  { id: 'deudas', nombre: 'Deudas' },
  { id: 'nivelSano', nombre: 'Nivel sano de deuda' },
  { id: 'fondo', nombre: 'Colchón y fondo de emergencia' },
  { id: 'avisos', nombre: 'Avisos' },
];

function formatoValor(d: DefinicionParametro): string {
  switch (d.tipo) {
    case 'fraccion':
      return `${(d.valor * 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })} %`;
    case 'centavos':
      return formatoMXN(d.valor);
    case 'meses':
      return `${d.valor} ${d.valor === 1 ? 'mes' : 'meses'}`;
    case 'dias':
      return `${d.valor} días`;
    default:
      return String(d.valor);
  }
}

export function ParametrosPage() {
  const params = parametrosIniciales();
  const avisos = new Map(revisarParametros(params, hoy()).map((a) => [a.id, a]));

  const estado = (id: ParametroId) => {
    const a = avisos.get(id);
    if (a?.motivo === 'porConfirmar') return <Estado nivel="serious" texto="Por confirmar" />;
    if (a?.motivo === 'sinFecha') return <Estado nivel="warn" texto="Sin fecha" />;
    if (a?.motivo === 'vencido') return <Estado nivel="warn" texto={`Hace ${a.dias} días`} />;
    return params[id].caduca ? <Estado nivel="ok" texto="Al día" /> : <Estado nivel="none" texto="Regla" />;
  };

  return (
    <div className="page">
      <header>
        <p className="kick">Nada fijo en el código</p>
        <h1>Parámetros</h1>
        <p className="lead">Umbrales, tasas e impuestos que usa el motor. Cada uno tiene fuente y fecha. Los datos de mercado y fiscales avisan cuando llevan más de 60 días sin actualizarse.</p>
      </header>
      <div className="notice">
        <Info size={18} aria-hidden="true" />
        <p className="small">Los valores de mercado y fiscales son <b>propuestas por confirmar</b>: no tengo acceso a Banxico ni a INEGI desde aquí. Se podrán editar en esta pantalla cuando esté lista la base de datos local.</p>
      </div>
      {GRUPOS.map((g) => {
        const ids = IDS_PARAMETROS.filter((id) => params[id].grupo === g.id);
        return (
          <section key={g.id} className="card" aria-labelledby={`g-${g.id}`}>
            <h2 id={`g-${g.id}`}>{g.nombre}</h2>
            <div className="table-wrap">
              <table data-testid={`param-${g.id}`}>
                <thead>
                  <tr><th>Parámetro</th><th className="r">Valor</th><th>Fuente</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  {ids.map((id) => (
                    <tr key={id}>
                      <td>{params[id].nombre}{params[id].nota && <div className="small muted">{params[id].nota}</div>}</td>
                      <td className="r num" style={{ whiteSpace: 'nowrap' }}>{formatoValor(params[id])}</td>
                      <td className="small muted">{params[id].fuente}</td>
                      <td>{estado(id)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
