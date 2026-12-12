// Avisos flotantes: confirman lo que acaba de pasar sin mover la página.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CircleCheck, Info, OctagonAlert } from 'lucide-react';

type Tipo = 'ok' | 'error' | 'info';
interface Aviso {
  id: number;
  tipo: Tipo;
  texto: string;
}

const Ctx = createContext<(tipo: Tipo, texto: string) => void>(() => {});
let siguiente = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((tipo: Tipo, texto: string) => {
    const id = siguiente++;
    setAvisos((a) => [...a.slice(-2), { id, tipo, texto }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'error' ? 7000 : 4500);
  }, []);
  return (
    <Ctx.Provider value={avisar}>
      {children}
      <div className="toasts" aria-live="polite">
        {avisos.map((a) => {
          const I = a.tipo === 'ok' ? CircleCheck : a.tipo === 'error' ? OctagonAlert : Info;
          return (
            <div key={a.id} className="toast" role={a.tipo === 'error' ? 'alert' : 'status'} data-testid="toast">
              <span className={`icon-badge ${a.tipo === 'ok' ? 'ok' : a.tipo === 'error' ? 'crit' : 'brand'}`}>
                <I size={16} aria-hidden="true" />
              </span>
              <p style={{ paddingTop: 4 }}>{a.texto}</p>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export const useAvisar = () => useContext(Ctx);
