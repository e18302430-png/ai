# ECC skills (installed 13 Dec 2026, requested by Ibrahim)

Source: https://github.com/affaan-m/ECC (MIT, see ECC-LICENSE), commit 4adeee6732a12d1540f49a4d50a38ce8c97f9a53.
Only six skills were copied, the ones that serve «مخ توقّع» (AI once at upload, everything after without AI).
The full ECC harness (hooks, agents, 300+ skills) was NOT installed: its hooks would run on every tool call here.

| Skill | Used for |
|---|---|
| ecc-regex-vs-llm-structured-text | rule-first extraction; the LLM only for the low-confidence edge cases |
| ecc-content-hash-cache-pattern | same file content ⇒ same analysis/brain, never paid twice |
| ecc-cost-aware-llm-pipeline | route by task; budget; AI only where nothing else can do it |
| ecc-prompt-caching-strategy | stable prefixes when AI is called |
| ecc-postgres-patterns | material_chunks / brain tables, indexes, RLS |
| ecc-recsys-pipeline-architect | "what to study next" ranking without AI (Source→Filter→Scorer→Selector) |

## Batch 2 (14 Dec 2026), from commit a708b41 (same MIT licence)

Standalone skills only (no hooks, no harness references), each renamed with the `ecc-` prefix:

| Skill | Used for in توقّع |
|---|---|
| ecc-react-patterns, ecc-react-performance, ecc-vite-patterns, ecc-typescript-patterns | `tawaqqa/app` (React 19 + Vite + TS): faster pages on weak phones |
| ecc-frontend-a11y, ecc-make-interfaces-feel-better | RTL Arabic UI, readable for students, polish |
| ecc-web-perimeter-owasp-2025-audit, ecc-error-handling | protect student data and payments; no crash screens |
| ecc-e2e-testing, ecc-ai-regression-testing | Playwright checks of signup/upload; keep AI answers from regressing |
| ecc-database-migrations | Supabase migrations that never drop old student data |
| ecc-seo, ecc-short-video-distribution, ecc-content-engine, ecc-marketing-campaign, ecc-growth-log, ecc-product-lens | growth and the YouTube/Reels engine (alongside `.claude/youtube/`) |
| ecc-manim-video, ecc-video-editing | video craft (alongside `manim-clips` and Remotion) |
