/** Small support robot. Decorative: give the surrounding control its own label. */
export function Robot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <path d="M32 7v9" stroke="#1f4a33" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="7" r="4.5" fill="#f4a347" />
      <rect x="5" y="27" width="8" height="15" rx="4" fill="#1f4a33" />
      <rect x="51" y="27" width="8" height="15" rx="4" fill="#1f4a33" />
      <rect x="10" y="15" width="44" height="37" rx="14" fill="#fffdf6" stroke="#1f4a33" strokeWidth="3" />
      <rect x="16" y="22" width="32" height="20" rx="10" fill="#1f4a33" />
      <g className="robot-eyes" fill="#c9ec9a">
        <circle cx="25.5" cy="30.5" r="3.6" />
        <circle cx="38.5" cy="30.5" r="3.6" />
      </g>
      <path d="M28 36.5q4 3.2 8 0" fill="none" stroke="#c9ec9a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M23 52h18l-3 7H26z" fill="#f4a347" stroke="#1f4a33" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
