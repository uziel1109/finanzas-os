/// <reference types="vite/client" />
/// <reference path="../../preload/index.d.ts" />

declare module 'sql.js/dist/sql-wasm.js' {
  import initSqlJs from 'sql.js';
  export default initSqlJs;
}
