---
name: viral-video-analyzer
description: Take apart a viral TikTok / Reel / Short (transcript with timestamps, one frame per second, metadata) to extract its hook, pacing and structure for توقّع videos. Runs on Ibrahim's own computer only (this cloud container cannot reach TikTok/Instagram/YouTube). Use when Ibrahim sends the output folder of a video he analysed, or asks how to analyse a competitor video.
---
# تفكيك فيديو ناجح (viral-video-analyzer)

المصدر: github.com/udaysrinu/viral-video-analyzer @21b2389 (MIT، الرخصة جنبه في `LICENSE`).
الأداة نفسها: `analyze_viral_video.py` (ملف واحد بيربط yt-dlp + ffmpeg + Whisper). اتراجع: مفيهوش shell ولا إرسال بيانات لأي حد.

## ⚠️ بتشتغل فين
- **هنا في الجلسة (لما إبراهيم يبعت لينك):** بيئة «tawaqqa» بقت إنترنت مفتوح (16 ديسمبر، بموافقته). استعمل
  `analyze_here.py` (مكتوب هنا: yt-dlp + faster-whisper، أخف من openai-whisper):
  `S=<scratchpad>; python3 -m venv $S/vva && $S/vva/bin/pip -q install yt-dlp faster-whisper`
  ثم `$S/vva/bin/python -I .claude/skills/viral-video-analyzer/analyze_here.py "<URL>" $S/v1`
  وبعدها اقرا `transcript.txt` و `info.json` وبص على صور `frames/hook_*.jpg` بالـ Read.
  - **تيك توك: شغال** (اتجرّب). **يوتيوب: بيرفض سيرفرات الكلاود** (403 من يوتيوب نفسه) → اطلب من إبراهيم
    نفس الفيديو من تيك توك/إنستجرام، أو يشغّل الأداة على جهازه. **إنستجرام: لسه ماتجرّبش** (غالبًا محتاج تسجيل دخول).
  - امسح فولدر الفيديو من الـ scratchpad بعد التحليل.
- **على جهاز إبراهيم:** `analyze_viral_video.py` الأصلية (الخطوات تحت) — للي يوتيوب بيرفضه هنا.

## التثبيت على جهاز إبراهيم (ويندوز) — مرة واحدة
1. نزّل Python 3.10+ من python.org (علّم على «Add python.exe to PATH»).
2. نزّل ffmpeg وحطه في PATH، أو من PowerShell: `winget install Gyan.FFmpeg`
3. حط فولدر `viral-video-analyzer` ده في أي مكان، وافتح PowerShell جواه:
   - `python -m venv venv`
   - `venv\Scripts\activate`
   - `pip install -r requirements.txt`
4. اتأكد: `python analyze_viral_video.py --help`

## الاستعمال
- `python analyze_viral_video.py "لينك الفيديو" --whisper-model small`
  (`small` أخف على الجهاز من `turbo` الافتراضي، وأول مرة بينزّل الموديل.)
- فيديو سريع القطع: زوّد `--fps 2`. فيديو موسيقى بس: `--skip-transcribe`.
- لو يوتيوب قال «Sign in to confirm you're not a bot»: `pip install -U yt-dlp` وجرّب تاني.
- النتيجة بتطلع في فولدر `analysis` **جنب** فولدر الأداة (مش جواه).

## يبعت لـ Claude إيه
من كل فيديو: `transcript.srt` (فيه التوقيت) + أول ٣–٥ صور (`frame_0001..0005.jpg`) + المشاهدات من `summary.md`.

## Claude يعمل إيه بيها
1. الهوك: أول كلمة وأول صورة (فريم ٠–٣ ث)، وعيلته من جدول العائلات في `.claude/youtube/hooks.md`.
2. الإيقاع: كل كام ثانية فيه قطع/سؤال جديد (قارنه بالميني-لوب ٦–٩ ث في محرّك فجوة الفضول).
3. التويست والـ CTA وطلب الشير: فين ومكتوبة إزاي.
4. اللي ينفع ننقله **كنمط** يتضاف لـ hooks.md (مع لينك الفيديو كمرجع). ماننسخش نص ولا لقطات حد.
5. Whisper بيغلط في العامية المصرية: اعتبر النص تقريبي، والتوقيت هو الأهم.
