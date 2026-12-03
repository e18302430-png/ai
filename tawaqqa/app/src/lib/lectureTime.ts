/** Accept only a complete recorded time, so page numbers never become audio links. */
export function lectureSeconds(reference: string) {
  const normalized = reference.trim().replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  if (!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(normalized)) return null;
  return normalized.split(":").reduce((seconds, part) => seconds * 60 + Number(part), 0);
}
