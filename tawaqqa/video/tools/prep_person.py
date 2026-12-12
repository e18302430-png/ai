"""Prepare a raw talking-head recording for a personal edit in Remotion.

  python3 -I tools/prep_person.py raw.mp4 epName [--matte 6.0-8.5 --matte 21-23]

Writes into public/<epName>/:
  cut.mp4      — silences and dead air removed (auto-editor, 0.12 s margin), 1080x1920, 30 fps.
  voice.wav    — the cut audio, for tools/align.py with the spoken script.
  face.json    — the face box every 0.2 s ({t, x, y, w, h} in 0..1 of the frame), so text and zooms
                 can stay off the face and punch-ins can centre on it (MediaPipe face detector).
  matte-<a>-<b>.webm — for each --matte range: the person cut out on a transparent background
                 (rembg u2net_human_seg), to layer big text BEHIND the head.

Tools used (installed in this container): auto-editor, ffmpeg, mediapipe, rembg.
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL = os.path.join(HERE, "models", "blaze_face_short_range.tflite")


def run(*cmd):
    subprocess.run(cmd, check=True)


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        sys.exit(__doc__)
    raw, name = args[0], args[1]
    mattes = [tuple(map(float, args[i + 1].split("-"))) for i, a in enumerate(args) if a == "--matte"]
    out = os.path.join(HERE, "..", "public", name)
    os.makedirs(out, exist_ok=True)
    tmp = tempfile.mkdtemp()

    # 1) cut the dead air, then a clean vertical 30 fps master
    run("auto-editor", raw, "--margin", "0.12s", "--no-open", "-o", f"{tmp}/ae.mp4")
    run("ffmpeg", "-loglevel", "error", "-y", "-i", f"{tmp}/ae.mp4", "-vf",
        "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
        "-c:v", "libx264", "-crf", "17", "-c:a", "aac", "-b:a", "192k", f"{out}/cut.mp4")
    run("ffmpeg", "-loglevel", "error", "-y", "-i", f"{out}/cut.mp4", "-vn", "-ac", "1", "-ar", "44100", f"{out}/voice.wav")

    # 2) face track every 0.2 s
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    run("ffmpeg", "-loglevel", "error", "-y", "-i", f"{out}/cut.mp4", "-vf", "fps=5,scale=540:960", f"{tmp}/f%05d.png")
    det = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(base_options=BaseOptions(model_asset_path=MODEL)))
    track = []
    for i, fn in enumerate(sorted(x for x in os.listdir(tmp) if x.startswith("f"))):
        r = det.detect(mp.Image.create_from_file(os.path.join(tmp, fn)))
        if r.detections:
            b = max(r.detections, key=lambda d: d.bounding_box.width).bounding_box
            track.append({"t": round(i * 0.2, 2), "x": round(b.origin_x / 540, 4), "y": round(b.origin_y / 960, 4), "w": round(b.width / 540, 4), "h": round(b.height / 960, 4)})
    json.dump(track, open(f"{out}/face.json", "w"))

    # 3) person mattes for text-behind-the-head moments
    if mattes:
        from PIL import Image
        from rembg import new_session, remove
        sess = new_session("u2net_human_seg")
        for a, b in mattes:
            d = tempfile.mkdtemp()
            run("ffmpeg", "-loglevel", "error", "-y", "-ss", str(a), "-to", str(b), "-i", f"{out}/cut.mp4", "-vf", "fps=30", f"{d}/m%05d.png")
            for fn in sorted(os.listdir(d)):
                p = os.path.join(d, fn)
                remove(Image.open(p).convert("RGBA"), session=sess).save(p)
            run("ffmpeg", "-loglevel", "error", "-y", "-framerate", "30", "-i", f"{d}/m%05d.png", "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "4M", f"{out}/matte-{a:g}-{b:g}.webm")
    print(f"ready: {out}")


if __name__ == "__main__":
    main()
