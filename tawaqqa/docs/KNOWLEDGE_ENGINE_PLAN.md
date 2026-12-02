# Knowledge Engine & Zero-Upload — deliverables (plan gate) + slice 1 status

## 1. Existing architecture assessment (observed in the repo)
- **App**: React 19 + Vite (`tawaqqa/app`), RTL Arabic-first design system in `index.css`.
- **Server**: Express/TS (`tawaqqa/server`) bundled to one Vercel function (`scripts/build-vercel.mjs`, 300 s, daily cron).
- **Data**: Supabase Postgres with RLS + Auth (email OTP, Google) + Storage (`uploads`, `bank`, `receipts`). Migrations `supabase/migrations/0001…0014`; live schema reported by `/api/health → schema`.
- **AI**: Gemini via `ai-gemini.ts` (structured JSON with zod schemas, retries, model fallback), Claude kept as code path. Shared academic brain `agent/orchestrator.ts` (website tutor + WhatsApp).
- **Course identity today** = one `analyses` row (result JSON with ranked topics, mock exam, flashcards) — plan, mistakes notebook, tutor, conversations and WhatsApp all key on it.
- **Shared, consented content already exists**: the exam/lecture **bank** (`exam_bank`, moderated by admins, contributor declaration).
- **Curriculum catalog** exists as static JSON (`app/src/lib/catalog-data.json`, `subjects.ts`): Thanaweya grades/tracks incl. Baccalaureate, Azhar tracks, 118 universities, faculties, faculty subject lists. It is **not** a lesson-level curriculum and has no source/verification metadata.
- **There is NO RAG today**: no text chunks, no embeddings, no vector index. Uploaded files are deleted after analysis (stated in the privacy policy). Analytics use the `activity` table.

## 2. Database change proposal (not applied yet — waits for decisions in §9)
Additive tables (RLS on; shared tables readable by everyone only when `status='published'`, writable by admins only):
- `curriculum_nodes(id, parent_id, system['thanaweya'|'azhar'|'bac'|'university'], academic_year, level_kind['grade'|'track'|'university'|'faculty'|'department'|'course'|'term'|'unit'|'chapter'|'lesson'|'topic'|'objective'], name_ar, name_en, version, source_id, verification['unverified'|'verified'|'outdated'], verified_at)` — flexible hierarchy; system and academic year are part of every row so curricula never mix.
- `knowledge_sources(id, name, url, category, system, academic_year, license_status['unknown'|'link_only'|'permitted'|'denied'], last_checked_at, ingestion_status, verification, notes)` — admin registry.
- `knowledge_items(id, node_id, kind['explanation'|'summary'|'definition'|'formula'|'example'|'mcq'|'essay'|'problem'|'misconception'|'objective'], body, source_id, status['draft'|'processing'|'pending_review'|'verified'|'published'|'rejected'|'outdated'], version, created_by, reviewed_by)`.
- `knowledge_gaps` = a **view** over `activity` rows with `action='learn'` (subject/lesson students asked for) joined to `curriculum_nodes` coverage — no new write path.
- Phase 3 only, after a source is *permitted*: `knowledge_chunks(item_id|document_id, page, text, embedding vector(N))` with pgvector; personal chunks keyed by `user_id` with owner-only RLS, shared chunks by `node_id`.

## 3. Knowledge engine architecture
Three layers, separately filtered, all reached through the existing orchestrator:
1. **Student personal** (their analyses, uploads, conversations, mistakes) — owner-only.
2. **Approved shared library** (bank items + `knowledge_items` with status `published`) — everyone, filtered by system/year/track/course.
3. **General knowledge** (model) — always labelled «شرح عام — مش من ملفاتك ومش متراجع على الكتاب أو المقرر الرسمي».
Retrieval order 1 → 2 → 3; the answer label states which layer was used. Percentages/«اتسأل X من Y» appear only with real exam evidence.

## 4. Source ingestion strategy
- Registry first, ingestion second: a source row starts `license_status='unknown'`, `ingestion_status='manual'`, `verification='unverified'`.
- The three candidate portals (studentbooks.moe.gov.eg, mtrl.azhar.gov.eg, scu.eg) **could not be reached from this build environment** (outbound connection refused) — nothing about their terms or structure is asserted. They must be inspected from a normal browser by the owner/admin.
- Allowed operations per license: `link_only` → store title/metadata/URL; `permitted` → download through official links, parse (PDF with page numbers), chunk, embed, admin review, publish. Never bypass logins, captchas or paywalls; no crawling.

