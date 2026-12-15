import { domainChips, typoFix, withDomain } from "../lib/emailHelp";
import { useT } from "./context";

/** The email box with one-tap domains (@gmail.com…) and a typo catch («تقصد …؟»). */
export function EmailField({ value, onChange, style }: { value: string; onChange: (v: string) => void; style?: React.CSSProperties }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const chips = domainChips(value);
  const fix = typoFix(value);
  return (
    <div className="email-field" style={style}>
      <input className="input" type="email" aria-label={tr("الإيميل", "Email")} inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr"
        placeholder={tr("اكتب اسم الإيميل بس… والباقي بدوسة", "Type your email name… tap the rest")} value={value} onChange={(e) => onChange(e.target.value)} />
      {chips.length > 0 && (
        <div className="email-chips" dir="ltr">
          {chips.map((d) => <button key={d} type="button" className="email-chip" onClick={() => onChange(withDomain(value, d))}>@{d}</button>)}
        </div>
      )}
      {fix && <button type="button" className="email-fix" onClick={() => onChange(fix)}>{tr("تقصد", "Did you mean")} <b dir="ltr">{fix}</b>{tr("؟", "?")}</button>}
    </div>
  );
}
