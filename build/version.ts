// Identificador de cada compilación: fecha y hora (UTC) y, en GitHub Actions, el commit.
// Lo usa la versión web para que cada publicación tenga su propio service worker y se actualice sola.
const ahora = new Date();
const id = `${ahora.toISOString().slice(0, 16).replace('T', ' ')} UTC${process.env.GITHUB_SHA ? ` · ${process.env.GITHUB_SHA.slice(0, 7)}` : ''}`;

export function idCompilacion(): string {
  return id;
}
