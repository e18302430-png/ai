#!/usr/bin/env python3
"""Viral video analysis pipeline — for AI influencer trend research.

Pipeline:
  URL -> yt-dlp (download) -> ffmpeg (extract keyframes + audio)
       -> Whisper (transcribe audio) -> save frames + transcript
       -> Claude reads frames as images and analyzes patterns

Output: a structured folder per analyzed video with:
  /analysis/<video_id>/
    metadata.json        - title, author, duration, view count
    transcript.txt       - full speech transcription
    transcript.srt       - timestamped subtitle file
    frames/              - extracted keyframes (1 fps default)
    summary.md           - placeholder for Claude's analysis (you fill this)

Usage:
  python analyze_viral_video.py <URL> [--fps 1] [--whisper-model turbo]

Examples:
  python analyze_viral_video.py "https://www.tiktok.com/@aitana_lopez/video/..."
  python analyze_viral_video.py "https://www.instagram.com/reel/..."
  python analyze_viral_video.py "https://youtube.com/shorts/..." --fps 2

After running, ask Claude to "analyze the frames in /analysis/<video_id>/frames/"
and Claude will use the Read tool on each frame to identify patterns.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent
ANALYSIS_ROOT = PROJECT_ROOT / "analysis"


def safe_id(s: str) -> str:
    """Make a filesystem-safe ID from a video title or URL."""
    s = re.sub(r"[^\w\-]", "_", s)
    return s[:60]


def download_video(url: str, work_dir: Path) -> dict:
    """Use yt-dlp to download video + metadata. Returns dict of info."""
    work_dir.mkdir(parents=True, exist_ok=True)

    info_path = work_dir / "info.json"
    video_path = work_dir / "video.mp4"

    cmd = [
        "yt-dlp",
        "--write-info-json",
        "--no-playlist",
        "--format", "bv*+ba/b",
        "--merge-output-format", "mp4",
        "-o", str(work_dir / "video.%(ext)s"),
        url,
    ]
    print(f"Running: {' '.join(cmd[:3])} ... {url}")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"yt-dlp error: {result.stderr[-500:]}")
        sys.exit(1)

    # Find the .info.json file yt-dlp wrote
    info_files = list(work_dir.glob("*.info.json"))
    if info_files:
        with open(info_files[0]) as f:
            info = json.load(f)
        return info
    return {}


def extract_keyframes(video_path: Path, frames_dir: Path, fps: float = 1.0):
    """Extract one frame per second using ffmpeg."""
    frames_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i", str(video_path),
        "-vf", f"fps={fps}",
        "-q:v", "3",
        str(frames_dir / "frame_%04d.jpg"),
    ]
    print(f"Extracting keyframes at {fps} fps...")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"ffmpeg error: {result.stderr[-500:]}")
        return
    n = len(list(frames_dir.glob("*.jpg")))
    print(f"  extracted {n} frames")


def extract_audio(video_path: Path, audio_path: Path):
    """Extract audio for Whisper."""
    cmd = [
        "ffmpeg",
        "-y",
        "-i", str(video_path),
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", "16000",
        "-ac", "1",
        str(audio_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"ffmpeg audio extract error: {result.stderr[-500:]}")


def transcribe_with_whisper(audio_path: Path, work_dir: Path, model: str = "turbo"):
    """Use openai-whisper to transcribe. 'turbo' is fastest with good quality."""
    print(f"Transcribing with Whisper ({model})...")
    try:
        import whisper
    except ImportError:
        print("Whisper not installed: pip install openai-whisper")
        return

    m = whisper.load_model(model)
    result = m.transcribe(str(audio_path), fp16=False)

    transcript_txt = work_dir / "transcript.txt"
    transcript_srt = work_dir / "transcript.srt"

    transcript_txt.write_text(result["text"])

    # Build SRT
    srt_lines = []
    for i, seg in enumerate(result.get("segments", []), 1):
        start_s = seg["start"]
        end_s = seg["end"]
        srt_lines.append(str(i))
        srt_lines.append(f"{format_srt_time(start_s)} --> {format_srt_time(end_s)}")
        srt_lines.append(seg["text"].strip())
        srt_lines.append("")
    transcript_srt.write_text("\n".join(srt_lines))

    print(f"  transcript: {transcript_txt}")
    print(f"  SRT:        {transcript_srt}")


def format_srt_time(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    ms = int((seconds - int(seconds)) * 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def write_summary_template(work_dir: Path, info: dict):
    """Stub a summary.md the user can fill in (or ask Claude to fill in)."""
    summary = work_dir / "summary.md"
    summary.write_text(f"""# Viral Video Analysis: {info.get('title', 'Unknown')}

