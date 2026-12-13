# 32 — Knowledge Engine: what exists, and the smallest real Phase 1

**Date:** 2026-12-13 · **Type:** read-only research. This document is the only change: no code, no migrations, no commits.
**Input:** the CEO's spec "TAWAQQA — NATIONAL EDUCATIONAL INTELLIGENCE ENGINE".
**Constraints taken as given:**
- AI is free only: OpenRouter, NVIDIA, Cloudflare Workers AI and Z.ai work. Gemini's free tier runs out daily.
- The owner applies migrations in the Supabase SQL editor.
- The sandbox network is restricted.
- Copyright is respected: link and metadata only unless a source is licensed.
- No data or features are ever deleted.

> The numbered spec text is **not in the repo** (a grep for it found nothing). The 18 sections below follow the order of the items in the brief I was given, so **the numbering is inferred**. Section titles are mine, not the CEO's.

---

## 0. Findings that change the plan (measured here, not assumed)

1. **Many official PDFs have a text layer that is not trustworthy.**
   - I fetched 7 of the 97 Azhar sample papers into the scratchpad (feasibility only; nothing was stored in the repo or DB) and read them with `unpdf`, the library the app already uses.

   | Sample (model 1) | Pages | Text layer after `NFKC` | Verdict |
   |---|---|---|---|
   | اللغة الانجليزية | 8 | Clean English | ✅ usable as is |
   | تاريخ / فلسفة ومنطق / نحو | 8 / 8 / 8 | Arabic **presentation forms** («ﺍﻟﺘﺠﺮﻳيب»), so raw text never matches a search. After `.normalize("NFKC")` it is mostly readable, but with residual errors: «يف» for «في», «الثاين», swapped letters («الأوسرتاكا»), missing spaces («يقابلزاوية»). Page 1 has a mojibake header (`ü@æbzn…`). The Quranic quotation in نحو is garbage (`\u0001u\u0001t…`). | 🟡 usable for search **only after normalisation**; not quotable verbatim |
   | الجبر | 8 | Letters remapped («الثننوي», «نظنم البكنلورين»). The math is lost («–ت+ت–ت+11ت», «039 ๐»). | ❌ needs OCR |
   | العلوم المتكاملة / البرمجة والذكاء الاصطناعي | 8 / 4 | Question pages have **no text at all**. The only embedded images are decorations (a black bar, «هذا الجزء غير مخصص للإجابة»). | ❌ needs OCR from a **rendered** page |

   - Search test on the history page:
     - «الحضارات» matched only after NFKC (raw text: no match).
     - «الإنسان» and «الكتابة» still failed, because words are glued together («اقطاعمعرفهالكتابه»).
   - **So, by file: 1/7 clean, 3/7 usable after normalisation, 3/7 need OCR.** This rests on 7 of 97 files, so treat it as indicative only.
   - All of these files **pass** the app's current "has a text layer" heuristic (`< 40 chars/page` in `materialBrain.ts:19` `fileText` and in `engine.ts` `scanPages`). That check would treat the broken text as good.
   - **Per-page gate, calibrated on the same 7 files** (52 pages). Ratios are measured on letters only, after NFKC, with dot leaders, digits and punctuation removed:
     - Pass: Arabic-or-Latin share > 0.8, control characters < 2 %, no mojibake run, tokens longer than 14 letters < 20 %.
     - The gate correctly sends to OCR every cover and instructions page with the mojibake header or glued words, and the نحو pages that carry Quranic glyph fonts (6 of 8 pages).
     - It **passes the الجبر pages even though their math is lost**, and it cannot see remapped letters («الثننوي»). So the gate also needs a **subject rule**: math and science papers always go to OCR.
     - Result: about **15 of 52 pages (~30 %)** are question pages whose text layer is usable for search: English p2–6, history p3–7, philosophy p3–7. About 25 pages need a rendered-page OCR. The rest are blank «مسودة» or answer-sheet pages.
     - These thresholds come from 7 files. Recalibrate them on the full set before trusting them.
   - **Search recall on the history page after NFKC was 1 of 4 test queries** (glued words). Full-text search alone on these papers is **unproven**; that is why `pg_trgm` is part of the Phase 1b migration (§2).
2. **The existing free OCR path cannot read these PDFs.**
   - `scanImages.ts:54` `pdfPageImages` pulls the **biggest embedded picture** on each page ("no AI, no canvas"). That works for phone-scanned lectures.
   - These papers are vector PDFs: their glyphs are broken or turned into outlines.
   - On the العلوم المتكاملة and البرمجة files, `pdfPageImages` returned small images (5–81 KB). The two I viewed were decorations: a black bar, and «هذا الجزء غير مخصص للإجابة». The other 9 extracted images were not viewed. Their small size suggests they are not page scans, but that is not verified.
   - Reading them needs a **page rasterizer**, for example `unpdf`'s `renderPageAsImage` with `@napi-rs/canvas`. That is a new native dependency, and whether it builds on Vercel has **not been checked**. → MISSING, and an owner decision (§4 C).
