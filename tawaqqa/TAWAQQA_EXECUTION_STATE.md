# TAWAQQA — Execution State

Updated after each phase of the «Cognitive OS» directive. Rule: nothing old is deleted; new behaviour sits behind a flag.

## Current phase: P0 (stability + first experience)

### Real audit (from expert reports 30, 31, 32)
- Signups ≫ first value: 239 sign-ups → 56 analyses (expert 30). 9 screens and 9 decisions before first value.
- Free AI quota runs out daily (Gemini 20/day/model); photos and scans used to need Gemini only.
- Email code was auto-sent when the email didn't work.
- Azhar sample papers: the PDF text layer is unreliable, so a page renderer is needed (expert 32). Azhar is out of scope this phase.

### Done (deployed = live on /api/health)
| Item | Commit | Status |
|---|---|---|
| Bac guide: one block, one button, official links | 3cee868, 69c67eb, 4153ee1 | deployed |
| First-run fixes: in-app escape, no promise intro, password "exists" path, one thing on empty Home | 1256e73 | deployed |
| Free vision brain (OpenRouter/NVIDIA/Groq/GitHub vision, shrink photos, scanned-PDF pages) | daa79e9 | deployed |
| Vision: one time budget per page (stuck model can't hang an upload) | 03f949f | branch, not deployed |
| First question «إيه أكتر حاجة مضايقاك في المذاكرة دلوقتي؟», 8 choices, no AI on tap | this commit | branch, not deployed |

### First question: choice → action (none calls a model)
| Choice | Action |
|---|---|
| مش عارف أبدأ / بذاكر ومش بفهم / معايا ملف | open upload («صوّر أو ارفع»); the file is kept and queued if AI is down |
| امتحاني قرب / متراكم عليا المنهج | countdown plan «فاضلّك كام ساعة؟» (rule-based, lib/hoursPlan) |
| بنسى اللي بذاكره | focus timer 25 min + recall from memory |
| عايز أعرف مستوايا | grade calculator |
| عايز أراجع مادة | files/exams bank (browse) |

- Shown only to: a Thanaweya/Bac student, in Arabic, with no material and nothing queued. Azhar and university students keep the old empty state.
- Measured with: `first_ask_shown`, `first_ask_<id>`, `first_ask_go_<id>` (visits table).
- Off switch: `FIRST_ASK = false` in `app/src/screens/Home.tsx`.

### Not yet audited (P0 items still open)
- Stuck requests / duplicate calls / timeout+retry end to end (only vision has the per-page deadline so far).
- Saving the student's question when the AI fails (check the aiQueue path for «اسأل»).
- Zero-AI survival list (Ch.17): which of the 20 services work today with all models down.
- Cost limits per student per day.
- Upload fixes.

### Tests run (this phase)
- server: tsc clean, vitest 451 passed (vision deadline test included).
- app: tsc clean, vitest 201 passed (firstAsk tests), vite build OK.
- Phone screenshots (mock harness): 8 choices render; «امتحاني قرب» → 24 h plan renders with no subject and no errors.

### DB changes
- None in this phase.

### Rollback
- First question: `FIRST_ASK = false`. Vision budget: revert 03f949f.

### Open owner decisions
- Store sample-paper text, or links only?
- Religious subjects: links only?
- Ministry papers: does the owner upload them by hand?
- Reword «🔮 هييجي إيه في الامتحان؟» / «🔥 هييجي غالبًا»?
- Keys: Redeploy on Vercel with the exact names, then health re-check.

### Next step
Audit the «اسأل» failure path (question saved + answered later), then the Zero-AI list.
