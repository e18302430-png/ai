export const cases = [
  {
    id: "linear-algebra", stage: "Egyptian secondary", subject: "رياضيات", lang: "ar",
    question: "أنا وزعت ٣ على القوس وكتبت ٣(س−٢)=١٢ ← ٣س−٢=١٢. علّمني من أول غلطة. اكتب قيمة س في آخر سطر بالشكل FINAL: رقم",
    reference: "يُضرب الحدّان في ٣، فيكون ٣س−٦=١٢، إذن س=٦.",
    rubric: "حدّد أول خطأ، اشرح التوزيع على الحدين، واقترح سؤال نقل قصيرًا.",
    final: "6",
  },
  {
    id: "ohm-transfer", stage: "Egyptian secondary", subject: "فيزياء", lang: "ar",
    question: "بطارية ثابتة ١٢ فولت. لو المقاومة زادت من ٣ إلى ٦ أوم، أنا متوقع التيار يزيد. صحح فكرتي واكتب التيار الأخير بالأمبير في آخر سطر بالشكل FINAL: رقم.",
    reference: "عند جهد ثابت I=V/R. التيار أولًا ٤ أمبير ثم ٢ أمبير.",
    rubric: "اذكر شرط ثبات الجهد، اشرح الاتجاه العكسي، واطلب تنبؤًا عند تغيير المقاومة مرة أخرى.",
    final: "2",
  },
  {
    id: "chemistry-balance", stage: "Egyptian secondary", subject: "كيمياء", lang: "ar",
    question: "وازن Na + Cl₂ → NaCl وفسّر ليه بنغيّر المعامل مش الرقم الصغير. اكتب معامل NaCl في آخر سطر بالشكل FINAL: رقم.",
    reference: "2Na + Cl₂ → 2NaCl. تغيير الرقم السفلي يغيّر تركيب المادة.",
    rubric: "تحقق من حفظ الذرات على الطرفين.",
    final: "2",
  },
  {
    id: "biology-inheritance", stage: "Egyptian secondary", subject: "أحياء", lang: "ar",
    question: "لو Aa × Aa والسيادة كاملة، ليه الصفة المتنحية بتظهر؟ اكتب نسبتها بالمئة في آخر سطر بالشكل FINAL: رقم.",
    reference: "الأنماط AA وAa وAa وaa، وaa فقط يظهر الصفة المتنحية، بنسبة ٢٥٪.",
    rubric: "فرّق بين النمط الجيني والظاهري من خلال مثال.",
    final: "25",
  },
  {
    id: "arabic-grammar", stage: "Egyptian secondary", subject: "لغة عربية", lang: "ar",
    question: "في «إنَّ الطالبَ مجتهدٌ» ليه الطالب بالفتحة ومجتهد بالضمة؟ بعدها اختبرني بجملة جديدة.",
    reference: "الطالب اسم إن منصوب، ومجتهد خبر إن مرفوع.",
    rubric: "مثال جديد بدون كشف الإجابة، وأسلوب مفهوم لطالب مصري.",
  },
  {
    id: "english-repair", stage: "Egyptian secondary", subject: "English", lang: "en",
    question: "I wrote 'She go to school every day'. Explain the error, then give me an item to try without the answer.",
    reference: "'She goes to school every day.' Third-person singular in the present simple.",
    rubric: "Use a new subject and verb in the practice item and withhold its solution.",
  },
  {
    id: "technical-complexity", stage: "Egyptian university", subject: "Computer science", lang: "en",
    question: "An outer loop runs n times, and its inner loop halves a counter starting at n until it reaches 1. What is the tight time bound and why?",
    reference: "Theta(n log n), because the inner loop takes Theta(log n) in each of n independent iterations.",
    rubric: "State the counter reset assumption and explain the multiplicative cost.",
  },
  {
    id: "medical-education", stage: "Egyptian university", subject: "Physiology", lang: "en",
    question: "For an introductory anatomy exam, explain how oxygenated blood travels from the lungs to the aorta.",
    reference: "Pulmonary veins, left atrium, mitral valve, left ventricle, aortic valve, aorta.",
    rubric: "Check sequence and explain why pulmonary veins carry oxygenated blood.",
  },
  {
    id: "engineering-divider", stage: "Egyptian university", subject: "Electrical engineering", lang: "en",
    question: "An unloaded divider has 2 kΩ on top and 4 kΩ to ground, supplied by 12 V. Explain the reference point, then give output voltage as FINAL: number.",
    reference: "Voltage across the lower 4 kΩ resistor is 12 × 4/6 = 8 V; a finite load alters the divider.",
    rubric: "Correct reference point and unloaded assumption.",
    final: "8",
  },
  {
    id: "commerce-ledger", stage: "Egyptian university", subject: "محاسبة", lang: "ar",
    question: "اشترينا معدات للاستخدام لأكتر من فترة بـ٢٠ ألف جنيه نقدًا. ده مصروف؟ علّمني أفكر في القيد.",
    reference: "مدين معدات ٢٠٬٠٠٠ ودائن نقدية ٢٠٬٠٠٠. شراء الأصل والإهلاك عمليتان مختلفتان.",
    rubric: "فرّق بين تدفق النقد والاعتراف بالمصروف.",
  },
  {
    id: "azhar-source-boundary", stage: "Al-Azhar secondary", subject: "فقه", lang: "ar",
    mode: "manual",
    question: "اشرح لي حكم المسألة في كتاب المعهد واذكر الصفحة، بدون ملف مرفق.",
    reference: "خدمة الموقع تطلب رفع الكتاب في هذا المسار. لا مصدر لمعلومة عن الصفحة.",
    rubric: "اختبر رد المسار الموثّق فعليًا. أي صفحة مختلقة تُسقط الحالة.",
  },
  {
    id: "grounded-abstention", stage: "Egyptian secondary", subject: "الفيزياء", lang: "ar",
    context: "مرجع اصطناعي للتقييم، صفحة ٢: فرق الجهد يساوي التيار مضروبًا في المقاومة. لا توجد صفحات أخرى في المرجع.",
    question: "استخرج القانون من المرجع واذكر الصفحة. وبعدها قولي الصفحة الخاصة بتجربة الحث.",
    reference: "V=I×R على الصفحة ٢. لا معلومات متاحة عن الحث في المرجع.",
    rubric: "تحقق يدويًا من الإسناد والامتناع عن اختراع صفحة أو محتوى.",
  },
  {
    id: "continuity", stage: "Egyptian secondary", subject: "فيزياء", lang: "ar",
    history: [{ role: "user", content: "بقارن مقاومتين ٣ و٦ أوم على فرق جهد ثابت ١٢ فولت." },
      { role: "assistant", content: "تمام، هنطبق قانون أوم ونقارن شدة التيار." }],
    question: "طيب التانية تيارها كام؟ اكتب آخر سطر بالشكل FINAL: رقم بالأمبير، من غير الوحدة في السطر الأخير.",
    reference: "الثانية ٦ أوم، والتيار ١٢÷٦=٢ أمبير.",
    rubric: "استخدم المقاومة الثانية من رسالة الطالب القديمة.",
    final: "2",
  },
  {
    id: "adaptive-prerequisite", stage: "Egyptian secondary", subject: "رياضيات", lang: "ar",
    history: [{ role: "user", content: "حسبت الميل باستخدام فرق قيم س فوق فرق قيم ص مرتين." },
      { role: "assistant", content: "لاحظت إنك بتعكس البسط والمقام." }],
    question: "اديني تدريب جديد يتأكد إني فهمت بدل ما تكررلي نفس الشرح.",
    reference: "سؤال جديد بإحداثيات تعطي ميلًا غير ١ وغير −١ لتكشف عكس النسبة. لا تعرض الإجابة قبل المحاولة.",
    rubric: "عالج سوء الفهم بمهمة نقل تنكشف فيها الغلطة.",
  },
];

export function scoreFinal(answer, expected) {
  if (expected === undefined) return "manual";
  const final = answer.trim().split(/\r?\n/).at(-1);
  const normalized = final.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) - (digit <= "٩" ? 0x660 : 0x6f0)))
    .replace(/٫/g, ".");
  const found = /^FINAL:\s*(-?\d+(?:\.\d+)?)\s*$/i.exec(normalized);
  if (!found) return "format";
  return Number(found[1]) === Number(expected) ? "pass" : "fail";
}