3. **Which free "eyes" actually exist.**
   - `ai-chain.ts:592` `VISION` lists groq, github, the OpenRouter `:free` vision models (gemma-3-27b, mistral-small-3.2, llama-4-maverick, qwen2.5-vl-72b) and NVIDIA (llama-4-maverick; inline images up to about 180 KB, shrunk to fit).
   - With the keys that work today, the effective eyes are **OpenRouter free models + NVIDIA**. Cloudflare and Z.ai are wired only for text chat, not vision.
   - Accuracy of these models on Arabic **math** pages has **not been measured**.
4. **Sharia subjects are 9 of the 20 groups (42 of the 97 PDFs)**, including «القرآن الكريم» and «الحديث». The app already keeps them **book-only** (`SHARIA_RE`, `index.ts:1603` and `index.ts:1694`). Phase 1 keeps them **link-only**: no OCR, no generation, no tutoring from them. A free model misquoting Quran or hadith is not an acceptable risk.

---

## 1. Inventory: the spec mapped to the repo

Legend: **EXISTS** = in code and reachable by users · **PARTIAL** = a real piece exists but not what the spec asks · **MISSING**.

| # | Spec item (inferred numbering) | Status | Where (file:line) and what is missing |
|---|---|---|---|
| 1 | Verified knowledge base of official curricula (Thanaweya + Baccalaureate, grades 1–3, 2026/27) | **PARTIAL** | Static catalogue: `app/src/lib/catalog-data.json` and `curriculumCatalog.ts` (system → grade → track → subject, every node `catalog_only`). Baccalaureate facts with sources and a date: `app/src/lib/bacFacts.ts:31` `SOURCES`. **Missing:** lesson/unit level, per-node source and verification, academic-year versioning. `KNOWLEDGE_ENGINE_PLAN.md §2` proposes `curriculum_nodes`, but it was never applied. |
| 2 | Official sample papers (نماذج استرشادية) | **PARTIAL** | `app/src/lib/azharModels.json`: 97 Azhar 1st-secondary term-1 2026/27 PDFs, 20 subjects, **link-only**, `checked: 2026-12-13`. Shown in `app/src/ui/BacGuide.tsx` (landing). Ministry pages are linked only (`bacFacts.ts:46` `MODELS`). **Missing:** these links are not in the DB, not per student subject in Learn, not on Telegram, and have no hash or version. |
| 3 | Past exams | **PARTIAL** | The exam bank (`server/src/bank.ts`, `exam_bank`): student or admin uploads, admin approval, an `official` flag, `similarExams` (bank.ts) joins approved past exams to an analysis. **Missing:** a systematic official past-exam corpus. |
| 4 | Exam specifications (مواصفات) | **MISSING** | No table or document type. `bank.ts` `BankKind` has `syllabus`, but nothing for specs. |
| 5 | Ingestion: discover → verify → download only permitted files | **PARTIAL (registry only)** | `0017_knowledge_source_registry.sql`: `knowledge_sources`, with `rights_status` ∈ {unknown, link_only, open_license_verified, permission_granted, public_domain_verified, restricted}, `permission_evidence`, `verification_status`, `official` (which requires verification). Admin routes: `index.ts:2208–2294`. Admin UI: `Admin.tsx:594` `KnowledgeSources`. **Missing:** any fetcher or downloader, discovery, and the gate that maps rights to allowed operations. |
| 6 | SHA-256 dedupe | **PARTIAL (other domains)** | Analysis share key: `sharedAnalysis.ts` `shareKey` (SHA-256 of the files). Read-once scan memory: `engine.ts:160` `readKey = rd|hash`. Per-page fingerprints: `books.ts` `fingerprintPages` and `compareEditions` (edition diff). Brain packs keyed by content hash: `brainStudy.ts` `packKey`. **Missing:** a per-document hash for knowledge sources. |
| 7 | OCR for scans | **PARTIAL** | `engine.ts:161` `readScansOnce` → free vision `ai-chain.ts:606` `chainVisionText`, 3 pages at a time, at most 12 pages per PDF (`FREE_SCAN_PAGES`), remembered by hash. Works only for **embedded-photo scans** (§0.2). **Missing:** a rasterizer for vector PDFs, a per-page quality gate, and NFKC normalisation. |
| 8 | Resumable background jobs + error log | **PARTIAL (pattern exists)** | `agent/analysisQueue.ts`: `enqueue` (:37), `processNext` (:97), `kick` (:151), backoff of about 24 h, stale-run recovery, `MAX_KILLS`. The worker route is `index.ts:3064` (`CRON_SECRET`). There is a daily cron (`scripts/build-vercel.mjs:64–68`; Hobby allows 1 per day) and an app-ping heartbeat (`index.ts:1351`). Book jobs are split into page parts (`books.ts` `planParts`). **Missing:** an ingest queue and a per-document error log. |
| 9 | Supabase tables + RLS | **PARTIAL** | Server-only, RLS-on pattern in 0017/0018 (service_role grant + `is_admin()` policy) and 0033 to 0039. `material_chunks` (0039) has an owner-only select policy. **Missing:** shared official-document and page tables. |
| 10 | RAG: hybrid search + metadata filters | **PARTIAL (personal only)** | `0039_material_brain.sql`: `material_chunks` with a `tsvector('simple', norm)` + GIN index, and the RPC `match_material(user, analysis, words[])`. Server side: `materialBrain.ts` `chunk` (:40), `remember` (:54), `search` (:78), `asContext`. Normaliser: `fromMaterial.ts` `words()` (no NFKC). Tutor use: `orchestrator.ts:141`. **Missing:** a **shared** official corpus, mandatory system/grade/term/year filters, trigram (`pg_trgm` is not installed in any migration), and embeddings (pgvector is not installed). |
| 11 | Citations with page numbers; never mix grades or systems | **PARTIAL** | Answers cite the **file name** only (`materialBrain.ts` `asAnswer` «— *file*»; `TurnResult.sources`). Scans carry `--- صفحة N ---` markers (`engine.ts` free OCR) but these are not stored per page. Bank quizzes carry source label, year and kind per question (`KNOWLEDGE_ENGINE_PLAN.md §10`). Curriculum keys on attempts come from 0019. **Missing:** page-level citations and enforced scope filters. |
| 12 | Exam intelligence: topic frequency heatmaps with confidence, no "we know the next exam" | **PARTIAL + wording risk** | Per-student analysis: `schemas.ts:190` `probability` ("0.05..0.95, never certainty"), `times_asked`, `exams_seen`, `confidence` + `confidence_reason` (:227). Shown as a map in `Result.tsx:210`. **Wording risk:** user-facing copy says «🔮 هييجي إيه في الامتحان؟» (`Result.tsx:210`), «🔥 هييجي غالبًا» (`Result.tsx:243`, `fromMaterial.ts:48`), and the Telegram menu has «🔮 إيه اللي هييجي؟» (`telegram.ts:36`). These read as claims about the next exam. **Missing:** cross-paper frequency over official papers. |
| 13 | Exam generator | **EXISTS (general + per material)** | `engine.ts:1039` `generalQuiz` (optionally grounded on an approved bank PDF, with keys cross-checked by `verifyMcqKeys`), `engine.ts:903` `generateQBank` + `index.ts:1254`, mock exams in the analysis, and brain packs (`brainStudy.ts`). **Missing:** generation grounded on official sample-paper pages with a citation, and "same blueprint as the official model". |
| 14 | Student journey without uploads | **EXISTS** | `app/src/screens/Learn.tsx` (zero-upload explain, diagnostic, concepts, plan, tutor; scope from the profile place at `Learn.tsx:28–34`, which sends `curriculumKey` like `azhar:az1:general` and `subjectKey = curriculumSlug(English name)` at `Learn.tsx:81`). Approved bank PDFs for the subject are already listed in Learn (`Learn.tsx:99–109`, `bankSearch`). The bank browser screen is `app/src/screens/Bank.tsx` (199 lines, not read in detail). Route `index.ts:1594`. Labelled general knowledge: `engine.ts:1006` `generalLabel`. Orchestrator `generalTurn` (`orchestrator.ts:254`). **Missing:** official papers surfaced for the student's own subject. |
| 15 | Chat channel → **Telegram** | **EXISTS** | `agent/telegram.ts` (webhook `index.ts:926`, link code `:1024`, menu `telegram.ts:33–40`, native quiz polls `toTgPoll`), the shared brain `orchestrator.ts:109` `academicTurn`, study commands (`studyCommands.ts`), and the exam-rush quizzes (`examRush.ts`). **Missing:** official-paper listing and cited answers. |
| 16 | Admin «Educational Intelligence Center» | **PARTIAL** | `Admin.tsx:510` `KnowledgeCenter` (demand from `learn` activity vs approved/pending bank) and `Admin.tsx:594` `KnowledgeSources` (registry create/verify/reject). **Missing:** ingest status, per-document page quality, error log, cost meter for ingestion. |
| 17 | Periodic refresh + versioning | **PARTIAL** | Edition diff for books (`books.ts` `compareEditions`), daily cron, `schema_version` in `app_meta`. **Missing:** re-checking source URLs, version or `supersedes` on documents. |
| 18 | Cost controls | **EXISTS (for student AI)** | Free-first chain (`ai-chain.ts:175`, «المجاني الأول»), breakers and rests, `ai_usage` (0035), `budget.ts`, quota per channel, `ai_cache`, the read-once scan memory, analysis sharing. **Missing:** a per-day ingestion budget. |

