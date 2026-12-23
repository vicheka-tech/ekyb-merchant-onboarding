"use client";

/**
 * On-device photo quality check for ID cards and documents.
 * Runs in the browser in a few milliseconds, nothing is uploaded.
 * It only looks for the problems we warn about: glare, part of the card cut off,
 * a blurry picture, or a picture that is too dark.
 */
export type PhotoIssue = "glare" | "cut_off" | "blurry" | "dark" | "unopened";

export type PhotoCheck = { ok: boolean; issues: PhotoIssue[]; metrics: Record<string, number> };

export function issueText(issue: PhotoIssue, thing = "card"): string {
  switch (issue) {
    case "glare": return `There's a bright reflection on the ${thing}. Tilt it a little or move away from the light.`;
    case "cut_off": return `Part of the ${thing} is cut off. Move back a little so all four corners are inside the frame.`;
    case "blurry": return "The photo is blurry. Hold your phone steady and tap the screen to focus.";
    case "dark": return "The photo is too dark. Move somewhere brighter.";
    case "unopened": return "We couldn't open this photo. Please use a JPG or PNG photo.";
  }
}

const SIZE = 800; // analyse at this long side, enough detail and fast on any phone

// Width / height of the thing when the photo is already cropped tight to it
const SHAPES = { card: 1.586, passport: 1.42, document: 0.707 } as const;

