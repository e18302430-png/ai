# Skills/agents batch 2 (14 Dec 2026, requested by Ibrahim: «ثبت هذه المهارات وشوف الصالح منها لمنصة توقّع»)

| Repo | Commit | Licence | Taken | Why |
|---|---|---|---|---|
| vercel-labs/skills | 5a66678 | MIT | `skills/find-skills` → `.claude/skills/find-skills` | finds and installs more skills when a task needs one. The CLI itself is not needed here |
| affaan-m/ECC | a708b41 | MIT | 19 standalone skills (see ECC-SKILLS-SOURCE.md, batch 2) | React/Vite/TS, security, tests, migrations, growth, video |
| msitarzewski/agency-agents | dca2ec4 | MIT | 16 agents → `.claude/agents/agency-*.md` (names re-slugged for Claude Code) | marketing (TikTok, Instagram, Shorts editing, growth, ASO, SEO), product (feedback, nudges), testing (reality check, a11y), engineering (code review, minimal change, privacy) |
| cheaper-inference/OmniRoute | e78369b5 | MIT | nothing | a gateway that pools free tiers and markets turning subscriptions into "free" API access, which risks breaking provider terms, can get keys banned, and needs its own always-on server. توقّع already has its own free chain (`ai-chain`). Use it only as a list of official free tiers to read |
| thedotmack/claude-mem | 3eab016 | Apache-2.0 | nothing | needs a background worker plus hooks on every tool call; this cloud container is wiped each session. Project memory already lives in CLAUDE.md + `.claude/youtube/` + TAWAQQA_EXECUTION_STATE.md |
| JuliusBrussee/caveman | c5fea1e | Apache-2.0 | nothing | makes Claude answer in clipped "caveman" speech to save tokens: the opposite of the detailed Egyptian Arabic replies Ibrahim asked for, and dangerous if it leaked into student answers |
| morluto/rea | 8484551 | MIT | nothing | reverse-engineering apps/binaries: no use for the platform and a legal risk if pointed at competitors |