Short version: the **plumbing** exists (registry, rights states, free vision chain, Postgres FTS, queue pattern, Telegram, Learn, admin tab). What is **missing** is the shared official corpus: documents → pages → scoped search → page citation.

---

## 2. Phase 1: the smallest real slice

### Principle
Phase 1 must give students something real **even if the owner keeps everything link-only**. Text storage is a per-source switch the owner turns on (`rights_status`), not a precondition.

### Scope keys: reuse the app's own keys (checked)
Learn already sends a scope with every request:
- `curriculumKey`: for an Azhar first-secondary student this is `azhar:az1:general` (`Learn.tsx:31`; tracks in `app/src/lib/subjects.ts:85–91`).
- `subjectKey = curriculumSlug(English subject name)` (`Learn.tsx:81`).

The Telegram/WhatsApp path gets the same scope from the saved profile place (`school|azhar|az1:general`, `orchestrator.ts:57` `stageFromPlace`).

**The official paper names do not match the app's subject list**, so exact matching on the name would return nothing:

| App subject for `az1:general` (`subjects.ts:77–83`) | Official paper groups (`azharModels.json`) |
|---|---|
| «الرياضيات» | «الجبر» + «الهندسة» |
| «التاريخ المصري» | «تاريخ» |
| «الفلسفة والمنطق» | «فلسفة ومنطق» |
| «اللغة الأجنبية الأولى» | «اللغة الانجليزية» |
| «البرمجة» | «البرمجة والذكاء الاصطناعي» |
| «النحو» / «الصرف» / «البلاغة» / «الأدب والنصوص» | «نحو» / «صرف» / «بلاغة» / «أدب» |
| «التوحيد» / «الفقه» | «التوحيد والمنطق» / four madhhab-specific «الفقه …» |
| — | «الثقافة الإسلامية» (not in the app list) |

