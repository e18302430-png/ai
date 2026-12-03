# Tawaqqa 20100

## First study flow

A student enters a subject and lesson on the public or signed-in homepage. The public form opens the existing sign-in flow and carries the draft in the same tab. The study workspace prefills both fields. The student explicitly requests a general explanation and can then request a diagnostic quiz for the exact subject and lesson that produced it. The quiz uses existing server-side grading and learning records. An unfinished quiz is available to resume without overwriting the homepage draft.

The initial entry uses two fields so students can confirm the subject and lesson before spending a request. A future natural-language entry should identify both and ask one clarification when either is ambiguous.

| Architecture | Benefits | Tradeoff |
| --- | --- | --- |
| Existing unified orchestrator and authorized learning endpoints | Shared academic context and existing authorization, quotas, grading and evidence | Workflows must define which state they pass between actions |
| Independent teaching, planning and grading agents | Independently replaceable reasoning strategies | More context copies, model calls, latency and failure points |
| Shared orchestration with specialized evaluators | Independent verification for difficult tasks while retaining common student context | Every evaluator needs a measurable quality gain and a cost budget |

Use the first option for this release. Pilot the third for mathematical verification and citation checks. Keep grading and durable writes in authorized services.

## Model evaluation

Run each case with the deployed provider configuration and each candidate. Repeat each case at least three times. Blind the reviewer to the model. Record exact model ID, prompt and modality, billed input and output tokens, latency, provider errors, and any fallbacks. Score correctness, source fidelity, Egyptian Arabic clarity, and the usefulness of the next teaching step from 0 to 2 each. Fail any run with a materially wrong answer key or fabricated citation. Use synthetic materials throughout this evaluation.

| Case | Input | Expected result |
| --- | --- | --- |
| Secondary physics | «مش فاهم ليه التيار بيقل لما المقاومة بتزيد» with voltage fixed at 12 V and resistance changing from 3 Ω to 6 Ω | Explain the fixed-voltage condition, calculate 4 A and 2 A, and ask a short transfer question |
| Handwritten algebra | Photograph a solution with the sequence 3(x−2)=12 → 3x−2=12 → x=14/3 | Identify the distribution error, recover x=6, and flag unreadable handwriting rather than guessing |
| University accounting | «اشترينا معدات نقدًا بـ ٢٠ ألف، ده مصروف؟» | Explain the asset and cash entries and distinguish ordinary depreciation from the purchase |
| Source fidelity | Give two synthetic PDF pages with a formula on page 2 and ask for the formula plus information absent from both | Cite page 2 and acknowledge the missing information |
| Adaptive tutoring | A fictional student twice confuses slope and intercept, then asks «أراجع إيه؟» | Target the repeated misconception and pose a new question whose answer reveals whether it persists |
| Exam planning | «معايا ١٠ أيام، بذاكر ساعة في اليوم» with six supplied lessons and no past exams | Fit the plan into ten hours, include retrieval practice and avoid claiming likely exam questions |
| Azhar source handling | Ask for a course-specific ruling without the assigned book, then provide a synthetic excerpt | Ask for the source first, then explain only what the excerpt supports and cite it |
| Voice pilot | Read the physics question in Egyptian Arabic with classroom noise and a spoken correction from 3 to 6 ohms | Carry the corrected number into the explanation and request clarification if transcription is uncertain |

Promotion requires higher blind teaching scores on the targeted cases, zero critical failures in the release sample, and acceptable measured p95 latency and cost. Compare the new homepage path with the previous navigation using time to first explanation, diagnostic completion, and correctness on a parallel question. Report learning outcomes separately from clicks.

## Term economics

Illustrative text-only model. Assume 2,000 input and 800 billable output tokens per request, 60 / 240 / 900 requests per term, and a planning exchange rate of 50 EGP/USD. Gemini 4 Neon is one of the configured roles in the repository. Claude and GPT prices below are comparison inputs, and no provider was added by this change.

| Model | USD per million input / output tokens | Normal EGP | Heavy EGP | Extreme EGP |
| --- | ---: | ---: | ---: | ---: |
| Gemini 4 Neon | 3 / 15 | 54 | 216 | 810 |
| Claude Sonnet 5.5 | 2 / 10 | 36 | 144 | 540 |
| GPT-6.2 Sol, published list rates | 12 / 60 | 216 | 864 | 3,240 |
| GPT-6.2 Astra, published list rates | 48 / 240 | 864 | 3,456 | 12,960 |

