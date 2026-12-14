---
name: manim-clips
description: Render precise math/geometry animation clips (clock arcs, curves, graphs, diagrams) with Manim Community and drop them into a Remotion edit as a transparent video. Use when a shot needs exact geometric motion that is painful in CSS.
---
# مقاطع Manim

التثبيت (مرة لكل كونتينر):
```
apt-get install -y libpango1.0-dev libcairo2-dev pkg-config
python3 -m venv /opt/manimenv && /opt/manimenv/bin/pip install -U pip setuptools wheel && /opt/manimenv/bin/pip install manim
```
(pip النظام بيفشل في `srt` بسبب setuptools بتاع ديبيان، علشان كده venv.) مفيش LaTeX → استعمل `Text` مش `MathTex`.

رندر شفاف للـ Remotion:
`/opt/manimenv/bin/manim -qh --fps 30 -t --format mov scene.py SceneName` ثم
`ffmpeg -i X.mov -c:v libvpx-vp9 -pix_fmt yuva420p out.webm` وحطه في `public/` واعرضه بـ `<OffthreadVideo transparent>`.
القواعد: الأرقام والمنحنيات لازم تكون **بيانات حقيقية بمصدر** أو مكتوب عليها «توضيح». الخط العربي: `Text("…", font="Readex Pro")` بعد تثبيت الخط.
