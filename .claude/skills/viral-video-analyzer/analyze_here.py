"""Take apart a video link inside the cloud session (written here, 16 Dec 2026).

  python3 -I analyze_here.py <URL> <out_dir> [--model small]

Needs (the container resets, install each session into a venv):
  python3 -m venv $S/vva && $S/vva/bin/pip install yt-dlp faster-whisper
Writes to out_dir: video.mp4, info.json (title/views/likes/duration/hashtags), transcript.txt
(«[start-end] text» per segment), frames/ (every 0.5 s for the first 6 s — the hook — then 1 per second).
"""
import json, subprocess, sys
from pathlib import Path

url, out = sys.argv[1], Path(sys.argv[2])
model = sys.argv[sys.argv.index("--model") + 1] if "--model" in sys.argv else "small"
out.mkdir(parents=True, exist_ok=True)
bin_dir = Path(sys.executable).parent

r = subprocess.run([str(bin_dir / "yt-dlp"), "-q", "--no-playlist", "-f", "b", "--write-info-json",
                    "-o", str(out / "video.%(ext)s"), url], capture_output=True, text=True)
if r.returncode:
    sys.exit("download failed: " + r.stderr[-400:])
video = next(p for p in out.glob("video.*") if p.suffix in (".mp4", ".webm", ".mkv", ".mov"))
info = json.loads(next(out.glob("*.info.json")).read_text())
keep = {k: info.get(k) for k in ("title", "uploader", "view_count", "like_count", "comment_count", "duration", "upload_date", "tags", "webpage_url")}
(out / "info.json").write_text(json.dumps(keep, ensure_ascii=False, indent=1))

frames = out / "frames"; frames.mkdir(exist_ok=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-t", "6", "-i", str(video), "-vf", "fps=2,scale=540:-2", str(frames / "hook_%02d.jpg")])
subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "6", "-i", str(video), "-vf", "fps=1,scale=540:-2", str(frames / "body_%03d.jpg")])

import numpy as np
from faster_whisper import WhisperModel
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True).stdout
segs, meta = WhisperModel(model, device="cpu", compute_type="int8").transcribe(np.frombuffer(raw, np.float32), word_timestamps=False)
lines = [f"[{s.start:5.1f}-{s.end:5.1f}] {s.text.strip()}" for s in segs]
(out / "transcript.txt").write_text(f"lang={meta.language}\n" + "\n".join(lines), encoding="utf-8")
print(json.dumps(keep, ensure_ascii=False)); print("\n".join(lines[:60])); print("frames:", len(list(frames.glob("*.jpg"))))
