// Base de datos del escritorio: archivo SQLite con escritura atómica (temporal + rename)
// y una copia de la versión anterior al abrir, por si el archivo se daña.
import fs from 'node:fs';
import path from 'node:path';
import type { SqlJsStatic } from 'sql.js';
import { LocalDB } from '../shared/db/localdb';

export function abrirArchivo(SQL: SqlJsStatic, archivo: string): LocalDB {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const existe = fs.existsSync(archivo);
  const inicial = existe ? new Uint8Array(fs.readFileSync(archivo)) : null;
  if (existe) fs.copyFileSync(archivo, archivo.replace(/\.db$/, '.anterior.db'));
  return new LocalDB(SQL, inicial, (bytes) => {
    const tmp = `${archivo}.tmp`;
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, archivo);
  });
}
