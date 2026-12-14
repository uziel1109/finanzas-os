// Ilustraciones vectoriales de la marca (decorativas: aria-hidden).

export function Escudo({ size = 132 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 132 132" aria-hidden="true">
      <defs>
        <linearGradient id="esc-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f5c542" />
          <stop offset="1" stopColor="#c99a1e" />
        </linearGradient>
        <linearGradient id="esc-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#262b34" />
          <stop offset="1" stopColor="#171a21" />
        </linearGradient>
      </defs>
      <circle cx="66" cy="66" r="62" fill="var(--brand-soft)" />
      <circle cx="66" cy="66" r="46" fill="none" stroke="var(--line-2)" strokeDasharray="3 6" />
      <path d="M66 22 100 34v26c0 22-15 38-34 46-19-8-34-24-34-46V34Z" fill="url(#esc-b)" />
      <path d="M66 30 93 40v20c0 17-11 30-27 37-16-7-27-20-27-37V40Z" fill="url(#esc-g)" />
      <rect x="53" y="58" width="26" height="20" rx="4" fill="#fff" />
      <path d="M58 58v-5a8 8 0 0 1 16 0v5" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <circle cx="66" cy="67" r="3" fill="#c99a1e" />
      <rect x="64.6" y="68" width="2.8" height="6" rx="1.4" fill="#c99a1e" />
      <path d="M106 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#ffe08a" />
      <path d="M22 92l1.5 3.5 3.5 1.5-3.5 1.5L22 102l-1.5-3.5L17 97l3.5-1.5Z" fill="#aab1bb" />
    </svg>
  );
}

export function SinDeudas({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="var(--surface-3)" />
      <rect x="22" y="78" width="16" height="16" rx="3" fill="var(--line-2)" />
      <rect x="42" y="64" width="16" height="30" rx="3" fill="var(--line-2)" />
      <rect x="62" y="50" width="16" height="44" rx="3" fill="var(--ink-3)" />
      <rect x="82" y="34" width="16" height="60" rx="3" fill="var(--brand)" />
      <path d="M90 22v12" stroke="var(--ink)" strokeWidth="2" />
      <path d="M90 22h12l-3 4 3 4H90" fill="#ffd978" />
    </svg>
  );
}