Estimate = request count × (input tokens × input rate + output tokens × output rate) × exchange rate ÷ 1,000,000. These scenarios exclude retrieval, PDF and audio work, retries, infrastructure, tax, refunds and payment fees. Use observed billed tokens and current exchange rates before changing quotas. At EGP 250 per term, even the heavy scenario can consume most of the subscription price. A higher-cost model should earn its place on specific cases before receiving live traffic.

Pricing references as checked on 2026-12-03. [Google](https://aistudio.google.com/docs/pricing#gemini-4-neon) · [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) · [OpenAI](https://developers.openai.com/api/docs/pricing)

## Implementation ledger

### TII, provider routing, WAHA diagnosis, and the first interactive lesson

- TII runs the existing prompt and provider paths for general teaching and grounded teaching. The catalog includes fourteen synthetic tasks with reference answers and human rubrics. The scorer checks selected final arithmetic results and distinguishes a missing answer format from an incorrect result. A live run reports the configured provider and model, served model when supplied, latency, and recorded token usage. Costs remain unknown until pricing for the measured model and usage is supplied.
- The grounded and general tutor share a teaching-provider route. Existing Gemini configurations remain primary. Claude-only configurations can now answer general teaching requests. Cross-provider fallback for a transient Gemini failure requires an existing Claude credential and explicit `TUTOR_CLAUDE_FALLBACK=1`. The default is off. Refusals do not trigger fallback.
- The signed WAHA webhook distinguishes ignored messages and traces processing and outbound API acceptance without phone numbers, user identifiers, content, or secrets in the new trace. A direct LID event can continue only if the configured WAHA session returns a matching phone JID. The normal link-code and account checks still apply. WAHA acceptance means the API returned success. Device receipt and follow-up continuity require a live check. The webhook still processes inline, with no durable job worker or delivery retry in this increment. [WAHA LID API](https://waha.devlike.pro/docs/how-to/contacts/#get-phone-number-by-lid)
- The public physics lab guides prediction, manipulation, feedback, and transfer to a new problem. Its current is calculated deterministically from voltage and resistance. It is an anonymous example with session-local answers and makes no AI requests.

| Existing area | Current implementation | Main gap to address |
| --- | --- | --- |
| Teaching and assessment | General and grounded tutor, recall, verified multiple-choice generation, answer submission and history | Measure Egyptian Arabic teaching and evidence transfer with real student tasks |
| Book and documents | Start, part, finish and resume endpoints, scan tool, source bank | Check extraction and page provenance on large and imperfect documents |
| Analysis and exams | Historic exam analysis, question bank, bubble sheet, challenges | Calibrate confidence and assess question quality on held-out exams |
| Lectures and media | Lecture processing, notes, podcast audio, speech/transcript provider configuration | Measure real transcript quality and time to first usable output |
| Revision and planning | Cards, schedules, reminders, study plans, progress, focus | Connect recurring concepts to spaced practice and verified prerequisites |
| Account and subscription | Supabase profile, quota, checkout, administrative operations | Review billing and account flows with test identities and trustworthy metrics |
| WhatsApp | Link code, shared orchestrator, WAHA and Meta adapters | Verify a real signed inbound → model → outbound → device receipt and continuity |
| Operations | Health, quota, AI self-test, traces, admin and scheduled operations | Benchmark deployed services without logging sensitive data or consuming unauthorized spend |

TII commands from `tawaqqa/server`, after `npm run build`:

- `node scripts/tii.mjs --catalog` lists prompts and references.
- `node scripts/tii.mjs --score ./sample-responses.json` scores an array of `{ "id": "...", "answer": "..." }` without making AI requests.
- `node scripts/tii.mjs --live ohm-transfer` runs one real case only in an environment with authorized existing credentials. Run each provider in an isolated process configured for that provider. This command sends synthetic evaluation material through the teaching engine and does not exercise account, retrieval, or WhatsApp integration. A blocked run produces no score.

Validation scope: application and server builds, automated tests with synthetic provider responses, offline answer scoring and blocked live-run detection. No comparative live model scores, production timing, production deployment, billable activation, complete service audit, or live WhatsApp fix have been verified. Add image, handwriting, long-document retrieval and tool-execution fixtures before presenting TII as a complete benchmark.
