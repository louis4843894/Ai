/** Decorative market basket. One light source from the upper left. */
export function MarketBasket({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 340" className={className} aria-hidden="true" focusable="false">
      <ellipse cx="226" cy="316" rx="188" ry="15" fill="#062f22" opacity=".45" />
      {/* leek */}
      <g transform="rotate(-14 120 150)">
        <path d="M108 200V92q12-9 24 0v108z" fill="#eef4d6" />
        <path d="M121 200V88q8 0 11 4v108z" fill="#d3e0a8" />
        <path d="M108 104C84 78 82 44 92 18c14 22 22 46 25 78z" fill="#6fb24a" />
        <path d="M132 104c26-22 32-52 28-80-20 18-32 44-36 76z" fill="#4c9440" />
        <path d="M112 100c-4-34 0-66 10-92 12 28 14 58 9 92z" fill="#8cc858" />
      </g>
      {/* baguette */}
      <g transform="rotate(16 312 120)">
        <rect x="286" y="14" width="52" height="210" rx="26" fill="#d98b3a" />
        <path d="M312 14c14 0 26 12 26 26v158c0 14-12 26-26 26 8-60 8-150 0-210z" fill="#b96a26" />
        <g stroke="#f7d79b" strokeWidth="9" strokeLinecap="round"><path d="m298 58 26-14M298 96l26-14M298 134l26-14" /></g>
      </g>
      {/* milk carton */}
      <path d="M176 66h84v150h-84z" fill="#fdfdf8" />
      <path d="M236 66h24v150h-24z" fill="#d9e6e4" />
      <path d="m176 66 16-34h54l14 34z" fill="#3f8fc4" />
      <path d="m236 66 10-34 14 34z" fill="#2b6f9f" />
      <path d="M190 20h58v14h-58z" fill="#fdfdf8" />
      <path d="M176 112h60v44h-60z" fill="#3f8fc4" />
      <path d="M236 112h24v44h-24z" fill="#2b6f9f" />
      {/* tomatoes and oranges */}
      <circle cx="150" cy="190" r="42" fill="#e9502e" />
      <path d="M186 168a42 42 0 0 1-58 58 46 46 0 0 0 58-58z" fill="#bf3518" />
      <ellipse cx="134" cy="172" rx="12" ry="7" fill="#ff9a78" transform="rotate(-35 134 172)" />
      <path d="m150 150 5 11 13-3-9 10 7 11-13-5-9 10-1-13-13-4 13-5z" fill="#2f7d3d" />
      <circle cx="290" cy="190" r="44" fill="#ff9d2e" />
      <path d="M328 168a44 44 0 0 1-60 60 48 48 0 0 0 60-60z" fill="#e07712" />
      <ellipse cx="272" cy="171" rx="13" ry="7" fill="#ffd08a" transform="rotate(-35 272 171)" />
      <path d="M290 150c10-16 26-18 38-12-8 14-22 18-38 12z" fill="#6fb24a" />
      <circle cx="222" cy="204" r="38" fill="#ffb648" />
      <path d="M255 185a38 38 0 0 1-52 52 42 42 0 0 0 52-52z" fill="#ec8f1e" />
      <ellipse cx="207" cy="189" rx="11" ry="6" fill="#ffe0a6" transform="rotate(-35 207 189)" />
      {/* basket */}
      <path d="M62 208h326l-28 92q-4 14-20 14H110q-16 0-20-14z" fill="#e3b06a" />
      <path d="M290 208h98l-28 92q-4 14-20 14h-70z" fill="#c78d45" />
      <g stroke="#a86f30" strokeWidth="4" opacity=".55"><path d="M74 242h302M84 276h282" /><path d="m118 212 16 98M170 212l8 100M225 212v102M280 212l-8 100M332 212l-16 98" /></g>
      <rect x="50" y="196" width="350" height="24" rx="12" fill="#f3c988" />
      <path d="M50 208h350q0 12-12 12H62q-12 0-12-12z" fill="#d79d54" />
      {/* price tag */}
      <g transform="rotate(-8 330 262)">
        <path d="M296 238h64q8 0 8 8v30q0 8-8 8h-64l-18-23z" fill="#fff8e6" />
        <circle cx="295" cy="261" r="5" fill="#a86f30" />
        <path d="M310 253h44M310 267h30" stroke="#d3471a" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}