So each document row stores:
- `curriculum_key`, the same format as Learn and 0019 (`azhar:az1:general`);
- `subject_key`, the **app's** subject slug (for example `curriculumSlug("Mathematics")` for both الجبر and الهندسة);
- the official name, kept separately as `paper_subject`.

The seed script carries an explicit, reviewed mapping table for the 20 groups. It is not fuzzy-matched at runtime. Rows with no app subject (الثقافة الإسلامية) keep `subject_key = curriculumSlug(paper_subject)` and are flagged for the admin.

### Phase 1a: official papers in the DB, in Learn and in Telegram (link-only, zero AI, no owner decision needed)
- **Migration `0040_knowledge_documents.sql`** (DDL below) creates `knowledge_documents`. Seed it from `azharModels.json`: 97 rows, `storage_mode='link_only'`, `system='azhar'`, `curriculum_key='azhar:az1:general'`, `term='t1'`, `academic_year='2026/2027'`, `doc_kind='sample_paper'`, `model_no=n`, `subject_key` from the mapping table above, and `sharia=true` for the 9 sharia groups. All rows hang off **one** `knowledge_sources` row («قطاع المعاهد الأزهرية — النماذج الاسترشادية», `source_type='azhar'`, `rights_status='link_only'`).
  - The seed is the real list, already checked against the official index on 2026-12-13. No fake rows.
- **Learn** (`Learn.tsx`): next to the approved-bank source list (`Learn.tsx:99–109`), add a card «📄 النماذج الرسمية لمادتك» for the selected `curriculumKey` + `subjectKey`, showing the models, each opening the **official URL**. Label: «من بوابة المعاهد الأزهرية — الرابط الرسمي».
- **Telegram:**
  - Add a new command «نماذج» / `/models`: one entry in `normalise` (`telegram.ts:49–60`).
  - Add a regex branch in the shared handler `waHandler.ts`, next to the «مواد» branch at `waHandler.ts:165`. I grepped this file but did not read it in full.
  - The command lists the links for the student's saved place and subject.
- **Admin Center:** a "Documents" table (count per subject and system, link status).
- **Refresh:** the daily cron sends one `HEAD` per document per week (sequential, not crawling) and records `last_checked_at` and `http_status`. A link that changes is marked, never deleted.
- **Cost:** 0 AI.

