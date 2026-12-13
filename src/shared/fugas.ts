// Detector de fugas: "dinero recuperable". Mira tus gastos de los últimos 90 días y encuentra gustos que se
// pueden recortar, gastos hormiga, intereses y comisiones evitables, suscripciones y cobros dobles.
// Después arma un plan de recorte (las 3 fugas que más liberan) y cuenta tu racha de semanas cumpliéndolo.
import { sumar, type Centavos } from './dinero';
import { sumarDias, type Dia, type Mes } from './fechas';
import { esTransferencia, type CategoriaM, type MovimientoM } from './movimientos';
import type { Duplicado, Recurrente } from './recurrentes';
import type { Valores } from './parametros';

export type TipoFuga = 'gusto' | 'hormiga' | 'comisiones' | 'suscripcion' | 'duplicado';

export interface Fuga {
  id: string;
  tipo: TipoFuga;
  titulo: string;
  detalle: string;
  /** Lo que gastas al mes en esto (promedio de la ventana). */
  mensual: Centavos;
  /** Lo que podrías recuperar al mes (0 si es una decisión tuya o un cobro de una sola vez). */
  recuperable: Centavos;
  /** Cobro de una sola vez (p. ej. un cargo doble que puedes reclamar). */
  unaVez?: Centavos;
  categoriaId: string | null;
  etiqueta: 'CALCULO' | 'ESTIMACION';
}

export interface ResultadoFugas {
  fugas: Fuga[];
  recuperableMensual: Centavos;
  recuperableAnual: Centavos;
  reclamable: Centavos;
  dias: number;
  /** Hay menos de 30 días de datos: el resultado es preliminar. */
  preliminar: boolean;
}

const mxn = (c: Centavos) => `$${Math.round(c / 100).toLocaleString('es-MX')}`;
const COMISIONES = /intereses|comisi/i;

export interface EntradaFugas {
  movs: readonly MovimientoM[];
  categorias: readonly CategoriaM[];
  hoy: Dia;
  v: Valores;
  recurrentes?: readonly Recurrente[];
  duplicados?: readonly Duplicado[];
  dias?: number;
}

/** Es un gasto hormiga: pequeño y de gusto (o sin categoría). */
export function esHormiga(m: MovimientoM, tipo: string | undefined, maximo: Centavos): boolean {
  return m.monto < 0 && -m.monto <= maximo && (tipo === 'DESEO' || tipo === undefined);
}

export function detectarFugas(e: EntradaFugas): ResultadoFugas {
  const dias = e.dias ?? 90;
  const desde = sumarDias(e.hoy, -(dias - 1));
  const enVentana = e.movs.filter((m) => m.fecha >= desde && m.fecha <= e.hoy && m.monto < 0 && !esTransferencia(m) && (m.ambito ?? 'personal') === 'personal');
  // Días con datos reales: desde el primer movimiento de la ventana.
  const primera = enVentana.reduce<Dia | null>((a, m) => (!a || m.fecha < a ? m.fecha : a), null);
  const diasDatos = primera ? Math.max(1, Math.min(dias, Math.round((Date.parse(e.hoy) - Date.parse(primera)) / 86_400_000) + 1)) : 0;
  const alMes = (total: Centavos) => (diasDatos ? Math.round((total * 30) / Math.max(diasDatos, 30)) : 0);
  const cat = new Map(e.categorias.map((c) => [c.id, c]));
  const recorte = e.v.hallazgo_recorte_deseos;
  const fugas: Fuga[] = [];

  // Gastos hormiga: compras chicas de gusto o sin categoría.
  const hormiga = enVentana.filter((m) => esHormiga(m, m.categoriaId ? cat.get(m.categoriaId)?.tipo : undefined, e.v.fuga_hormiga_max));
  // Solo cuentan como hormiga si son varias; si no, siguen sumando en su categoría de gusto.
  const enHormiga = new Set(hormiga.length >= 4 ? hormiga : []);
  if (hormiga.length >= 4) {
    const mensual = alMes(sumar(hormiga.map((m) => -m.monto)));
    fugas.push({
      id: 'hormiga',
      tipo: 'hormiga',
      titulo: `Gastos hormiga: ${mxn(mensual)} al mes`,
      detalle: `${hormiga.length} compras de menos de ${mxn(e.v.fuga_hormiga_max)} en ${diasDatos} días. Uno por uno no se notan; juntos sí. Recortar ${Math.round(recorte * 100)} % libera ${mxn(Math.round(mensual * recorte))} al mes.`,
      mensual,
      recuperable: Math.round(mensual * recorte),
      categoriaId: null,
      etiqueta: 'ESTIMACION',
    });
  }

  // Gustos por categoría (sin contar lo que ya entró como hormiga).
  const porCat = new Map<string, Centavos>();
  for (const m of enVentana) {
    if (enHormiga.has(m) || !m.categoriaId) continue;
    const c = cat.get(m.categoriaId);
    if (c?.tipo !== 'DESEO') continue;
    porCat.set(c.id, (porCat.get(c.id) ?? 0) - m.monto);
  }
  for (const [id, total] of porCat) {
    const mensual = alMes(total);
    if (mensual < 20_000) continue;
    fugas.push({
      id: `gusto-${id}`,
      tipo: 'gusto',
      titulo: `${cat.get(id)!.nombre}: ${mxn(mensual)} al mes`,
      detalle: `Bajarlo ${Math.round(recorte * 100)} % (a ${mxn(mensual - Math.round(mensual * recorte))}) libera ${mxn(Math.round(mensual * recorte))} al mes sin dejarlo del todo.`,
      mensual,
      recuperable: Math.round(mensual * recorte),
      categoriaId: id,
      etiqueta: 'ESTIMACION',
    });
  }

  // Intereses y comisiones: casi siempre se pueden evitar (pagar a tiempo, pagar completo, cambiar de cuenta).
  const comisiones = enVentana.filter((m) => m.clase === 'comision' || (m.categoriaId && COMISIONES.test(cat.get(m.categoriaId)?.nombre ?? '')));
  if (comisiones.length) {
    const mensual = alMes(sumar(comisiones.map((m) => -m.monto)));
    if (mensual > 0) {
      fugas.push({
        id: 'comisiones',
        tipo: 'comisiones',
        titulo: `Intereses y comisiones: ${mxn(mensual)} al mes`,
        detalle: 'Pagar antes de la fecha límite, pagar el total de la tarjeta y usar cuentas sin comisiones los elimina. Es dinero que no te da nada a cambio.',
        mensual,
        recuperable: mensual,
        categoriaId: comisiones.find((m) => m.categoriaId)?.categoriaId ?? null,
        etiqueta: 'ESTIMACION',
      });
    }
  }

  // Suscripciones detectadas: la decisión es tuya; se listan con su costo al año.
  for (const r of e.recurrentes ?? []) {
    if (!r.esSuscripcion || !r.vigente) continue;
    fugas.push({
      id: `sus-${r.clave}`,
      tipo: 'suscripcion',
      titulo: `${r.nombre}: ${mxn(r.mensual)} al mes`,
      detalle: `Se cobra ${r.frecuencia === 'mensual' ? 'cada mes' : r.frecuencia} (${mxn(r.mensual * 12)} al año). ¿La usaste este mes? Si no, cancélala o rótala con otra.`,
      mensual: r.mensual,
      recuperable: 0,
      categoriaId: r.categoriaId,
      etiqueta: 'CALCULO',
    });
  }

  // Cobros dobles: se reclaman al banco.
  for (const d of e.duplicados ?? []) {
    fugas.push({
      id: `dup-${d.a.id ?? d.a.fecha}-${d.b.id ?? d.b.fecha}`,
      tipo: 'duplicado',
      titulo: `¿Cobro doble? ${d.a.comercio}: ${mxn(d.monto)}`,
      detalle: `Aparece dos veces (${d.a.fecha} y ${d.b.fecha}). Si no hiciste dos compras, reclámalo en tu banco: tienes derecho a aclaración.`,
      mensual: 0,
      recuperable: 0,
      unaVez: d.monto,
      categoriaId: d.a.categoriaId ?? null,
      etiqueta: 'CALCULO',
    });
  }

  fugas.sort((a, b) => b.recuperable - a.recuperable || (b.unaVez ?? 0) - (a.unaVez ?? 0) || b.mensual - a.mensual);
  const recuperableMensual = sumar(fugas.map((f) => f.recuperable));
  return { fugas, recuperableMensual, recuperableAnual: recuperableMensual * 12, reclamable: sumar(fugas.map((f) => f.unaVez ?? 0)), dias: diasDatos, preliminar: diasDatos < 30 };
}

