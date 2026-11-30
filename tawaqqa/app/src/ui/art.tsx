// Original illustrations (inline SVG, theme-independent colours so they read on any surface).

export function Mascot({ className = "mascot", mood = "happy" }: { className?: string; mood?: "happy" | "think" }) {
  return (
    <svg className={className} viewBox="0 0 200 200" role="img" aria-label="Tawaqqa robot">
      <defs>
        <linearGradient id="mBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#ddd5ff" /></linearGradient>
        <linearGradient id="mVisor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b2350" /><stop offset="1" stopColor="#151129" /></linearGradient>
        <linearGradient id="mAccent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a08cff" /><stop offset="1" stopColor="#6a4ce2" /></linearGradient>
      </defs>
      <ellipse cx="100" cy="186" rx="52" ry="8" fill="#6a4ce2" opacity=".14" />
      {/* antenna */}
      <line x1="100" y1="30" x2="100" y2="48" stroke="#b9acf5" strokeWidth="5" strokeLinecap="round" />
      <circle cx="100" cy="24" r="9" fill="url(#mAccent)" />
      {/* ears */}
      <rect x="30" y="72" width="16" height="34" rx="8" fill="url(#mAccent)" />
      <rect x="154" y="72" width="16" height="34" rx="8" fill="url(#mAccent)" />
      {/* head */}
      <rect x="40" y="46" width="120" height="88" rx="38" fill="url(#mBody)" stroke="#d6ccff" strokeWidth="2" />
      <rect x="54" y="60" width="92" height="58" rx="26" fill="url(#mVisor)" />
      {mood === "happy" ? (
        <>
          <path d="M74 92 q9 -12 18 0" stroke="#9ff3e0" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M108 92 q9 -12 18 0" stroke="#9ff3e0" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M90 104 q10 8 20 0" stroke="#9ff3e0" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="83" cy="88" r="6" fill="#9ff3e0" />
          <circle cx="117" cy="88" r="6" fill="#9ff3e0" />
          <path d="M92 106 h16" stroke="#9ff3e0" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      <circle cx="62" cy="112" r="5" fill="#ff9fc3" opacity=".7" />
      <circle cx="138" cy="112" r="5" fill="#ff9fc3" opacity=".7" />
      {/* body */}
      <rect x="64" y="134" width="72" height="44" rx="20" fill="url(#mBody)" stroke="#d6ccff" strokeWidth="2" />
      <rect x="84" y="146" width="32" height="20" rx="8" fill="url(#mAccent)" />
      <path d="M93 160 l5 -9 l5 9 M95 157 h6 M108 151 v9" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {/* graduation cap */}
      <path d="M58 52 l42 -18 l42 18 l-42 16z" fill="#2b2350" />
      <path d="M78 58 v10 q22 12 44 0 v-10" fill="#2b2350" />
      <path d="M142 52 v18" stroke="#f2a600" strokeWidth="3" strokeLinecap="round" />
      <circle cx="142" cy="72" r="4" fill="#f2a600" />
    </svg>
  );
}

export function BooksArt({ className = "art" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 150" aria-hidden>
      <ellipse cx="100" cy="140" rx="80" ry="7" fill="#000" opacity=".12" />
      <rect x="22" y="96" width="132" height="34" rx="8" fill="#ff8a7a" />
      <rect x="22" y="96" width="132" height="10" rx="5" fill="#ffb3a8" />
      <rect x="140" y="100" width="10" height="26" rx="3" fill="#fff" opacity=".8" />
      <rect x="32" y="62" width="126" height="34" rx="8" fill="#8fb0ff" />
      <rect x="32" y="62" width="126" height="10" rx="5" fill="#b8ccff" />
      <rect x="40" y="66" width="10" height="26" rx="3" fill="#fff" opacity=".8" />
      <rect x="44" y="30" width="110" height="32" rx="8" fill="#c4b5ff" />
      <rect x="44" y="30" width="110" height="9" rx="4.5" fill="#e0d8ff" />
      <path d="M160 92 h22 a8 8 0 0 1 0 22 h-4" stroke="#fff" strokeWidth="5" fill="none" />
      <rect x="146" y="82" width="34" height="46" rx="9" fill="#5f7bf0" />
      <rect x="146" y="82" width="34" height="9" rx="4.5" fill="#8fa3ff" />
    </svg>
  );
}
