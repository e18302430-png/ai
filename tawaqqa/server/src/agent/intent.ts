/**
 * The bot's "ear": understands what a student means in plain Egyptian Arabic (or Franco/English) before
 * anything goes to the AI tutor. «اعملي خطة», «هذاكر إيه؟», «معايا ساعتين», «امتحني», «أنا اللي هعمل
 * الخطة», «شكرًا», «أنا تايه»… each lands on the right feature instantly — no AI call, no quota, and it
 * still works when the AI is busy. Anything that looks like a real academic question returns null and
 * goes to the tutor as before.
 */
import { PRICES } from "../paymob.js";

export type Btn = { id: string; title: string };
export type Understood =
  | { kind: "coach"; cmd: string } // run an existing coach command (instant, from the student's own course)
  | { kind: "reply"; body: string; buttons?: Btn[]; menu?: boolean };

const b = (cmd: string, title: string): Btn => ({ id: `cmd:${cmd}`, title });
export const QUICK: Btn[] = [b("خطة", "📅 خطة النهارده"), b("سؤال", "📝 اختبرني بسؤال"), b("توقعات", "🔮 إيه اللي هييجي؟")];

/** Same spelling for the many ways students type: hamzas, ta marbuta, ya, tashkeel, stretched letters, digits. */
export function norm(text: string): string {
  return text
    .replace(/[ً-ْـ]/g, "") // tashkeel + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/(.)\1{2,}/g, "$1") // «شكرااااا» → «شكرا»
    .replace(/[^\p{L}\p{N}\s]/gu, " ") // punctuation & emoji
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const WORD_HOURS: Record<string, number> = { ساعه: 1, ساعتين: 2, "ساعه ونص": 2, "ساعتين ونص": 3 };
const NUM_WORDS: Record<string, number> = { واحده: 1, اتنين: 2, تلات: 3, تلاته: 3, ثلاث: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, تمن: 8, تمانيه: 8, تسع: 9, عشر: 10 };

/** «معايا ساعتين», «عندي 3 ساعات», «فاضل اربع ساعات على الامتحان», «ساعه بس» → hours, else null. */
export function hoursOf(t: string): number | null {
  const m = /(?:^|\s)(\d{1,2}|[ء-ي]+)?\s*(ساعتين ونص|ساعه ونص|ساعتين|ساعات|ساعه)(?:\s|$)/.exec(t);
  if (!m) return null;
  const unit = m[2];
  if (WORD_HOURS[unit]) return WORD_HOURS[unit];
  const n = m[1] ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1]] ?? null) : null;
  return n && n >= 1 && n <= 24 ? n : null;
}

/** Things that start a real academic question → the tutor, never a shortcut. */
const ACADEMIC = /^(?:اشرح|اشرحلي|فهمني|عرف|احسب|حل |حلي|حللي|قارن|لخص|لخصلي|ترجم|ما هو|ما هي|ماهو|ماهي|ليه|لماذا|ازاي(?! استخدم| ابدا| اعمل| اذاكر)|كيف|يعني ايه|ايه هو|ايه هي|ايه الفرق|الفرق بين|what|why|how|explain|define|solve)/;