/** Las fugas que más liberan (hasta 3), para el plan de recorte. */
export function planRecorte(r: ResultadoFugas, n = 3): Fuga[] {
  return r.fugas.filter((f) => f.recuperable > 0).slice(0, n);
}

export interface RecorteActivo {
  origen: string | null;
  categoriaId: string | null;
  limiteMensual: Centavos;
  desde: Mes;
}

/** Lunes de la semana de un día. */
export function inicioSemana(d: Dia): Dia {
  const f = new Date(`${d}T12:00:00`);
  const dow = (f.getDay() + 6) % 7;
  return sumarDias(d, -dow);
}

export interface Racha {
  semanas: number;
  limiteSemanal: Centavos;
  gastadoEstaSemana: Centavos;
  vaBien: boolean;
}

/**
 * Semanas seguidas (completas, hacia atrás desde la anterior) en que gastaste dentro del límite del recorte.
 * La semana actual cuenta aparte ("vas bien" si no te has pasado).
 */
export function rachaRecorte(r: RecorteActivo, movs: readonly MovimientoM[], categorias: readonly CategoriaM[], hoy: Dia, hormigaMax: Centavos): Racha {
  const tipo = new Map(categorias.map((c) => [c.id, c.tipo]));
  const aplica = (m: MovimientoM) => {
    if (m.monto >= 0 || esTransferencia(m) || (m.ambito ?? 'personal') !== 'personal') return false;
    if (r.origen === 'fuga:hormiga') return esHormiga(m, m.categoriaId ? tipo.get(m.categoriaId) : undefined, hormigaMax);
    return !!r.categoriaId && m.categoriaId === r.categoriaId;
  };
  const limiteSemanal = Math.round((r.limiteMensual * 7) / 30);
  const gastoEntre = (a: Dia, b: Dia) => sumar(movs.filter((m) => m.fecha >= a && m.fecha <= b && aplica(m)).map((m) => -m.monto));
  const lunes = inicioSemana(hoy);
  const inicio = `${r.desde}-01`;
  let semanas = 0;
  let s = sumarDias(lunes, -7);
  while (s >= inicioSemana(inicio) && semanas < 520) {
    if (gastoEntre(s, sumarDias(s, 6)) > limiteSemanal) break;
    semanas++;
    s = sumarDias(s, -7);
  }
  const gastadoEstaSemana = gastoEntre(lunes, hoy);
  return { semanas, limiteSemanal, gastadoEstaSemana, vaBien: gastadoEstaSemana <= limiteSemanal };
}
