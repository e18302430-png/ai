/**
 * Ch.23 «Anti-Frustration» — no AI, no quota, no lecture: a short, warm reply and ONE small step.
 * Safety first: words about self-harm get a caring answer that sends the student to a trusted adult / emergency.
 * We never diagnose. Used by the website («اسأل») and the bots (before anything else).
 */
import { norm } from "./intent.js";

export type Care = { kind: "safety" | "frustrated"; text: string };

const SAFETY = /(?:انتحر|انتحار|هنتحر|اموت نفسي|اقتل نفسي|عايز اموت|عاوز اموت|عايزه اموت|نفسي اموت|مش عايز اعيش|مش عايزه اعيش|مش عاوز اعيش|اذي نفسي|ااذي نفسي|اجرح نفسي|kill myself|suicide)/;
const FRUSTRATED = /^(?:انا\s+)?(?:غبي|غبيه|حمار|فاشل|فاشله)$|^(?:انا\s+)?(?:مش فاهم|مش فاهمه)\s*(?:حاجه|اي حاجه|ولا حاجه|خالص)?$|^(?:انا\s+)?(?:مش هلحق|مش هلحقش|مش ههلحق|مش لاحق|زهقت|زهقانه?|تعبت|ضايع|ضايعه|تايه|تايهه)(?:\s+خالص)?$|^مش عارفه? (?:اعمل|ابدا) (?:ايه|منين)$/;

/**
 * `followUp`: the student is mid-conversation (history, or a course already open in the bot). Then «مش فاهم» means
 * «explain again», so only the safety reply applies and the tutor answers as usual.
 */
export function careReply(raw: string, opts: { followUp?: boolean } = {}): Care | null {
  const t = norm(raw);
  if (!t || t.length > 160) return null;
  if (SAFETY.test(t)) {
    return {
      kind: "safety",
      text: "أنا سامعك، وكلامك ده مهم 💙\nإنت مش لوحدك. كلّم دلوقتي حد كبير بتثق فيه: بابا أو ماما، حد من أهلك، مدرّس أو الأخصائي في مدرستك — قولّه نفس الكلام اللي قولتهولي.\nولو حاسس إنك ممكن تأذي نفسك دلوقتي، اتصل بالإسعاف ١٢٣ أو روح لأقرب مستشفى.\nالمذاكرة تستنى، إنت الأهم.",
    };
  }
  if (!opts.followUp && FRUSTRATED.test(t)) {
    return {
      kind: "frustrated",
      text: "ولا يهمك، ده بيحصل لكل الناس — ومش معناه إنك مش شاطر 💙\nخلّينا في خطوة واحدة صغيرة بس:\n1️⃣ قولّي اسم الدرس اللي واقف فيه (كلمتين بس).\n2️⃣ هشرحهولك في ٣ سطور بمثال، وبعدين سؤال واحد سهل.\nولو تعبان: خد ٥ دقايق راحة الأول، وارجع.",
    };
  }
  return null;
}