### Phase 1b: page text for permitted, non-sharia sources (after owner decision A)
For a document whose source has `rights_status ∈ {open_license_verified, permission_granted, public_domain_verified}`, plus `verification_status='verified'`, plus `sharia=false`:

1. **Fetch** the official URL once (HTTPS, from the allow-listed host, sequentially, with a User-Agent that does not name the user). Compute SHA-256. If the hash is already known, mark the row `duplicate_of` and stop.
2. **Extract** per page with `unpdf` (`mergePages:false`, the same call as `materialBrain.ts:19`).
3. **Normalise:** `NFKC` → remove control characters → the existing `words()` rules → known PDF-Arabic fixes (`اال→الأ`, `يف→في` at word boundaries). These fixes are *only* for search, never for quotation.
4. **Quality gate per page** gives `quality ∈ {text_ok, needs_ocr, unusable}`. Ratios are computed on **letters only**, after NFKC, with dot leaders, digits and punctuation stripped; this calibration is from §0.1, 7 files.
   - fewer than 40 letters → `needs_ocr` (or `unusable` when it is the blank «مسودة» page)
   - control characters ≥ 2 % of letters, or a mojibake run (`[ÛÞÐŠ‡ü@æß]{2}`) → `needs_ocr`
   - neither the Arabic nor the Latin share is > 0.8 → `needs_ocr`
   - tokens longer than 14 letters ≥ 20 % (glued words) → `needs_ocr`
   - the paper's subject is math or science → always `needs_ocr`. The generic gate passed the الجبر pages although their math is lost.
5. **Store** `text_ok` pages in `knowledge_pages`. The page is the citation unit; these exam pages are 0.5–4 k characters, so no extra chunking is needed in Phase 1.
6. **Retrieve** through `match_knowledge(...)` with **mandatory** scope arguments (DDL below).
7. **Use:**
   - Tutor and Telegram: `generalTurn` (`orchestrator.ts:254`) calls `knowledge.search({ curriculumKey, subjectKey, term, year }, question)`. On the website these come from the Learn request (`index.ts:1508–1509`). On Telegram they come from the profile place plus the chosen subject. If pages come back, they go in as `<official_passages>` data (like `asContext`), and the label becomes «📄 من نموذج الأزهر الاسترشادي — الجبر — نموذج 3 — صفحة 2» instead of the general label.
   - Quiz: "practice in the style of the official model" uses `generalQuiz` with the pages as source (the same grounding and key-check as the bank path).
   - Copy rule: without pages, the existing general label stays exactly as it is.

### Phase 1c: OCR for `needs_ocr` pages (after owner decisions C and D)
- Render the page with a rasterizer (new dependency) → `rgbaToJpeg` (`scanImages.ts`) → `chainVisionText` with the existing `TRANSCRIBE_SYSTEM` prompt (`engine.ts`).
- Store with `text_method='vision'` and `provider`. The page is shown to students only after an admin spot-check (`reviewed=true`), because vision accuracy on Arabic math is unmeasured.

