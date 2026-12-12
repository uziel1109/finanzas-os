// Logotipo: escalera ascendente (las etapas del camino) sobre el rosa de la marca.
export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2" y="12" width="3.2" height="5" rx="0.8" fill="currentColor" opacity="0.7" />
      <rect x="6.3" y="9" width="3.2" height="8" rx="0.8" fill="currentColor" opacity="0.8" />
      <rect x="10.6" y="6" width="3.2" height="11" rx="0.8" fill="currentColor" opacity="0.9" />
      <rect x="14.9" y="2.5" width="3.2" height="14.5" rx="0.8" fill="currentColor" />
    </svg>
  );
}

export function MarcaCompleta() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <Logo />
      </div>
      <div className="brand-text">
        <div className="brand-name">FINANZAS OS</div>
        <div className="brand-tag">Tu camino financiero</div>
      </div>
    </div>
  );
}
