// Exportación de movimientos a CSV (se abre en Excel o Numbers). Con BOM para que Excel lea los acentos y
// protegido contra fórmulas: un texto que empieza con = + - @ se antepone con apóstrofo.

export interface MovimientoCsv {
  fecha: string;
  monto: number;
  cuentaId: string;
  categoriaId?: string | null;
  comercio?: string | null;
  nota?: string | null;
  clase?: string | null;
  ambito?: string | null;
  transferenciaId?: string | null;
}

function celdaTexto(t: string | null | undefined): string {
  let s = (t ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function celdaMonto(c: number): string {
  const neg = c < 0;
  const a = Math.abs(c);
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}

export function movimientosACsv(movs: readonly MovimientoCsv[], cuentas: ReadonlyMap<string, string>, categorias: ReadonlyMap<string, string>): string {
  const filas = [['Fecha', 'Cuenta', 'Categoría', 'Comercio o concepto', 'Nota', 'Monto', 'Tipo', 'Ámbito'].join(',')];
  for (const m of [...movs].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))) {
    filas.push(
      [
        m.fecha,
        celdaTexto(cuentas.get(m.cuentaId) ?? ''),
        celdaTexto(m.transferenciaId ? 'Transferencia' : m.categoriaId ? (categorias.get(m.categoriaId) ?? '') : ''),
        celdaTexto(m.comercio),
        celdaTexto(m.nota),
        celdaMonto(m.monto),
        celdaTexto(m.clase ?? (m.monto < 0 ? 'gasto' : 'ingreso')),
        celdaTexto(m.ambito ?? 'personal'),
      ].join(','),
    );
  }
  return `﻿${filas.join('\r\n')}\r\n`;
}