### DDL (proposed `0040_knowledge_documents.sql`; additive; follows the 0039 conventions)
**Not executed against any Postgres.** The owner should first run it on a branch or staging project.
```sql
-- 0040 «📄 المكتبة الرسمية»: official documents (link-only by default) and, only for sources whose rights allow it,
-- their page text for search with page citations. Server-only (service role); admins can read. Nothing existing changes.
create table if not exists public.knowledge_documents (
  id             uuid primary key default gen_random_uuid(),
  source_id      uuid not null references public.knowledge_sources(id) on delete restrict,
  url            text not null check (url ~ '^https://[^[:space:]]+$'),
  title          text not null check (char_length(title) between 2 and 240),
  doc_kind       text not null check (doc_kind in ('sample_paper','past_exam','exam_spec','textbook','guide')),
  system         text not null check (system in ('thanaweya','bac','azhar')),
  curriculum_key text not null,                         -- same format as Learn / 0019, e.g. 'azhar:az1:general', 'thanaweya:g1', 'bac:…'
  term           text not null check (term in ('t1','t2','full')),
  academic_year  text not null check (academic_year ~ '^\d{4}/\d{4}$'),
  subject        text not null,
  subject_key    text not null,                         -- the APP's subject slug (curriculumSlug(en)), via the reviewed mapping
  paper_subject  text not null,                         -- the official name on the paper, e.g. «الجبر»
  section        text,                                  -- «مواد شرعية», «مواد عربية», …
  model_no       int,
  sharia         boolean not null default false,        -- true → link only, never OCR/generation/tutoring
  storage_mode   text not null default 'link_only' check (storage_mode in ('link_only','text')),
  status         text not null default 'listed'
                 check (status in ('listed','queued','fetching','extracting','ocr','ready','partial','failed','duplicate','gone')),
  sha256         text unique,                           -- set after the first permitted fetch; a duplicate keeps NULL here
  duplicate_of   uuid references public.knowledge_documents(id),  -- …and points to the row that holds the hash
  bytes          int, pages int,
  version        int not null default 1,
  supersedes     uuid references public.knowledge_documents(id),
  http_status    int, last_checked_at timestamptz,
  attempts       int not null default 0, next_at timestamptz not null default now(),
  locked_at      timestamptz, last_error text,
  created_at     timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (url, version)
);
create index if not exists kdocs_scope on public.knowledge_documents(curriculum_key, subject_key, term, academic_year);
create index if not exists kdocs_due   on public.knowledge_documents(status, next_at);

create table if not exists public.knowledge_pages (
  id           bigserial primary key,
  document_id  uuid not null references public.knowledge_documents(id) on delete cascade,
  page         int not null check (page >= 1),
  text_method  text not null check (text_method in ('text_layer','vision')),
  quality      text not null check (quality in ('text_ok','needs_ocr','unusable')),
  provider     text,
  reviewed     boolean not null default false,          -- vision pages are served only when true
  body         text,                                    -- null unless the source's rights allow storing text
  norm         text not null default '',
  tsv          tsvector generated always as (to_tsvector('simple', norm)) stored,
  created_at   timestamptz not null default now(),
  unique (document_id, page)
);
create index if not exists kpages_tsv on public.knowledge_pages using gin (tsv);
-- Glued words («اقطاعمعرفهالكتابه») defeat FTS: trigram as the second retrieval signal. Verify availability first:
--   select name from pg_available_extensions where name = 'pg_trgm';
create extension if not exists pg_trgm with schema extensions;
create index if not exists kpages_trgm on public.knowledge_pages using gin (norm extensions.gin_trgm_ops);

create table if not exists public.knowledge_ingest_log (
  id bigserial primary key, document_id uuid references public.knowledge_documents(id) on delete cascade,
  step text not null, code text not null, message text, at timestamptz not null default now()
);

alter table public.knowledge_documents  enable row level security;
alter table public.knowledge_pages      enable row level security;
alter table public.knowledge_ingest_log enable row level security;
revoke all on public.knowledge_documents, public.knowledge_pages, public.knowledge_ingest_log from public, anon, authenticated;
grant select, insert, update, delete on public.knowledge_documents, public.knowledge_pages, public.knowledge_ingest_log to service_role;
-- (+ "admin read" policies with public.is_admin(), same do $$ … $$ guard as 0039)

-- Scope is MANDATORY: grades/systems/years never mix. Sharia, unreviewed vision pages and link-only rows never return.
create or replace function public.match_knowledge(p_curriculum text, p_subject_key text, p_term text, p_year text, p_words text[], p_k int default 4)
returns table (document_id uuid, title text, model_no int, page int, url text, body text, rank real)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_curriculum is null or p_subject_key is null or p_year is null then
    raise exception 'scope required';
  end if;
  return query
  with q as (select to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' | ')) as q,
                    string_agg(w, ' ') as s from unnest(p_words) w where length(w) > 1)
  -- hybrid: FTS rank + trigram word similarity (catches glued words FTS misses)
  select d.id, d.title, d.model_no, p.page, d.url, p.body,
         (coalesce(ts_rank(p.tsv, q.q), 0) + extensions.word_similarity(q.s, p.norm))::real
    from public.knowledge_pages p join public.knowledge_documents d on d.id = p.document_id, q
   where d.curriculum_key = p_curriculum and d.subject_key = p_subject_key and d.academic_year = p_year
     and (p_term is null or d.term in (p_term, 'full'))
     and not d.sharia and d.storage_mode = 'text' and p.body is not null
     and p.quality = 'text_ok' and (p.text_method = 'text_layer' or p.reviewed)
     and q.q is not null and (p.tsv @@ q.q or extensions.word_similarity(q.s, p.norm) > 0.4)
   order by 7 desc limit greatest(1, least(p_k, 8));
end $$;
revoke all on function public.match_knowledge(text,text,text,text,text[],int) from public, anon, authenticated;
grant execute on function public.match_knowledge(text,text,text,text,text[],int) to service_role;

insert into public.app_meta(key, value) values ('schema_version', '40') on conflict (key) do update set value = excluded.value, updated_at = now();
select 'knowledge documents' as "الحاجة", case when to_regclass('public.knowledge_pages') is not null then 'ok' else 'missing' end as "الحالة";
```

