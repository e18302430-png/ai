---
name: audio-beat-sync
description: Analyze voice-over or music with librosa to place cuts, word hits, captions and SFX on real audio events (word onsets, emphasis peaks, beat grid) and to draw a real waveform. Use when syncing a Remotion edit to its voice/music, checking that hits land on onsets, or drawing a voice-note waveform.
---
# مزامنة الصوت (librosa)

التثبيت (الكونتينر بيتمسح): `pip install librosa` (اتجرّب: 0.11/1.1 شغال).

الأداة الجاهزة: `python3 -I tawaqqa/video/tools/voice_cues.py <audio> <out.json> [--fps 30] [--bars 48]`
بتطلّع:
- `onsets`: بداية كل مقطع كلام (ثواني) → ثبّت عليها ظهور الكلمة/الكارت (الصوت يقود الصورة).
- `peaks`: أعلى لحظات الطاقة (الكلمة المشدودة) → خبطة/زووم/شيك.
- `pauses`: السكتات > 0.25 ث → مكان القطع.
- `wave`: موجة حقيقية (bars) لفقاعة فويس واتساب بدل موجة عشوائية.
- `tempo/beats` لو موسيقى (قاعدة shotcraft: اعمل fit خطي للـ beats، ماتثقش في رقم tempo).

القواعد (من video-shotcraft/references/music-beat-sync.md): اشتغل بالثواني العشرية وحوّل لفريمات في آخر خطوة بس، ومؤثرات الشاشة الكاملة ≤ ٣ في الفيديو كله.
لو ElevenLabs رجّع `words` بتوقيتات، استعملها هي للكابشن، وlibrosa للتأكيد والموجة والخبطات.
