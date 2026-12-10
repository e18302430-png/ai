"""Line up a recorded voice with its script, phrase by phrase, for the captions and scene times.

  python3 tools/align.py script.txt public/epN-voice.mp3 > out.json

Splits the script into phrases (on … . : ؟ »), finds the pauses in the voice with ffmpeg silencedetect,
then fits phrases to the speech between pauses by length (dynamic programming). Prints each phrase with
its start/end in seconds; paste them into src/epN/timeline.ts. Check a few by ear in Remotion Studio.
"""
import json, re, subprocess, sys

script, voice = sys.argv[1], sys.argv[2]
lines = [l.strip() for l in open(script, encoding="utf-8") if l.strip()]
ph = [(li, p) for li, l in enumerate(lines) for p in re.split(r"(?<=[…\.:؟»])\s+", l) if re.sub(r"[^\w]", "", p)]

err = subprocess.run(["ffmpeg", "-i", voice, "-af", "silencedetect=noise=-35dB:d=0.12", "-f", "null", "-"], capture_output=True, text=True).stderr
END = float(re.findall(r"Duration: (\d+):(\d+):([\d.]+)", err)[0][2]) + 60 * int(re.findall(r"Duration: (\d+):(\d+)", err)[0][1])
ss = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", err)]
se = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
gaps = [(a, b) for a, b in zip(ss, se) if a > 0.05]

L = lambda s: len(re.sub(r"[^\w]", "", s)) + 1.5
starts = [0.0] + [b for a, b in gaps]
ends = [a for a, b in gaps] + [END]
G, n = len(gaps), len(ph)
rate = sum(L(p) for _, p in ph) / sum(e - s for s, e in zip(starts, ends))
INF = 1e18
dp = [[INF] * (G + 2) for _ in range(n + 1)]
bk = [[None] * (G + 2) for _ in range(n + 1)]
dp[0][0] = 0
voiced = lambda i, j: sum(ends[s] - starts[s] for s in range(i, j))
for k in range(n):
    exp = L(ph[k][1]) / rate
    for i in range(G + 1):
        if dp[k][i] >= INF:
            continue
        for j in range(i + 1, G + 2):
            if (k == n - 1) != (j == G + 1):
                continue
            v = voiced(i, j)
            c = ((v - exp) / max(exp, 0.5)) ** 2
            if dp[k][i] + c < dp[k + 1][j]:
                dp[k + 1][j], bk[k + 1][j] = dp[k][i] + c, i
            if v > exp * 2.5 + 1:
                break
j, out = G + 1, []
for k in range(n, 0, -1):
    i = bk[k][j]
    out.append({"from": round(starts[i], 2), "to": round(ends[j - 1], 2), "line": ph[k - 1][0], "text": ph[k - 1][1]})
    j = i
out.reverse()
json.dump({"duration": round(END, 2), "phrases": out}, sys.stdout, ensure_ascii=False, indent=1)
