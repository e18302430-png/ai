# Notes for Claude

- Before writing any video script, ad, hook, Reel or promo for توقّع, read `.claude/youtube/hooks.md`:
  **FIRST the «🧨 محرّك الانفجار — الدستور» section at the very top** (why the 113K hero exploded: the
  audience's anxiety, the 5 unbreakable principles, the one explosion formula, the product-hidden-in-advice
  rule, and fixing the comments weakness) — every explosion video is built on that formula; then
  the hook that performed best («استنى ✋»), the rules behind it, the hook families to rotate, the
  episode plan, and the results log (update it when the user reports numbers).
- For the next video, read `.claude/youtube/episodes.md` first: the approved style is «معاك ٨ ساعات»
  (ep2, countdown + suspense). The «ملفات الامتحان» case series is dropped: no Case 2.
  Don't ask him about style or offer options: write one strong video on that template.
- Two kinds of edit: page edit (animated, no face) vs personal edit (Ibrahim on camera + kinetic text, cutaways, cinematic touches): read `.claude/youtube/editing-styles.md` before editing.
- Every video must run on the curiosity-gap engine in `.claude/youtube/hooks.md` («🧲 محرّك فجوة الفضول»):
  the master loop, the rescue hook at 2.5–5 s, mini-loops every 6–9 s, a twist at ~60%, and the payoff
  in the last 5 s. Run its checklist before handing over any script.
- The user prefers replies in Egyptian Arabic, detailed and step by step.
- Viral content engine lives in `.claude/youtube/engine/` (100 hooks, 10 templates, 30-day plan, results system).
  When Ibrahim sends a single video idea, follow «الوضع المستمر» in `engine/06-results-system.md` §٦.
- Video craft skills (added 14 Dec 2026, sources/licences in `.claude/skills/VIDEO-CRAFT-SOURCES.md`): `video-shotcraft` (shot cards + pacing/sound rules only,
  don't use its "ask which mode" gate), `audio-beat-sync` (librosa, `tawaqqa/video/tools/voice_cues.py`), `manim-clips`, `rapier-physics-bake`
  (`tools/rapier_bake.mjs`), `pixelfx`, `blender-mcp-setup` (Ibrahim's machine only). Use them only where they serve the story.
- Instagram skills `ig-*` (reel, caption, carousel, story, plan, viral, audit, reply, repurpose, human) also added; Arabic hook rules in hooks.md win over their English hook bank.
- Skills/agents batch 2 (14 Dec 2026, sources in `.claude/skills/AGENT-SKILLS-SOURCES-2.md`): 19 `ecc-*` skills (React/Vite/TS, a11y, OWASP audit, e2e, migrations, growth, video), `find-skills`, and 16 subagents in `.claude/agents/agency-*`. Not installed on purpose: OmniRoute, claude-mem, caveman, rea (reasons in that file).
- `viral-video-analyzer` (16 Dec 2026): takes apart competitor viral videos on Ibrahim's computer only; he sends transcript.srt + first frames, you extract patterns into hooks.md.