export async function checkPhoto(file: Blob, shape: keyof typeof SHAPES = "card"): Promise<PhotoCheck> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, issues: ["unopened"], metrics: {} }; // e.g. an iPhone HEIC file in Chrome: we can't tell if it's clear
  }
  const bmpW = bmp.width, bmpH = bmp.height;
  const scale = Math.min(1, SIZE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ok: true, issues: [], metrics: {} };
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const px = ctx.getImageData(0, 0, w, h).data;

  // Grey levels and overall brightness
  const grey = new Float32Array(w * h);
  let sum = 0;
  const x0 = Math.floor(w * 0.1), x1 = Math.ceil(w * 0.9), y0 = Math.floor(h * 0.1), y1 = Math.ceil(h * 0.9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      grey[y * w + x] = v;
      sum += v;
    }
  }
  const brightness = sum / (w * h);

  // Sharpness: variance of the Laplacian. Low = soft, blurry picture.
  let lapSum = 0, lapSq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const lap = grey[y * w + x - 1] + grey[y * w + x + 1] + grey[(y - 1) * w + x] + grey[(y + 1) * w + x] - 4 * grey[y * w + x];
      lapSum += lap; lapSq += lap * lap; n++;
    }
  }
  const lapMean = lapSum / Math.max(1, n);
  const sharpness = lapSq / Math.max(1, n) - lapMean * lapMean;

  // Glare: a solid patch of pure white. Split the middle of the photo into small cells
  // and count the cells that are almost all clipped white. White paper in a scan or a bright
  // photo is that white all over, so it only counts when the rest of the page is clearly darker.
  const clipped = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) clipped[i] = px[i * 4] >= 250 && px[i * 4 + 1] >= 250 && px[i * 4 + 2] >= 250 ? 1 : 0;
  const cell = Math.max(8, Math.round(Math.min(w, h) / 30));
  const cellStarts: number[] = [];
  const light: number[] = []; // how bright the paper is, cell by cell (dark tables and print left out)
  for (let cy = y0; cy + cell <= y1; cy += cell) {
    for (let cx = x0; cx + cell <= x1; cx += cell) {
      cellStarts.push(cy * w + cx);
      const greys: number[] = [];
      for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) greys.push(grey[(cy + y) * w + cx + x]);
      const bright = greys.sort((a, b) => a - b)[Math.floor(greys.length * 0.8)]; // the paper between the letters
      if (bright > 120) light.push(bright);
    }
  }
  light.sort((a, b) => a - b);
  const paper = light[Math.floor(light.length / 2)] ?? 0;
  // In a bright photo, white printed on the card (behind the face photo) is pure white too.
  if (paper >= 220) removePrintedWhite(clipped, grey, w, h);
  const glareCells = cellStarts.filter((start) => {
    let white = 0;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) white += clipped[start + y * w + x];
    return white > cell * cell * 0.7;
  }).length;
  const glare = cellStarts.length && paper < 245 ? glareCells / cellStarts.length : 0;

  // Cut off: the photo's corners show the table or background.
  // Look only at the very rim, so a card that nearly fills the frame isn't mistaken for a cut-off one.
  const rim = Math.max(2, Math.round(Math.min(w, h) * 0.008));
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const patch = (cx: number, cy: number) => {
    const acc = [0, 0, 0]; let k = 0;
    for (let y = Math.max(0, cy - rim); y <= Math.min(h - 1, cy + rim); y++) for (let x = Math.max(0, cx - rim); x <= Math.min(w - 1, cx + rim); x++) { const c = at(x, y); acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; k++; }
    return acc.map((v) => v / k);
  };
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const m = rim;
  const TL = patch(m, m), TR = patch(w - 1 - m, m), BL = patch(m, h - 1 - m), BR = patch(w - 1 - m, h - 1 - m);
  const corners = [TL, TR, BR, BL];
  // How far each corner is from the others: one odd corner out = a card corner is cut off.
  const odd = corners.map((c, i) => corners.filter((_, j) => j !== i).every((o) => dist(c, o) > 60));
  const othersAgree = (i: number) => { const rest = corners.filter((_, j) => j !== i); return rest.every((a) => rest.every((b) => dist(a, b) < 45)); };
  const cornerCut = odd.some((o, i) => o && othersAgree(i));
  // Walk along each edge of the photo. Uneven light or a vignette changes the colour slowly;
  // a card running past the edge makes a sharp jump (background -> card). Only count sharp jumps.
  const smooth = (x: number, y: number) => patch(Math.round(x), Math.round(y));
  const edgeJump = (get: (t: number) => number[]) => {
    const steps = 80; const prof = [];
    for (let s = 0; s <= steps; s++) prof.push(get(s / steps));
    let jump = 0;
    for (let i = 0; i + 3 <= steps; i++) jump = Math.max(jump, dist(prof[i], prof[i + 3]));
    return jump;
  };
  const sideJumps = [
    edgeJump((t) => smooth(m + t * (w - 1 - 2 * m), m)),
    edgeJump((t) => smooth(w - 1 - m, m + t * (h - 1 - 2 * m))),
    edgeJump((t) => smooth(m + t * (w - 1 - 2 * m), h - 1 - m)),
    edgeJump((t) => smooth(m, m + t * (h - 1 - 2 * m))),
  ];
  const cutSides = sideJumps.filter((j) => j > 45).length;
  // Only judge framing when we can see the background: at least one clean edge of the photo.
  // A photo already cropped to the card's own shape (a scan) is never "cut off".
  // When unsure, let the photo through: a false warning is worse than a missed one.
  const ratio = bmpW / bmpH;
  const croppedToShape = [SHAPES[shape], 1 / SHAPES[shape]].some((r) => Math.abs(ratio - r) / r < 0.04);
  const seesBackground = sideJumps.some((j) => j < 20);
  const cut = !croppedToShape && seesBackground && (cornerCut || cutSides > 0);

  const issues: PhotoIssue[] = [];
  if (brightness < 45) issues.push("dark");
  if (glare >= 0.015) issues.push("glare");
  if (cut) issues.push("cut_off");
  if (sharpness < 30 && brightness >= 45) issues.push("blurry");
  return {
    ok: issues.length === 0,
    issues,
    metrics: { brightness: Math.round(brightness), glare: +glare.toFixed(3), paper: Math.round(paper), sharpness: Math.round(sharpness), cutSides, cornerCut: cornerCut ? 1 : 0 },
  };
}

/**
 * Clear the white patches that are printed on the card. They have crisp edges (the photo's frame,
 * the person's hair), while a reflection on bright paper fades out softly.
 */
function removePrintedWhite(clipped: Uint8Array, grey: Float32Array, w: number, h: number) {
  const seen = new Uint8Array(w * h);
  const patch = new Int32Array(w * h); // the pixels of the patch being followed
  for (let start = 0; start < w * h; start++) {
    if (!clipped[start] || seen[start]) continue;
    let size = 0, edge = 0, crisp = 0;
    patch[size++] = start; seen[start] = 1;
    for (let k = 0; k < size; k++) {
      const x = patch[k] % w, y = Math.floor(patch[k] / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const next = ny * w + nx;
        if (clipped[next]) { if (!seen[next]) { seen[next] = 1; patch[size++] = next; } continue; }
        edge++;
        const ox = Math.min(w - 1, Math.max(0, x + dx * 3)), oy = Math.min(h - 1, Math.max(0, y + dy * 3));
        if (grey[oy * w + ox] < 225) crisp++;
      }
    }
    if (edge && crisp / edge > 0.45) for (let k = 0; k < size; k++) clipped[patch[k]] = 0;
  }
}