## 5. Copyright & permission strategy
- Ministry/Azhar books: **owner decision required** (§9). Default until then: link + metadata only.
- University material: only from contributors who declare ownership/permission (same declaration as the bank), moderated before publishing.
- Private student uploads are never promoted to shared knowledge without the student's explicit opt-in and admin review.

## 6. Zero-upload UX (slice 1 — implemented)
- Home card **«🚀 ذاكر دلوقتي — من غير ما ترفع أي ملف»** → screen `screens/Learn.tsx`:
  subject chips from the student's own stage (profile place → Thanaweya/Baccalaureate/Azhar track or faculty), free-text subject, lesson field, and actions:
  📖 explain a lesson · 🎯 6-question diagnostic quiz (keys cross-checked by the blind re-answer) · 🧠 key concepts · 📅 plan built **from the student's own lesson list** (no AI, no invented syllabus) · 💬 ask the tutor.
- Every AI output is prefixed with the general-knowledge label; quiz shows a coverage note; Azhar sharia subjects are **book-only** (blocked in general mode, pointed to «لخّص كتابك»).
- WhatsApp: a linked student with no analysed subject now gets the same labelled general answer instead of "upload first".
- Cost: each action = one tutor question (free users: 5 welcome + 1/day) — a free student can complete at least one action.

## 7. Security & privacy plan
- Same identity, quota and blackout guards for every channel (orchestrator). Sharia guard on server and client.
- `learn` events logged to `activity` (subject/lesson only, no free text) for gap analytics.
- Shared-content tables writable only by admins (service role / is_admin), readable only when published.
- No private content in shared retrieval; pgvector rows carry owner/node scope enforced by RLS.

## 8. Roadmap
| Phase | Scope | Status |
|---|---|---|
| 1 | Audit, this document | DONE |
| 2a | Zero-upload Learn screen + general mode in orchestrator + WhatsApp no-material path + tests | IMPLEMENTED · TESTED (unit + browser, demo AI) |
| 2b-identity | Stable curriculum/subject/lesson keys on learning attempts; scoped profile aggregation and tutor evidence | IMPLEMENTED IN CODE · MIGRATION 0019 APPLIED · SERVER CI PASSING |
| 2b | Full lesson-level curriculum hierarchy and reusable knowledge items | PROPOSED — requires verified syllabus sources and academic-year decisions |
| 2b-slice | Generate diagnostic/remedial quizzes from a student-selected, admin-approved PDF in the existing exam bank; enforce subject/faculty match, 15 MB / 50-page limits, prompt-injection isolation, and preserve source provenance with each saved question | IMPLEMENTED IN CODE · SERVER CI PASSING |
| 2b-registry | Source provenance/rights registry + admin create/review controls, verification and official-origin audit | IMPLEMENTED IN CODE · DB MIGRATIONS 0017–0018 APPLIED · CI PASSING |
| 3 | Permitted-source ingestion (PDF pages → chunks → pgvector), page citations | NOT YET IMPLEMENTED |
| 4a | Admin knowledge coverage view from real learn activity + approved/pending bank metadata; existing bank moderation remains the review workflow | IMPLEMENTED IN CODE · SERVER CI PASSING |
| 4b | Lesson-level gap reports, answer feedback workflow, and source-to-curriculum mapping | NOT YET IMPLEMENTED |
| 5 | Accuracy/permission/OCR tests per system, incremental deploy | NOT YET IMPLEMENTED |

