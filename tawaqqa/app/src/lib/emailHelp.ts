/**
 * «إيميل بأقل كتابة»: the student types only the name before @ and taps the domain, and a mistyped
 * domain (gmial.com, gamil.co…) is caught before the account is made on the wrong address. Pure.
 */
export const DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"] as const;

const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmal.com": "gmail.com", "gmaill.com": "gmail.com", "gmail.co": "gmail.com",
  "gmail.con": "gmail.com", "gmail.cm": "gmail.com", "gmai.com": "gmail.com", "gnail.com": "gmail.com", "gmail.om": "gmail.com",
  "gimal.com": "gmail.com", "g.mail.com": "gmail.com", "gmail.comm": "gmail.com", "yaho.com": "yahoo.com", "yahoo.co": "yahoo.com",
  "yahoo.con": "yahoo.com", "hotmial.com": "hotmail.com", "hotmail.co": "hotmail.com", "hotmai.com": "hotmail.com", "outlok.com": "outlook.com",
};

/** Domain buttons to show for what was typed (none once a full known domain is there). */
export function domainChips(value: string): string[] {
  const v = value.trim().toLowerCase();
  if (!v || /\s/.test(v)) return [];
  const at = v.indexOf("@");
  if (at === -1) return [...DOMAINS].slice(0, 4);
  const typed = v.slice(at + 1);
  if ((DOMAINS as readonly string[]).includes(typed)) return [];
  return DOMAINS.filter((d) => d.startsWith(typed) && d !== typed).slice(0, 4);
}

/** The value with a domain chosen: «ahmed» + gmail.com → ahmed@gmail.com (replaces a half-typed domain). */
export function withDomain(value: string, domain: string): string {
  const name = value.trim().split("@")[0].replace(/\s+/g, "");
  return `${name}@${domain}`;
}

/** «تقصد ahmed@gmail.com؟» for a known typo, else null. */
export function typoFix(value: string): string | null {
  const v = value.trim().toLowerCase();
  const at = v.lastIndexOf("@");
  if (at < 1) return null;
  const fix = TYPOS[v.slice(at + 1)];
  return fix ? `${v.slice(0, at)}@${fix}` : null;
}
