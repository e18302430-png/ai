// «👁️ الصفحات المتصوّرة ببلاش»: a scanned PDF is just one photo per page. Pull each page's photo out of the
// PDF (no AI, no canvas), shrink it, and save it as a JPEG: then the FREE vision models can read it like any
// photo, and Gemini is no longer the only way to read a phone-scanned lecture. Pure JS (pdf.js + jpeg-js).

import jpeg from "jpeg-js";

export interface VisionImage { mime: "image/jpeg"; b64: string }

/** Longest side the free vision models get: enough for Arabic handwriting/print, small enough for their limits. */
export const VISION_SIDE = 1600;

/** RGBA pixels → a box-averaged smaller RGBA image (pure JS, good enough for text). */
export function shrinkRgba(data: Uint8Array, width: number, height: number, maxSide = VISION_SIDE): { data: Uint8Array; width: number; height: number } {
  const f = Math.max(width, height) / maxSide;
  if (f <= 1) return { data, width, height };
  const w = Math.max(1, Math.round(width / f));
  const h = Math.max(1, Math.round(height / f));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * f), y1 = Math.min(height, Math.max(y0 + 1, Math.floor((y + 1) * f)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * f), x1 = Math.min(width, Math.max(x0 + 1, Math.floor((x + 1) * f)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        let p = (yy * width + x0) * 4;
        for (let xx = x0; xx < x1; xx++, p += 4) { r += data[p]; g += data[p + 1]; b += data[p + 2]; n++; }
      }
      const o = (y * w + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

export function rgbaToJpeg(data: Uint8Array, width: number, height: number, maxSide = VISION_SIDE, quality = 80): VisionImage {
  const s = shrinkRgba(data, width, height, maxSide);
  const enc = jpeg.encode({ data: s.data, width: s.width, height: s.height }, quality);
  return { mime: "image/jpeg", b64: Buffer.from(enc.data).toString("base64") };
}

/** A big phone photo (JPEG) → a smaller JPEG for providers with tight upload limits. Other formats pass as they are. */
export function shrinkPhoto(buf: Buffer, mime: string, maxSide = VISION_SIDE): VisionImage | null {
  if (!/^image\/jpe?g$/.test(mime)) return null;
  try {
    const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 60, maxMemoryUsageInMB: 512 });
    return rgbaToJpeg(img.data, img.width, img.height, maxSide);
  } catch { return null; }
}

/**
 * The pages of a scanned PDF as JPEGs (the biggest picture on each page), up to `maxPages`.
 * Pages without a picture (typed text) are skipped: their text is read locally anyway.
 */
export async function pdfPageImages(buf: Buffer, maxPages = 12, maxSide = VISION_SIDE): Promise<{ page: number; image: VisionImage }[]> {
  const { extractImages, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const out: { page: number; image: VisionImage }[] = [];
  for (let p = 1; p <= Math.min(pdf.numPages, maxPages); p++) {
    try {
      const imgs = await extractImages(pdf, p);
      const big = imgs.filter((i) => i.width * i.height >= 200_000).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (big) out.push({ page: p, image: rgbaToJpeg(big.data, big.width, big.height, maxSide) });
    } catch { /* an unreadable page: skip it */ }
  }
  return out;
}
