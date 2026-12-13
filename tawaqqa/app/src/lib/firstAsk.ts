/**
 * «إيه أكتر حاجة مضايقاك في المذاكرة دلوقتي؟» — the first question a new student sees (no material yet).
 * Every answer leads to ONE direct action that never calls an AI model when tapped:
 *  - upload  = opens «ارفع موادك» (the file is kept and queued even if every model is down)
 *  - hours   = the countdown plan «فاضلّك كام ساعة؟» (rule-based, lib/hoursPlan)
 *  - focus   = the focus timer, calc = the grade calculator, bank = official/shared files (browse only)
 * Thanaweya & Bac only for now (Azhar and university keep the old empty state).
 */
export type FirstAction = "upload" | "hours" | "focus" | "calc" | "bank";

export type FirstChoice = { id: string; icon: string; label: string; action: FirstAction; cta: string };

export const FIRST_ASK_QUESTION = "إيه أكتر حاجة مضايقاك في المذاكرة دلوقتي؟";

export const FIRST_CHOICES: FirstChoice[] = [
  { id: "no_start", icon: "🤷", label: "مش عارف أبدأ", action: "upload", cta: "صوّر صفحة واحدة من أصعب مادة… ونبدأ منها" },
  { id: "exam_close", icon: "⏳", label: "امتحاني قرب", action: "hours", cta: "قولّي فاضلّك قد إيه… وخد خطة بالساعة" },
  { id: "piled_up", icon: "📚", label: "متراكم عليا المنهج", action: "hours", cta: "اختار فاضل أد إيه على الامتحان… ونقسّمهولك" },
  { id: "not_getting_it", icon: "🤯", label: "بذاكر ومش بفهم", action: "upload", cta: "صوّر الحتة اللي مش فاهمها… ونشرحهالك" },
  { id: "forget", icon: "🧠", label: "بنسى اللي بذاكره", action: "focus", cta: "٢٥ دقيقة تركيز… وبعدها اكتب اللي فاكره من غير ما تبص" },
  { id: "my_level", icon: "📊", label: "عايز أعرف مستوايا", action: "calc", cta: "احسب درجاتك وناقصك كام لهدفك" },
  { id: "review", icon: "🔁", label: "عايز أراجع مادة", action: "upload", cta: "صوّر الدرس اللي عايز تراجعه… ونمتحنك فيه سؤال سؤال" },
  { id: "have_file", icon: "📎", label: "معايا ملف عايز أذاكره", action: "upload", cta: "ارفعه دلوقتي" },
];

export function firstChoice(id: string): FirstChoice | undefined {
  return FIRST_CHOICES.find((c) => c.id === id);
}
