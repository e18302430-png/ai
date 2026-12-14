/**
 * Prompt 1 · Phase 1b — the 2026 Thanaweya sample-paper compilations the owner shared on Google Drive.
 * Only files whose first pages are the Ministry's own «نموذج استرشادي» format are listed here.
 * Left out on purpose (reported to the owner): publisher / teacher answer books (يلا نذاكر، فريق العمالقة،
 * كتاب البوكليت، الضربة القاضية، a teacher's solutions), a duplicate, and scans we could not check.
 * They are Drive copies, not files read from the Ministry site, so they are NOT flagged «رسمي».
 */
export interface DrivePaper { id: string; subject: string; label: string }

export const DRIVE_PAPERS_2026: DrivePaper[] = [
  { id: "13Qtt2cgw2SSP6VNPVhi4qyvpYuB_LEbV", subject: "اللغة العربية", label: "النماذج الاسترشادية — لغة عربية" },
  { id: "1iMnkPiSs_QQ_MxNe2HnLHARyggXWZXXA", subject: "اللغة الإنجليزية", label: "Practice tests — English" },
  { id: "1ILU8PVyg-U91yrtujgQYUb4LQMryCH_j", subject: "الفيزياء", label: "نماذج تدريبية — فيزياء" },
  { id: "1zJiItYew8fSf9j3wQF8OKo7G9fgzU1z0", subject: "الكيمياء", label: "النماذج الاسترشادية — كيمياء" },
  { id: "1dz05K2sS_oWQjcDRnFLBhZ0DB6u9Rugo", subject: "الأحياء", label: "نماذج تدريبية — أحياء" },
  { id: "1mbsyumh6y97epM513pUK06tJstyMGSm7", subject: "التاريخ", label: "النماذج الاسترشادية — تاريخ" },
  { id: "1mCq-RQAec7H6-1AFfMalvS5oWbce4t15", subject: "الجغرافيا", label: "النماذج الاسترشادية — جغرافيا" },
  { id: "1wEX-SN-8Kak0cHHpU_CeEzyC8Gsg2raj", subject: "الإحصاء", label: "نموذج استرشادي — إحصاء" },
  { id: "1kxPmXPIWX6_Ui8zWFSGoQWL5Y_c84sAy", subject: "الرياضيات البحتة", label: "نموذج استرشادي — رياضيات بحتة" },
  { id: "1Z_4TNh9xlBdUFL4iGEu8qqYYMaF15_cE", subject: "الرياضيات التطبيقية", label: "نموذج استرشادي — رياضيات تطبيقية" },
];

export const DRIVE_MAX_BYTES = 45 * 1024 * 1024;

/** A Drive share link or a bare id → the file id (folders are refused: one file per import). */
export function driveFileId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{20,80}$/.test(s)) return s;
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=download&)?id=)([\w-]{20,80})/.exec(s);
  return m ? m[1] : null;
}

/** Download one public Drive file; it must be a PDF under the size cap. */
export async function fetchDrivePdf(id: string, f: typeof fetch = fetch): Promise<Buffer> {
  const r = await f(`https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`, { redirect: "follow" });
  if (!r.ok) throw new Error(`drive_${r.status}`);
  const len = Number(r.headers.get("content-length") ?? 0);
  if (len > DRIVE_MAX_BYTES) throw new Error("drive_too_big");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > DRIVE_MAX_BYTES) throw new Error("drive_too_big");
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("drive_not_pdf");
  return buf;
}