Notes on the DDL:
- **Trigram (`pg_trgm`)** is not installed in any existing migration. It is included in 0040 because the measured FTS recall on these papers was 1 of 4 queries. The `0.4` threshold is a starting guess to tune on real questions. The `extensions` schema is the usual Supabase location; check the project before applying.
- **Arabic configuration:** check `select cfgname from pg_ts_config` on the project before relying on an `arabic` configuration. Until then use `simple` on server-normalised text, exactly like 0039.
- **pgvector / embeddings:** Phase 2. Only after FTS proves too weak on real queries, and only with a free embedding source whose daily cap the owner confirms.

### Server files (proposed)
| File | Content |
|---|---|
| `server/src/agent/knowledge.ts` | `normalizeAr(text)` (NFKC + control-char strip + `words()` rules + PDF fixes), `pageQuality(text, subject)` (pure, unit-tested on the 7 measured files' patterns), `search(scope, question, k)` → `match_knowledge`, `asContext(pages)`, `citation(doc, page)` → «📄 من نموذج الأزهر الاسترشادي — {subject} — نموذج {n} — صفحة {p}» + URL. |
| `server/src/agent/knowledgeIngest.ts` | `processNext(budgetMs)`: claim one due document (`status in ('queued','partial')`, `next_at <= now()`, `locked_at` stale > 8 min, the same idea as `analysisQueue.ts:97`). Then: fetch → SHA-256 → per-page extract → gate → upsert pages, checkpointing **after every page**, and stop at about 240 s. Ends as `ready`, `partial`, or `failed` + backoff (reuse `BACKOFF_MIN`). Every error goes to `knowledge_ingest_log`. A rights check runs **inside** the worker (it re-reads the source row) as well as in the admin UI. |
| `server/src/index.ts` | `POST /api/internal/knowledge-ingest` (`CRON_SECRET`, like `:3064`); kicked from the daily cron (`:3078`) and the heartbeat. Admin: `GET /api/admin/knowledge/documents`, `POST …/documents/:id/queue`, `POST …/pages/:id/review`. Student: `GET /api/knowledge/models?subject=` (link list; no text). |
| `server/src/agent/telegram.ts` + `waHandler` path | Command «نماذج» → link list. Cited answers come through the orchestrator change. |
| `app/src/screens/Learn.tsx`, `Admin.tsx` | Learn: «📄 النماذج الرسمية لمادتك». Admin: a Documents table + page-quality and review view inside `KnowledgeCenter`. |
| `scripts/seed-azhar-models.mjs` | Builds idempotent `insert … on conflict (url, version) do nothing` SQL from `azharModels.json`, for the owner to paste into the SQL editor (the management API is not reachable from here). |

### Limits and cost
- **Vercel:** `maxDuration 300 s`, memory 1769 MB (`build-vercel.mjs:53`). Hobby gets one cron per day, so continuity comes from self-`kick` and the heartbeat. Work in **one document per invocation**, with a 240 s soft budget. If a document is not finished, it gets `status='partial'` and continues on the next kick.
- **Text-layer page:** 0 AI. `unpdf` reads the whole 8-page file locally in about a second here (observed, not benchmarked).
- **Vision page (1c):** one free vision request per page (≈ one 1600-px JPEG in + up to 8 k tokens out; `maxTokens 8000` in `readScansOnce`), at $0 on the `:free` and NVIDIA tiers. The real limit is **each provider's daily request cap**, which the owner must confirm in their dashboards (not quoted here from memory). Cap ingest at a configurable `KNOWLEDGE_OCR_PAGES_PER_DAY` (suggested default 60) so student traffic always keeps the free quota first.
- **Size of the job:** the 55 non-sharia Azhar PDFs at about 8 pages each come to roughly 440 pages (an estimate from the 7 measured files: six of 8 pages, one of 4). By the sample (about 25 of 52 pages needed a rendered-page OCR), roughly half would need vision: around 200 vision requests. That is a rough projection from 7 files. That is spread over several days at the default cap.

### How a cited answer looks
> 📄 **من نموذج الأزهر الاسترشادي — تاريخ — نموذج 1 — صفحة 3** (الفصل الدراسي الأول 2026/2027)
> …the question as the student asked it, answered by the AI with the passage as context…
> 🔗 الرابط الرسمي: mtrl.azhar.gov.eg/…

- The citation appears **only** when `match_knowledge` returned that page **and** it went into the prompt.
- A scope test must show that `az1` never returns for `az2`.
- If the AI fails, the `offline()` path can quote the page (like `asAnswer`) only when the rights allow showing text. Otherwise it shows the link.

### Tests to write with it
- `pageQuality` on fixtures that copy the measured patterns.
- `normalizeAr`: NFKC makes «ﺍﻟﺤﻀﺎﺭﺍﺕ» match «الحضارات».
- `match_knowledge` scope enforcement: a missing scope raises; g1 never returns for g2.
- The worker resumes after a simulated kill at page 4.
- A source with `rights_status='link_only'` never gets its text stored.
- Sharia rows are never fetched.

---

## 3. Sources: reachability from this sandbox

Tested on 2026-12-13.
- Blocked hosts: one request each, with no retry and no workaround.
- `mtrl.azhar.gov.eg`: the index plus 7 PDFs, fetched sequentially for the feasibility test.

| Source | Result here | Notes |
|---|---|---|
| `mtrl.azhar.gov.eg/education/expexams/index.htm` | **200** | Official Azhar sample-paper index. 7 PDFs fetched to the scratchpad for this feasibility test only (not stored). A grep of the index page for «حقوق» or "copyright" found nothing. **A missing notice is not a licence.** |
| `moe.gov.eg/ar/guide_models_1sec/` | **403** | One HEAD. Blocks automated requests; not bypassed. Link-only (already in `bacFacts.ts`). |
| `studentbooks.moe.gov.eg` | **Proxy-denied** | Not on this sandbox's allow-list. |
| `scu.eg` | **Proxy-denied** | Not on this sandbox's allow-list. |
| `www.elwatannews.com` (news source cited in `bacFacts.ts`) | **Proxy-denied** | Not on this sandbox's allow-list. |
| `ellibrary.moe.gov.eg` | Not tested (per instruction) | Known to return 403 to automated requests. **Not reachable from the build environment.** |
| `drive.google.com` | Not tested (per instruction) | **Not reachable from the build environment.** |
| `nezakr.net` | Not tested (per instruction) | **Not reachable from the build environment.** Third-party, rights unknown. |
| `bwabetaltlab.com` | Not tested (per instruction) | **Not reachable from the build environment.** Third-party, rights unknown. |
| `ekb.eg` | Not tested (per instruction) | **Not reachable from the build environment.** Login-gated; never bypass. |

After the first proxy denials the proxy asked me not to probe further hosts, so nothing else was tested. My first try at an Azhar PDF gave 404 because **I guessed the path**. The real URLs from `azharModels.json` return 200, so this is not a dead link.

What this means:
- The production server (Vercel) has different egress from this sandbox. Reachability from production has to be checked by the first ingest run, which logs `http_status` per document.
- Ministry material can enter **only** in one of two ways:
  - the owner (a human, in a browser) downloads it and uploads it through the existing bank (`contribute` + admin `official` flag + a `knowledge_sources` row with its rights status);
  - Phase 1a lists it as a link.
- No scraping of 403-protected portals.

---

## 4. Owner decisions (nothing past Phase 1a should start before these)

- **A. Copyright: text or links?**
  - May we store the **extracted text** of the official Azhar sample papers (non-sharia) to search and cite them, or only link?
  - If yes, record the basis in `knowledge_sources.permission_evidence` (a written permission, a published terms page, or a legal opinion). The **admin route** refuses a permission claim without evidence (`rights_evidence_required`, `index.ts:2264–2292`). Table 0017 itself has no such constraint; 0040 could add one (`check (rights_status not in (…granted…) or permission_evidence is not null)`).
  - Default until decided: **link-only (Phase 1a)**.
- **B. Transient use:** may a student-triggered quiz fetch an official PDF *on demand*, use it once in the prompt and keep nothing? This is the same pattern as the approved-bank quiz, but with no copy stored.
- **C. Rasterizer dependency:** add `@napi-rs/canvas` (through `unpdf`'s `renderPageAsImage`) so vector or outlined pages can be read by free vision. Bundle size and Vercel build need a trial deploy.
- **D. Vision budget:** which free keys ingestion may use, and the daily page cap (`KNOWLEDGE_OCR_PAGES_PER_DAY`), so students keep priority.
- **E. Sharia subjects:** confirm they stay **link-only** for everything (recommended).
- **F. Wording:** change «🔮 هييجي إيه في الامتحان؟» / «🔥 هييجي غالبًا» / «🔮 إيه اللي هييجي؟» to wording like «الأكثر تكرارًا في امتحاناتك» with the confidence label? The spec forbids claims of knowing the next exam. This is not a code change in this task.
- **G. Ministry papers:** will the owner manually collect the Baccalaureate and 1st/2nd-secondary Ministry sample papers from a browser when they are published, and upload them through the admin bank?

---

## 5. What this report does **not** claim
- No ingestion, table, route or UI described in §2 exists yet.
- The figures for text quality and OCR needs come from 7 of 97 files.
- Vision accuracy on Arabic math, free-provider daily caps, Vercel rasterizer feasibility and production reachability of every source are **unmeasured**.
- No Ministry, Azhar or third-party content was stored in the repo or the database.
