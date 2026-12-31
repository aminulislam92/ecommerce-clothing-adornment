import "server-only";
import path from "node:path";
import { stat } from "node:fs/promises";
import { cacheLife, cacheTag } from "next/cache";
import type { InferenceSession, Tensor } from "onnxruntime-node";
import { prisma } from "@/lib/prisma";
import { readUpload } from "@/lib/uploads";
import {
  IMAGE_MODEL,
  IMAGE_SIZE,
  IMAGE_MEAN,
  IMAGE_STD,
  VEC_DIM,
  normalize,
} from "@/lib/image-vec";

/**
 * ছবি দিয়ে খোঁজা — সার্ভারের অংশ।
 * মডেল (DINOv2-small) public/models-এ থাকে; প্রথম খোঁজার সময় মেমরিতে আসে, ১০ মিনিট কেউ না খুঁজলে ছেড়ে দেয়।
 * সার্ভারে না চললে (cPanel-এ লাইব্রেরি না চলা, মেমরি কম) এক ঘণ্টা আর চেষ্টা করে না — তখন কাস্টমারের ফোনে চলে।
 */

const MODEL_FILE = path.join(
  /* turbopackIgnore: true */ process.cwd(),
  "public/models/dinov2-small-q8.onnx",
);
const IDLE_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;

type Ort = typeof import("onnxruntime-node");
let ort: Ort | null = null;
let session: Promise<InferenceSession> | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
let brokenUntil = 0;
let lastError = "";

function touch() {
  if (idle) clearTimeout(idle);
  idle = setTimeout(async () => {
    const s = session;
    session = null;
    try {
      await (await s)?.release();
    } catch {}
  }, IDLE_MS);
  idle.unref?.();
}

async function getSession(): Promise<{ ort: Ort; s: InferenceSession } | null> {
  // হোস্টিংয়ে সমস্যা হলে .env-এ IMAGE_SEARCH_SERVER=off — তখন সব সময় কাস্টমারের ফোনে
  if (process.env.IMAGE_SEARCH_SERVER === "off") {
    lastError = "IMAGE_SEARCH_SERVER=off";
    return null;
  }
  if (Date.now() < brokenUntil) return null;
  try {
    ort ??= await import("onnxruntime-node");
    session ??= ort.InferenceSession.create(MODEL_FILE, {
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      graphOptimizationLevel: "all",
    });
    const s = await session;
    touch();
    return { ort, s };
  } catch (e) {
    session = null;
    brokenUntil = Date.now() + RETRY_MS;
    lastError = e instanceof Error ? e.message.slice(0, 200) : String(e);
    console.error("[image-search] সার্ভারে মডেল চলছে না:", lastError);
    return null;
  }
}

/** অ্যাডমিনে দেখানোর জন্য — সার্ভারে চলছে কিনা (দরকার হলে একবার চালিয়ে দেখে) */
export async function serverEngineStatus() {
  const ok = !!(await getSession());
  return { ok, error: ok ? null : lastError || "চালু হয়নি" };
}

async function toPixels(buf: Buffer, crop?: number): Promise<Float32Array> {
  const sharp = (await import("sharp")).default;
  let img = sharp(buf, { limitInputPixels: 40_000_000 })
    .rotate()
    .flatten({ background: "#ffffff" });
  if (crop) {
    // মাঝখানের অংশ — দূর থেকে তোলা ছবিতে পণ্য ছোট থাকে
    const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
    const w = Math.round(info.width * crop);
    const h = Math.round(info.height * crop);
    img = sharp(data).extract({
      left: Math.round((info.width - w) / 2),
      top: Math.round((info.height - h) / 2),
      width: w,
      height: h,
    });
  }
  const { data } = await img
    .resize(IMAGE_SIZE, IMAGE_SIZE, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const n = IMAGE_SIZE * IMAGE_SIZE;
  const f = new Float32Array(3 * n);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++)
      f[c * n + i] = (data[i * 3 + c] / 255 - IMAGE_MEAN[c]) / IMAGE_STD[c];
  return f;
}

/** একটা ছবির ছাপ; withCenter হলে মাঝের অংশেরও (খোঁজার সময়) — সার্ভারে না চললে null */
export async function embedImage(buf: Buffer, withCenter = false): Promise<number[][] | null> {
  const eng = await getSession();
  if (!eng) return null;
  const crops = withCenter ? [undefined, 0.6] : [undefined];
  const out: number[][] = [];
  for (const c of crops) {
    const t = new eng.ort.Tensor("float32", await toPixels(buf, c), [1, 3, IMAGE_SIZE, IMAGE_SIZE]);
    const r = await eng.s.run({ [eng.s.inputNames[0]]: t });
    const h = r[eng.s.outputNames[0]] as Tensor;
    out.push(normalize(Array.from((h.data as Float32Array).subarray(0, VEC_DIM))));
  }
  return out;
}

/** পণ্যের প্রথম ছবির ফাইল */
async function readProductImage(url: string): Promise<Buffer | null> {
  if (!url.startsWith("/uploads/")) return null;
  const f = await readUpload(url.slice("/uploads/".length).split("/"));
  return f?.body ?? null;
}

