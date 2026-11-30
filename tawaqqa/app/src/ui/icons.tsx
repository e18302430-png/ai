import { useId } from "react";
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
export const IconMap = () => <svg {...P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
export const IconExam = () => <svg {...P}><path d="M9 4h6l1 2h3v15H5V6h3z" /><path d="m9 13 2 2 4-4" /></svg>;
export const IconPlan = () => <svg {...P}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
export const IconMoon = () => <svg {...P}><path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z" /></svg>;
export const IconGear = () => <svg {...P}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
export const IconBack = ({ rtl }: { rtl: boolean }) => <svg {...P} style={{ transform: rtl ? "scaleX(-1)" : undefined }}><path d="M15 18l-6-6 6-6" /></svg>;
export const IconPlus = () => <svg {...P}><path d="M12 5v14M5 12h14" /></svg>;
export const IconCamera = () => <svg {...P}><path d="M4 8h3l2-3h6l2 3h3v12H4z" /><circle cx="12" cy="13" r="4" /></svg>;
export const IconUpload = () => <svg {...P}><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>;
export const IconShare = () => <svg {...P}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>;
export const IconFlag = () => <svg {...P}><path d="M4 22V4M4 4h13l-2 4 2 4H4" /></svg>;
export const IconHome = () => <svg {...P}><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>;
export const IconChart = () => <svg {...P}><circle cx="12" cy="12" r="9" /><path d="M12 3v9l6.5 6" /></svg>;
export const IconUser = () => <svg {...P}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
export const IconClock = () => <svg {...P}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const IconBook = () => <svg {...P}><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M8 7h7" /></svg>;
export const IconRepeat = () => <svg {...P}><path d="M17 2l4 4-4 4" /><path d="M3 12V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 12v3a3 3 0 0 1-3 3H3" /></svg>;
export const IconTarget = () => <svg {...P}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></svg>;
export const IconFire = () => <svg {...P}><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-2-6-1 4-4 6-4 12 0 4 3 7 7 7z" /></svg>;
export const IconChevron = ({ rtl }: { rtl: boolean }) => <svg {...P} style={{ transform: rtl ? "scaleX(-1)" : undefined }}><path d="M9 6l6 6-6 6" /></svg>;
/** The «توقّع» robot: the two dots of «ت» are its glowing eyes, the bowl of «ت» is its smile. */
export const IconLogo = () => {
  // Unique gradient ids per instance: a hidden copy elsewhere on the page must not "own" the gradient.
  const uid = useId().replace(/:/g, "");
  const bg = `tqbg${uid}`;
  const glow = `tqgl${uid}`;
  return (
  <svg viewBox="0 0 512 512" aria-hidden>
    <defs>
      <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3A5BE0" /><stop offset="1" stopColor="#1C379F" /></linearGradient>
      <radialGradient id={glow} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFF6CC" /><stop offset=".55" stopColor="#FFD23F" /><stop offset="1" stopColor="#FFD23F" stopOpacity="0" /></radialGradient>
    </defs>
    <path d="M256 92V48" stroke="#14161F" strokeWidth="18" strokeLinecap="round" />
    <circle className="tq-antenna" cx="256" cy="40" r="22" fill="#FFD23F" stroke="#14161F" strokeWidth="10" />
    <rect x="34" y="214" width="40" height="110" rx="20" fill="#14161F" />
    <rect x="438" y="214" width="40" height="110" rx="20" fill="#14161F" />
    <rect x="62" y="96" width="388" height="356" rx="110" fill={`url(#${bg})`} stroke="#14161F" strokeWidth="14" />
    <rect x="104" y="146" width="304" height="256" rx="76" fill="#FAF8F3" />
    <g className="tq-eyes">
      <circle cx="206" cy="222" r="46" fill={`url(#${glow})`} />
      <circle cx="306" cy="222" r="46" fill={`url(#${glow})`} />
      <circle cx="206" cy="222" r="22" fill="#14161F" />
      <circle cx="306" cy="222" r="22" fill="#14161F" />
      <circle cx="214" cy="214" r="7" fill="#fff" />
      <circle cx="314" cy="214" r="7" fill="#fff" />
    </g>
    <path d="M150 268C150 360 362 360 362 268" fill="none" stroke="#2445C8" strokeWidth="30" strokeLinecap="round" />
    <path d="M176 352Q256 372 336 352" fill="none" stroke="#FFD23F" strokeWidth="16" strokeLinecap="round" opacity=".9" />
  </svg>
  );
};
