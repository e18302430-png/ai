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