## 9. Decisions needed from the owner
1. May official ministry/Azhar book text be copied and indexed (after checking each portal's terms), or link + metadata only?
2. Onboarding: keep the required name/phone/governorate (current policy) and add the subject step after it — confirm.


## 10. Approved-bank grounded practice — incremental slice
- Learn can list approved PDF sources from the existing exam bank for the selected subject (and university faculty), then let the student choose one before generating a diagnostic or remedial quiz.
- Server fetches the exact bank item only when its status is approved; it verifies level, subject, and university faculty, accepts PDF only, and limits the input to 15 MB and 50 pages.
- The model is instructed to ground every question, key, and explanation in the attached document, treat document text as untrusted data (not instructions), and refuse to invent if the source does not support enough questions. Demo/mock mode never pretends it has read a source file.
- Source label, year, kind, and admin-set official flag are stored in each question's JSON and flow into saved answer evidence and resumed attempts. Cloud results are enriched from the stored question JSON so the existing atomic-answer RPC does not discard concept/source metadata.
- This is direct, student-selected source use — not RAG, not an automated crawl, and not official textbook indexing. Page citations and chunk retrieval remain future work. The source registry now exists separately; ministry/Azhar permission review remains a manual prerequisite before copying or indexing protected material.

## 11. Admin knowledge coverage — incremental slice
- The Admin panel now includes a Knowledge Center tab that compares the last 1,000 recorded `learn` activity events with up to 200 latest approved bank rows and up to 200 pending rows.
- It surfaces the most-requested subject/track combinations, number of approved metadata matches, and official-flagged source count. It explicitly labels this as an approximate signal, not proof that a curriculum or individual lesson is fully covered.
- Existing Bank Admin moderation remains the approval gate; the dashboard does not automatically approve uploads or mark sources official.
- The activity query is protected by the existing `activity` admin-only RLS policy; bank reads/writes continue through the existing admin-only `exam_bank` RLS policy.
- Migrations `0017_knowledge_source_registry.sql` and `0018_knowledge_sources_admin_policy.sql` are applied to the connected Supabase project. The source registry is implemented as `knowledge_sources` with HTTPS URLs, publisher/owner, academic scope, separate rights and verification states, official-origin verification, reviewer identity/timestamp, and optional linkage to an exam-bank item. Admin-only server routes create, list, verify, reject, and flag verified official origins. Claims of open licence, permission, or public-domain status require a recorded evidence reference.
- The registry does not grant reuse rights: an official-origin flag is separate from the rights status. Until permission is verified, the safe mode is link + metadata only. The table is RLS-enabled and granted only to the server `service_role`; normal browser roles cannot query it directly.
- Still missing: normalized curriculum node IDs and lesson-level curriculum structure, lesson-level citations/coverage, pagination beyond the current bounded samples, and student answer feedback.

## 13. Curriculum catalog hierarchy — initial implementation

- `app/src/lib/curriculumCatalog.ts` builds a typed parent-child navigation tree from the existing school catalog: system → grade → track → subject, including the existing Azhar track list.
- It also builds the selected university → faculty → year → generic subject-suggestion path from the student's saved choice. The general university directory deliberately keeps university and faculty directories separate because the source catalog does not prove which faculty belongs to every university.
- Every node is marked `catalog_only`; no lesson/chapter nodes are fabricated. University faculty subjects carry explicit scope notes because they are generic suggestions, not verified university/year-specific syllabi.
- Unit tests verify stable identity keys, parent integrity, and these scope boundaries. This is a navigation layer only; source-backed official curriculum ingestion and lesson-level verification remain future work.

## 12. Learning memory — phase 1 implementation
- Additive migration `0015_learning_attempts.sql`: stores quiz attempts, per-question answers, final score and feedback; existing student data is untouched.
- Answer keys and explanations are withheld from the browser until the server records the answers. Each choice is persisted; the final answer triggers server-side scoring.
- Cloud mode stores attempts in Supabase under the authenticated user; local/demo mode uses an in-memory adapter for tests only.
- Migration `0016_atomic_learning_answers.sql` serializes answer writes with a row lock and grades inside one Postgres transaction, preventing concurrent requests from overwriting one another. Migrations 0015–0016 are already applied to the connected Supabase project.
- Migration `0019_learning_attempt_curriculum_keys.sql` adds nullable `curriculum_key`, `subject_key`, and `lesson_key` columns plus a per-student lookup index. It is applied (`schema_version = 19`); it does not rewrite or delete legacy attempts.
- New zero-upload Learn attempts receive stable track/faculty/year keys and normalized subject/lesson keys. The learning profile groups by these identities, so same-named subjects in different tracks do not merge. Legacy rows receive deterministic fallback keys at read time.
- Website tutor learning evidence now matches normalized subject identity and, when available, the student’s selected curriculum. WhatsApp can infer the same curriculum from the saved profile place.
- These are stable comparison keys, not a verified lesson-level syllabus catalogue. Full curriculum nodes still require verified academic-year sources.
- Repeated-mistake aggregation and confidence-aware mastery recommendations remain evidence-based; one wrong answer alone is not treated as a lasting weakness.
