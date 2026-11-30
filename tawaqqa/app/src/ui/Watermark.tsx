import { useMemo } from "react";

/**
 * Faint repeated stamp (name · phone tail · account tag) over the student's screens. Screenshots
 * shared in groups show whose account they came from — the strongest deterrent against leaking.
 */
export function Watermark({ name, phone, id }: { name: string; phone: string | null; id: string }) {
  const bg = useMemo(() => {
    const label = `${name || "توقّع"} · ${phone ? "••" + phone.slice(-4) : ""} · ${id.slice(0, 6)}`.replace(/[<>&"]/g, "");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><text x="10" y="100" transform="rotate(-24 160 90)" font-family="Tahoma,Arial" font-size="15" fill="#14161F" fill-opacity="0.07">${label}</text></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }, [name, phone, id]);
  return <div className="watermark" aria-hidden style={{ backgroundImage: bg }} />;
}
