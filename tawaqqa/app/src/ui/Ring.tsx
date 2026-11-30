export function Ring({ value, color = "var(--brand)" }: { value: number; color?: string }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg className="ring" viewBox="0 0 48 48" role="img" aria-label={`${Math.round(v * 100)}%`}>
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--sunk)" strokeWidth="4" />
      <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 24 24)" />
      <text x="24" y="28" textAnchor="middle">{Math.round(v * 100)}%</text>
    </svg>
  );
}