**URL:** {info.get('webpage_url', 'unknown')}
**Author:** {info.get('uploader', 'unknown')} ({info.get('uploader_url', '')})
**Duration:** {info.get('duration', '?')} seconds
**Views:** {info.get('view_count', '?')}
**Likes:** {info.get('like_count', '?')}
**Upload Date:** {info.get('upload_date', '?')}

## Description
{info.get('description', 'no description')[:500]}

## Hashtags
{', '.join(info.get('tags', []) or [])}

---

## Pattern Analysis (Claude fills this)

### The Hook (first 3 seconds)
TBD — ask Claude to analyze frames 1-3

### Visual Style
- Camera: TBD
- Lighting: TBD
- Color palette: TBD
- Editing pace: TBD

### Audio / Voice / Music
- See transcript.txt
- Music style: TBD
- Voiceover style: TBD

### Caption / On-screen text
- TBD

### Story Structure
- Beat 1: TBD
- Beat 2: TBD
- Beat 3: TBD
- Beat 4 (CTA): TBD

### Why It Went Viral (hypothesis)
- TBD

### What to Steal for Our AI Influencer
- TBD
""")


def main():
    parser = argparse.ArgumentParser(description="Download + analyze a viral video")
    parser.add_argument("url", help="Video URL (TikTok / YouTube / Instagram / etc.)")
    parser.add_argument("--fps", type=float, default=1.0, help="Keyframes per second (default 1)")
    parser.add_argument("--whisper-model", default="turbo",
                        choices=["tiny", "base", "small", "medium", "large", "turbo"],
                        help="Whisper model (turbo is fast + accurate)")
    parser.add_argument("--skip-transcribe", action="store_true", help="Skip audio transcription")
    args = parser.parse_args()

    # Quick id from URL
    url_id = safe_id(args.url.split("/")[-1].split("?")[0]) or "video"
    work_dir = ANALYSIS_ROOT / url_id
    work_dir.mkdir(parents=True, exist_ok=True)

    print(f"Working dir: {work_dir}")
    print()

    # 1. Download
    info = download_video(args.url, work_dir)

    # 2. Locate the downloaded video file
    video_files = sorted(work_dir.glob("video.*"))
    video_files = [f for f in video_files if f.suffix in (".mp4", ".mkv", ".webm", ".mov")]
    if not video_files:
        print("No video file found after yt-dlp run")
        sys.exit(1)
    video_path = video_files[0]

    # 3. Extract keyframes
    extract_keyframes(video_path, work_dir / "frames", fps=args.fps)

    # 4. Transcribe
    if not args.skip_transcribe:
        audio_path = work_dir / "audio.wav"
        extract_audio(video_path, audio_path)
        if audio_path.exists():
            transcribe_with_whisper(audio_path, work_dir, model=args.whisper_model)

    # 5. Summary template
    write_summary_template(work_dir, info)

    print()
    print("=" * 60)
    print(f"Analysis ready at: {work_dir}")
    print()
    print("Now ask Claude:")
    print(f'  "Analyze the frames in {work_dir}/frames/ and the transcript')
    print(f'   at {work_dir}/transcript.txt — identify the hook, visual style,')
    print(f'   story beats, and what makes this viral. Update summary.md."')
    print("=" * 60)


if __name__ == "__main__":
    main()
