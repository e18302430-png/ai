import { normalizeEgyptPhone } from "./supabase";

/**
 * «📱 ادخل برقم موبايلك»: phone + password, no SMS. The number becomes an internal sign-in address with no
 * mailbox — the SAME function as server/src/phoneLogin.ts (both are tested with the same numbers).
 */
export const PHONE_DOMAIN = "phone.gaddedhaeg.com";
/** Off with VITE_PHONE_LOGIN=0: back to email only. */
export const PHONE_LOGIN = (import.meta.env.VITE_PHONE_LOGIN as string | undefined) !== "0";

export function phoneAlias(input: string): string | null {
  const p = normalizeEgyptPhone(input);
  return p ? `p${p.slice(1)}@${PHONE_DOMAIN}` : null;
}
export const isPhoneAlias = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${PHONE_DOMAIN}`);
export function phoneOfAlias(email: string | null | undefined): string | null {
  const m = isPhoneAlias(email) ? /^p20(1\d{9})@/i.exec(email!) : null;
  return m ? `0${m[1]}` : null;
}
/** What to show for an account: the phone for a phone account, else the email. */
export const accountLabel = (email: string | null | undefined) => phoneOfAlias(email) ?? email ?? "";
