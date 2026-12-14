/**
 * «📱 ادخل برقم موبايلك»: phone + password, no SMS (an SMS provider costs money). The number is turned into an
 * internal sign-in address on a domain with no mailbox, so Supabase's normal email+password login does the rest.
 * The SAME function lives in app/src/lib/phoneLogin.ts — both must give the same address (tests check both).
 * Nothing is ever mailed to it (see reminders.sendEmail).
 */
export const PHONE_DOMAIN = "phone.gaddedhaeg.com";

/** An Egyptian mobile in any common form (01…, +20…, 0020…, Arabic digits) → «+201xxxxxxxxx», else null. */
export function normalizeEgyptPhone(input: string): string | null {
  const ascii = input.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  let digits = ascii.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("20")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return /^1[0125]\d{8}$/.test(digits) ? `+20${digits}` : null;
}
/** «01012345678» → «p201012345678@phone.gaddedhaeg.com», or null for a number that isn't an Egyptian mobile. */
export function phoneAlias(input: string): string | null {
  const p = normalizeEgyptPhone(input);
  return p ? `p${p.slice(1)}@${PHONE_DOMAIN}` : null;
}
export const isPhoneAlias = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${PHONE_DOMAIN}`);
/** The alias back to «01012345678» for display. */
export function phoneOfAlias(email: string | null | undefined): string | null {
  const m = isPhoneAlias(email) ? /^p20(1\d{9})@/i.exec(email!) : null;
  return m ? `0${m[1]}` : null;
}
