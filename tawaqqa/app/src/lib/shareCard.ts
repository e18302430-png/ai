import type { AnalysisResult } from "./types";

/**
 * A 1080×1920 story card of the student's prediction map (WhatsApp/Instagram status), drawn on a canvas
 * on the device — no server, no upload. Shows the subject, top topics with bars, and the platform link.
 */
export async function makeShareCard(r: AnalysisResult, lang: "ar" | "en"): Promise<Blob> {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const ar = lang === "ar";
  await document.fonts?.ready;
  const font = (w: number, px: number) => `${w} ${px}px "Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif`;
  g.direction = ar ? "rtl" : "ltr";
  const X = ar ? W - 90 : 90;
  g.textAlign = ar ? "right" : "left";

  // background
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#2445C8");
  bg.addColorStop(1, "#14161F");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,210,63,.12)";
  g.beginPath();
  g.arc(ar ? 160 : W - 160, 260, 320, 0, Math.PI * 2);
  g.fill();

  // logo
  const logo = new Image();
  logo.src = "/brand/logo-192.png";
  await new Promise((ok) => { logo.onload = ok; logo.onerror = ok; });
  if (logo.complete && logo.naturalWidth) g.drawImage(logo, ar ? W - 90 - 130 : 90, 110, 130, 130);
  g.fillStyle = "#fff";
  g.font = font(700, 64);
  g.fillText(ar ? "توقّع" : "Tawaqqa", ar ? W - 90 - 160 : 250, 195);

  g.font = font(600, 40);
  g.fillStyle = "#FFD23F";
  g.fillText(ar ? "خريطة الأهم في مادتي" : "What matters most in my subject", X, 360);
  g.font = font(700, 76);
  g.fillStyle = "#fff";
  wrap(g, r.meta.subject, X, 460, W - 180, 90, 2);

  // top topics
  let y = 680;
  for (const tp of r.topics.slice(0, 5)) {
    const pct = Math.round(tp.probability * 100);
    g.font = font(600, 40);
    g.fillStyle = "#fff";
    wrap(g, tp.name, X, y, W - 360, 50, 1);
    g.font = font(700, 48);
    g.fillStyle = pct >= 70 ? "#FFD23F" : "#A8BCFF";
    g.textAlign = ar ? "left" : "right";
    g.fillText(`${pct}%`, ar ? 90 : W - 90, y);
    g.textAlign = ar ? "right" : "left";
    // bar
    g.fillStyle = "rgba(255,255,255,.14)";
    round(g, 90, y + 26, W - 180, 22, 11);
    g.fillStyle = pct >= 70 ? "#FFD23F" : "#8AA4FF";
    const bw = ((W - 180) * pct) / 100;
    round(g, ar ? W - 90 - bw : 90, y + 26, bw, 22, 11);
    if (tp.exams_seen > 0 && tp.times_asked > 0) {
      g.font = font(500, 30);
      g.fillStyle = "rgba(255,255,255,.75)";
      g.fillText(ar ? `اتسأل ${tp.times_asked} من ${tp.exams_seen} امتحانات` : `asked in ${tp.times_asked} of ${tp.exams_seen} exams`, X, y + 92);
    }
    y += 190;
  }

  // footer
  g.fillStyle = "#FFD23F";
  round(g, 90, H - 330, W - 180, 190, 40);
  g.fillStyle = "#14161F";
  g.textAlign = "center";
  g.font = font(700, 50);
  g.fillText(ar ? "اعرف إيه الأهم في مادتك إنت" : "Find out what matters in YOUR subject", W / 2, H - 240);
  g.font = font(600, 40);
  g.fillText("tawaqqa.gaddedhaeg.com", W / 2, H - 175);
  g.font = font(500, 28);
  g.fillStyle = "rgba(255,255,255,.6)";
  g.fillText(ar ? "احتمالات من امتحانات قديمة — مش ضمان، ومفيش أي تسريب" : "Probabilities from past exams — not a guarantee", W / 2, H - 70);

  return new Promise((ok) => c.toBlob((b) => ok(b!), "image/png"));
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (w <= 0) return;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2));
  g.fill();
}
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines: number) {
  const words = text.split(/\s+/);
  let line = "";
  let n = 0;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) {
      if (++n >= lines) return void g.fillText(`${line}…`, x, y);
      g.fillText(line, x, y);
      y += lh;
      line = w;
    } else line = t;
  }
  g.fillText(line, x, y);
}

/** Native share sheet with the image when supported, otherwise download it. */
export async function shareCard(r: AnalysisResult, lang: "ar" | "en") {
  const blob = await makeShareCard(r, lang);
  const file = new File([blob], `tawaqqa-${Date.now()}.png`, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: lang === "ar" ? "شوف إيه الأهم في مادتي 👀 tawaqqa.gaddedhaeg.com" : "What matters most in my subject — tawaqqa.gaddedhaeg.com" });
      return;
    } catch {
      /* cancelled → fall back to download */
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
