"""Real audio cues for a Remotion edit, with librosa.

  python3 -I tools/voice_cues.py public/epN/voice.mp3 out.json [--fps 30] [--bars 48]

Writes JSON with:
  duration  seconds
  onsets    speech onsets (s): pin word/card entrances here (audio leads the picture)
  peaks     strongest emphasis moments (s): hits, punch-ins, SFX
  pauses    [start, end] of silences > 0.25 s: cut points
  wave      `bars` normalised RMS values (0..1) over the whole file: a real waveform for a voice-note bubble
  env       RMS per video frame (0..1): drive glow/scale with the actual voice
"""
import json
import sys

import librosa
import numpy as np

args = sys.argv[1:]
src, out = args[0], args[1]
fps = int(args[args.index("--fps") + 1]) if "--fps" in args else 30
bars = int(args[args.index("--bars") + 1]) if "--bars" in args else 48

y, sr = librosa.load(src, sr=22050, mono=True)
dur = len(y) / sr
hop = 256
rms = librosa.feature.rms(y=y, hop_length=hop)[0]
t = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)
norm = rms / (rms.max() or 1)

on = librosa.onset.onset_detect(y=y, sr=sr, hop_length=hop, units="time", backtrack=True)
onsets = [round(float(x), 3) for x in on]

# emphasis: local maxima of smoothed loudness, top ~1 per 2.5 s, at least 0.8 s apart
sm = np.convolve(norm, np.ones(9) / 9, mode="same")
cand = [i for i in range(1, len(sm) - 1) if sm[i] >= sm[i - 1] and sm[i] > sm[i + 1] and sm[i] > 0.35]
cand.sort(key=lambda i: -sm[i])
peaks = []
for i in cand:
    if all(abs(t[i] - p) >= 0.8 for p in peaks):
        peaks.append(float(t[i]))
    if len(peaks) >= max(3, int(dur / 2.5)):
        break
peaks = sorted(round(p, 3) for p in peaks)

silent = sm < 0.06
pauses, start = [], None
for i, s in enumerate(silent):
    if s and start is None:
        start = t[i]
    if (not s or i == len(silent) - 1) and start is not None:
        if t[i] - start > 0.25:
            pauses.append([round(float(start), 3), round(float(t[i]), 3)])
        start = None

edges = np.linspace(0, len(norm), bars + 1).astype(int)
wave = [round(float(norm[a:b].mean()) if b > a else 0.0, 3) for a, b in zip(edges[:-1], edges[1:])]
m = max(wave) or 1
wave = [round(w / m, 3) for w in wave]

nf = int(np.ceil(dur * fps))
env = [round(float(np.interp((f + 0.5) / fps, t, sm)), 3) for f in range(nf)]

json.dump({"duration": round(dur, 3), "fps": fps, "onsets": onsets, "peaks": peaks, "pauses": pauses, "wave": wave, "env": env},
          open(out, "w"), ensure_ascii=False)
print(f"{src}: {dur:.2f}s, {len(onsets)} onsets, {len(peaks)} peaks, {len(pauses)} pauses")
