"use client";

import {
  IMAGE_MEAN,
  IMAGE_MODEL_URL,
  IMAGE_SIZE,
  IMAGE_STD,
  VEC_DIM,
  normalize,
} from "@/lib/image-vec";

/**
 * সার্ভারে মডেল না চললে — ব্রাউজারেই ছাপ বানানো (onnxruntime-web, /vendor/ort থেকে)।
 * প্রথমবার মডেল (~২৪ MB) আর ইঞ্জিন (~১৫ MB) নামে, পরে ব্রাউজারে জমা থাকে।
 */
type OrtWeb = typeof import("onnxruntime-web");
type Session = import("onnxruntime-web").InferenceSession;

let engine: Promise<{ ort: OrtWeb; s: Session }> | null = null;

async function fetchWithProgress(url: string, onProgress?: (p: number) => void) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error("মডেল নামানো গেল না");
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress?.(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

function loadEngine(onProgress?: (p: number) => void) {
  engine ??= (async () => {
    const ort: OrtWeb = await import(
      /* webpackIgnore: true */ /* turbopackIgnore: true */ "/vendor/ort/ort.wasm.min.mjs" as string
    );
    ort.env.wasm.wasmPaths = "/vendor/ort/";
    ort.env.wasm.numThreads = 1; // আলাদা হেডার ছাড়া একাধিক থ্রেড চলে না
    const model = await fetchWithProgress(IMAGE_MODEL_URL, onProgress);
    const s = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
    return { ort, s };
  })().catch((e) => {
    engine = null;
    throw e;
  });
  return engine;
}

async function toBitmap(src: Blob | string): Promise<ImageBitmap> {
  const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

function pixels(bmp: ImageBitmap, crop?: number): Float32Array {
  const c = document.createElement("canvas");
  c.width = c.height = IMAGE_SIZE;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, IMAGE_SIZE, IMAGE_SIZE);
  g.imageSmoothingQuality = "high";
  let sw = bmp.width;
  let sh = bmp.height;
  let sx = 0;
  let sy = 0;
  if (crop) {
    sw = Math.round(sw * crop);
    sh = Math.round(sh * crop);
    sx = Math.round((bmp.width - sw) / 2);
    sy = Math.round((bmp.height - sh) / 2);
  }
  // "cover" — ছোট দিকটা ২২৪, বাকিটা মাঝখান থেকে কাটা (সার্ভারের মতো)
  const side = Math.min(sw, sh);
  sx += Math.round((sw - side) / 2);
  sy += Math.round((sh - side) / 2);
  g.drawImage(bmp, sx, sy, side, side, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
  const d = g.getImageData(0, 0, IMAGE_SIZE, IMAGE_SIZE).data;
  const n = IMAGE_SIZE * IMAGE_SIZE;
  const f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++)
    for (let ch = 0; ch < 3; ch++)
      f[ch * n + i] = (d[i * 4 + ch] / 255 - IMAGE_MEAN[ch]) / IMAGE_STD[ch];
  return f;
}

/** ছবির ছাপ — withCenter হলে মাঝের অংশেরও */
export async function embedInBrowser(
  src: Blob | string,
  {
    withCenter = false,
    onProgress,
  }: { withCenter?: boolean; onProgress?: (p: number) => void } = {},
): Promise<number[][]> {
  const { ort, s } = await loadEngine(onProgress);
  const bmp = await toBitmap(src);
  const out: number[][] = [];
  for (const crop of withCenter ? [undefined, 0.6] : [undefined]) {
    const t = new ort.Tensor("float32", pixels(bmp, crop), [1, 3, IMAGE_SIZE, IMAGE_SIZE]);
    const r = await s.run({ [s.inputNames[0]]: t });
    const h = r[s.outputNames[0]];
    out.push(normalize(Array.from((h.data as Float32Array).subarray(0, VEC_DIM))));
  }
  bmp.close();
  return out;
}

/** ছবি ছোট করে পাঠানো — ৩৮৪px, JPEG (১৫–৩০ KB) */
export async function shrinkPhoto(file: Blob, max = 384): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("ছবি পড়া গেল না"))), "image/jpeg", 0.85),
  );
}