export function understand(raw: string, site: string): Understood | null {
  const t = norm(raw);
  if (!t || t.length > 80 || ACADEMIC.test(t)) return null;
  const has = (re: RegExp) => re.test(t);
  const words = t.split(" ").length;

  // «أنا اللي هعمل الخطة» / «خطتي بنفسي» — the student wants to plan on their own (website editor).
  if (has(/(?:انا|احنا)\s*(?:اللي|الي|هو اللي)?\s*(?:ه|هعمل|هحط|هكتب|هرتب|هظبط|عايز اعمل|عاوز اعمل|اعمل)\S*\s*(?:ال)?(?:خطه|جدول)/) || has(/(?:خطتي|جدولي|خطه|جدول)\s*(?:انا\s*)?(?:بنفسي|بايدي|بإيدي)/) || has(/(?:اعمل|احط|اكتب|ارتب)\s*(?:ال)?(?:خطه|جدول)\s*(?:بتاعتي|بتاعي)?\s*(?:بنفسي|لوحدي|بايدي)/)) {
    return {
      kind: "reply",
      body: `تمام، إنت اللي تعمل خطتك 💪\n\n1️⃣ افتح ${site}\n2️⃣ ادخل على المادة ← «خطة كل يوم»\n3️⃣ اختار «✍️ أعملها بنفسي»\n4️⃣ ضيف كل يوم: هتذاكر إيه وكام دقيقة\n\nوخطتك هي اللي هتظهرلك في الرئيسية كل يوم. ولو حبيت تبدأ من خطة توقّع وتعدّل عليها، فيه زرار لكده هناك.`,
      buttons: [b("خطة", "📅 أو شوف خطة توقّع للنهارده")],
    };
  }

  // Hours left → the emergency plan sized to that time.
  const hours = hoursOf(t);
  if (hours && words <= 9 && !has(/مذاكره كام ساعه|كام ساعه/)) return { kind: "coach", cmd: `طوارئ ${Math.min(hours, 12)}` };

  // Greetings / thanks / goodbye — short messages only, so «السلام عليكم، اشرحلي…» still goes to the tutor.
  if (words <= 5 && has(/^(?:السلام عليكم|سلام عليكم|سلام|اهلا|اهلين|هاي|هلو|هالو|ازيك|ازيكم|عامل ايه|عاملين ايه|صباح الخير|صباحو|مساء الخير|مساء النور|يا بوت|hi|hello|hey|salam)(?:\s|$)/)) {
    return { kind: "reply", body: "أهلًا بيك 👋💙\nأنا مدرّسك في جيبك. تحب نعمل إيه؟\n\nاسألني في أي درس بكلامك، أو اختار من تحت 👇", buttons: QUICK, menu: true };
  }
  if (words <= 6 && has(/(?:^|\s)(?:شكرا|متشكر|متشكره|تسلم|تسلمي|تسلم ايدك|ميرسي|مرسي|حبيبي|جزاك الله|ربنا يخليك|thanks|thank you|thx|tnx)(?:\s|$)/)) {
    return { kind: "reply", body: "العفو يا بطل 💙 أي وقت. لو عايز تكمّل، اختار 👇", buttons: QUICK };
  }
  if (words <= 4 && has(/^(?:تمام|ماشي|اوك|اوكي|ok|okay|حلو|جميل|فل|عظيم|طيب)$/)) {
    return { kind: "reply", body: "👌 تحب نعمل إيه دلوقتي؟", buttons: QUICK };
  }

  // Lost / what can you do.
  if (has(/(?:تايه|تايهه|مش عارف اعمل ايه|مش عارفه اعمل ايه|مش فاهم البوت|مش فاهم اعمل ايه|بتعمل ايه|تقدر تعمل ايه|تعرف تعمل ايه|ازاي استخدم|استخدمك ازاي|ابدا منين|ابدا ازاي|اعمل ايه|مساعده)/)) {
    return {
      kind: "reply",
      body: "ولا يهمك، خليني أسهّلها عليك 👇\n\n📅 «خطة النهارده» ← أقولك تذاكر إيه النهارده بالظبط\n📝 «اختبرني» ← سؤال من مادتك وأصححه فورًا\n🔮 «إيه اللي هييجي؟» ← أهم المواضيع\n🚨 «معايا ساعتين» ← خطة طوارئ على قد وقتك\n📸 صوّر أي سؤال أو امتحان وابعته ← أحلّه\n💬 أو اسألني في أي درس بكلامك العادي\n\nابدأ بدي 👇",
      buttons: QUICK,
      menu: true,
    };
  }

  // Feelings — answer like a human first, then one small step.
  if (has(/(?:زهقان|زهقانه|مخنوق|مخنوقه|تعبان|تعبانه|مش قادر|مش قادره|خايف|خايفه|قلقان|قلقانه|متوتر|متوتره|مضغوط|مضغوطه|مكسل|مكسله|كسلان|كسلانه|فاشل|فاشله|محبط|محبطه)/) && words <= 14) {
    return {
      kind: "reply",
      body: "حاسس بيك والله 💙 ده طبيعي جدًا وكل الشطّار بيمرّوا بيه.\n\nمش مطلوب منك تذاكر كل حاجة النهارده. خد خطوة صغيرة بس:\n🍅 25 دقيقة تركيز وبعدها راحة — ولو خلصتها تبقى كسبت اليوم.",
      buttons: [b("جلسة", "🍅 يلا جلسة 25 دقيقة"), b("خطة", "📅 قولّي أذاكر إيه")],
    };
  }

  // Subscription / price.
  if (has(/(?:اشترك|اشتراك|بكام|السعر|الاسعار|سعره|ادفع|الدفع|فودافون كاش|انستاباي|instapay|مجاني|ببلاش)/)) {
    return { kind: "reply", body: `💳 الاشتراك ${PRICES.all} جنيه للترم كله، والخريطة الكاملة والأسئلة اليومية بتفتح كلها.\nاشترك من الموقع: ${site} ← «اشترك»` };
  }

  // Features in plain words → the coach command.
  if (has(/(?:اعمل|اعملي|عايز|عاوز|محتاج|محتاجه|ابعتلي|اديني|هات)\s*(?:لي\s*)?(?:ال)?(?:خطه|جدول)|(?:اذاكر|هذاكر|نذاكر|اذاكره|ذاكر)\s*(?:ايه|اي)|ابدا\s*ب\s*ايه|ابدا بايه|خطه النهارده|خطه اليوم|جدول النهارده/)) return { kind: "coach", cmd: "خطة" };
  if (has(/(?:تحدي|5 اسئله|خمس اسئله|خمسه اسئله)/)) return { kind: "coach", cmd: "تحدي" };
  if (has(/(?:اختبرني|اختبريني|امتحني|امتحنني|اسالني|سوال عليا|اديني سوال|هات سوال|عايز سوال|عاوز سوال|عايز اتختبر|كويز سريع)/)) return { kind: "coach", cmd: "سؤال" };
  if (has(/(?:(?:اللي|الي)\s*(?:هييجي|هيجي|هيجي في|جاي)|المتوقع|التوقعات|توقعاتك|ايه المهم|الاهم ايه|اهم حاجه|اهم المواضيع|اهم الدروس|المهم في الامتحان)/)) return { kind: "coach", cmd: "توقعات" };
  if (has(/(?:انا فين|انا وصلت لفين|مستوايا|مستواي|جاهزيتي|هجيب كام|درجتي المتوقعه|جاهز ولا لا|جاهز ولا لأ)/)) return { kind: "coach", cmd: "جاهزيتي" };
  if (has(/(?:الامتحان|امتحاني|عندي امتحان)\s*(?:بكره|النهارده|بعد بكره|الصبح|قرب|خلاص)|ليله الامتحان|طوارئ|الحقني|الحقوني/)) return { kind: "coach", cmd: has(/ورقه|ملخص|شيت/) ? "ورقة" : "طوارئ" };
  if (has(/(?:ملخص|ورقه|شيت)\s*(?:ليله|مراجعه نهائيه|اخر ليله)/)) return { kind: "coach", cmd: "ورقة" };
  if (has(/(?:جلسه|بومودورو|pomodoro|عايز اركز|عاوز اركز|ركزني)/)) return { kind: "coach", cmd: "جلسة" };
  if (has(/(?:بطاقه|فلاش كارد|flash ?card|راجعلي|مراجعه سريعه)/)) return { kind: "coach", cmd: "بطاقة" };
  if (has(/(?:فاجئني|حاجه جديده|معلومه)/) && words <= 4) return { kind: "coach", cmd: "فاجئني" };
  if (has(/(?:الدكتور قال|المدرس قال|المستر قال)\s*(?:مهم|ده مهم)?$/)) return { kind: "coach", cmd: "مهم" };
  return null;
}

/** Shown to the tutor on the bots, so a message that is not a lesson question still gets a smart answer. */
export const BOT_GUIDE = `<bot_guide>
You are answering inside the توقّع Telegram/WhatsApp bot. If the student's message is NOT a question about a lesson
(they say what they want, how they feel, ask what you can do, give a preference, or reply to something you asked),
answer that directly in 1–3 short Egyptian Arabic lines and point to the exact menu button that does it:
«📅 خطة النهارده», «📝 اختبرني بسؤال», «🏆 تحدّي 5 أسئلة», «🔮 إيه اللي هييجي؟», «🍅 جلسة تركيز 25»,
«🃏 بطاقة مراجعة», «🚨 الامتحان قرّب», «🌙 ورقة ليلة الامتحان», «📚 موادي». A photo or PDF of an exam can be sent to be solved.
The student can build their own plan on the website: المادة ← «خطة كل يوم» ← «✍️ أعملها بنفسي».
Never invent a feature that is not in this list. For lesson questions, ignore this guide and teach as usual.
</bot_guide>`;
