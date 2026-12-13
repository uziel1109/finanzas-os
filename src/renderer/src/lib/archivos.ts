// Guardar y abrir archivos (respaldos, exportaciones). En escritorio, con el diálogo del sistema;
// en la web, con una descarga y el selector de archivos del navegador.

export async function guardarArchivo(bytes: Uint8Array, nombre: string, extension: string, tipo: string): Promise<string | null> {
  if (window.finanzasos?.platform === 'desktop') return (await window.finanzasos.invoke('archivo:guardar', bytes, nombre, extension)) as string | null;
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return nombre;
}

export async function abrirArchivo(extensiones: string[], nombreFiltro = 'Respaldo'): Promise<{ nombre: string; bytes: Uint8Array } | null> {
  if (window.finanzasos?.platform === 'desktop') return (await window.finanzasos.invoke('archivo:abrir', extensiones, nombreFiltro)) as { nombre: string; bytes: Uint8Array } | null;
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = extensiones.map((e) => `.${e}`).join(',');
    input.style.display = 'none';
    input.dataset.testid = 'selector-archivo';
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return resolve(null);
      if (f.size > 50 * 1024 * 1024) return reject(new Error('El archivo es demasiado grande.'));
      resolve({ nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    };
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}