const firstImage = { orderBy: { position: "asc" as const }, take: 1, select: { url: true } };

/** একটা পণ্যের ছাপ বানানো (পণ্য সেভের পরে) — ছবি না বদলালে কিছু করে না */
export async function embedProduct(productId: string): Promise<"done" | "same" | "skip" | "fail"> {
  const p = await prisma.product.findUnique({
    where: { id: productId },
    select: { imageVecUrl: true, imageVecModel: true, images: firstImage },
  });
  const url = p?.images[0]?.url;
  if (!p || !url) {
    if (p?.imageVecUrl)
      await prisma.product.update({
        where: { id: productId },
        data: { imageVec: [], imageVecUrl: null, imageVecModel: null },
      });
    return "skip";
  }
  if (p.imageVecUrl === url && p.imageVecModel === IMAGE_MODEL) return "same";
  const buf = await readProductImage(url);
  if (!buf) return "skip";
  const v = await embedImage(buf);
  if (!v) return "fail";
  await prisma.product.update({
    where: { id: productId },
    data: { imageVec: v[0], imageVecUrl: url, imageVecModel: IMAGE_MODEL },
  });
  return "done";
}

/** যেসব পণ্যের ছাপ নেই বা পুরনো ছবির — অ্যাডমিনের "ছাপ তৈরি করুন"-এর জন্য */
export async function pendingProducts(limit = 500) {
  const rows = await prisma.product.findMany({
    select: { id: true, imageVecUrl: true, imageVecModel: true, images: firstImage },
    orderBy: { createdAt: "desc" },
  });
  const pending = rows
    .filter(
      (r) => r.images[0] && (r.imageVecUrl !== r.images[0].url || r.imageVecModel !== IMAGE_MODEL),
    )
    .map((r) => ({ id: r.id, url: r.images[0].url }));
  return {
    total: rows.filter((r) => r.images[0]).length,
    pending: pending.slice(0, limit),
    count: pending.length,
  };
}

/** সব পণ্যের ছাপ — ক্যাটালগ বদলালে নতুন করে */
async function productVectors(): Promise<{ id: string; v: number[] }[]> {
  "use cache";
  cacheTag("catalog");
  cacheLife("hours");
  const rows = await prisma.product.findMany({
    where: { isActive: true, imageVecModel: IMAGE_MODEL },
    select: { id: true, imageVec: true },
  });
  return rows
    .filter((r) => r.imageVec.length === VEC_DIM)
    .map((r) => ({ id: r.id, v: r.imageVec }));
}

// কত মিল হলে দেখাবে — পরীক্ষায় আসল মিল ০.৬৮+, অপ্রাসঙ্গিক ছবি ০.৪৭ পর্যন্ত
export const MIN_SCORE = 0.5;

/** খোঁজার ছবির ছাপ(গুলো) দিয়ে সবচেয়ে কাছের পণ্য */
export async function rankProducts(query: number[][], limit = 12) {
  const all = await productVectors();
  const scored = all.map(({ id, v }) => {
    let best = -1;
    for (const q of query) {
      let s = 0;
      for (let i = 0; i < VEC_DIM; i++) s += v[i] * q[i];
      if (s > best) best = s;
    }
    return { id, score: best };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0]?.score ?? 0;
  // সবচেয়ে ভালোটার চেয়ে অনেক কম মিলগুলো বাদ
  const floor = Math.max(MIN_SCORE, top - 0.3);
  return {
    best: top,
    hits: scored.filter((s) => s.score >= floor).slice(0, limit),
    indexed: all.length,
  };
}

/** ছাপ ঠিক আছে কিনা — ব্রাউজার থেকে আসা সংখ্যা যাচাই */
export function validVectors(x: unknown, max = 2): number[][] | null {
  if (!Array.isArray(x) || x.length < 1 || x.length > max) return null;
  const out: number[][] = [];
  for (const v of x) {
    if (!Array.isArray(v) || v.length !== VEC_DIM) return null;
    if (!v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1.0001))
      return null;
    out.push(normalize(v));
  }
  return out;
}

// ── মালিকের সেটিংস: চালু/বন্ধ ──
export async function imageSearchEnabled(): Promise<boolean> {
  "use cache";
  cacheTag("settings");
  cacheLife("hours");
  const row = await prisma.setting.findUnique({ where: { key: "imageSearch" } });
  const v = (row?.value ?? {}) as { enabled?: boolean };
  // মডেল ফাইল না থাকলে (বিল্ডে নামানো যায়নি) বোতাম দেখানো হয় না
  const hasModel = await stat(/* turbopackIgnore: true */ MODEL_FILE).then(
    () => true,
    () => false,
  );
  return v.enabled !== false && hasModel;
}

export async function setImageSearchEnabled(enabled: boolean) {
  await prisma.setting.upsert({
    where: { key: "imageSearch" },
    create: { key: "imageSearch", value: { enabled } },
    update: { value: { enabled } },
  });
}
