import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

// আপলোড public/-এ নয়: প্রোডাকশনে বিল্ডের পরে public-এ যোগ হওয়া ফাইল নির্ভরযোগ্যভাবে সার্ভ হয় না,
// আর ডেপ্লয়ের rsync --delete থেকেও আলাদা রাখা সহজ। সার্ভ করে /uploads/[...path] রুট।
// turbopackIgnore: রানটাইম পাথ — বিল্ডের সময় পুরো প্রজেক্ট standalone-এ কপি হওয়া ঠেকায়
export const UPLOAD_DIR = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOAD_DIR ??
    path.join(/* turbopackIgnore: true */ process.cwd(), "uploads"),
);
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // ২ MB

const TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;
type Ext = keyof typeof TYPES;

/** ফাইলের প্রথম কয়েকটি বাইট দেখে আসল টাইপ বের করা — নাম বা MIME বিশ্বাস করা হয় না */
export function detectImageType(buf: Buffer): Ext | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "png";
  if (
    buf.length > 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  return null;
}

/** সম্ভব হলে WebP-তে রূপান্তর ও সর্বোচ্চ ১৬০০px; sharp না চললে আসল ফাইলই রাখা হয় */
async function optimize(buf: Buffer, ext: Ext): Promise<{ buf: Buffer; ext: Ext }> {
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(buf)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { buf: out, ext: "webp" };
  } catch {
    return { buf, ext };
  }
}

export async function saveImage(file: File): Promise<{ url: string } | { error: string }> {
  if (file.size === 0) return { error: "ফাইল খালি" };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "ছবি সর্বোচ্চ ২ MB হতে পারে" };

  const raw = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(raw);
  if (!type) return { error: "শুধু JPG, PNG বা WebP ছবি আপলোড করা যাবে" };

  const { buf, ext } = await optimize(raw, type);
  const now = new Date();
  const dir = path.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"));
  const name = `${randomBytes(12).toString("hex")}.${ext}`;

  const target = path.join(/* turbopackIgnore: true */ UPLOAD_DIR, dir);
  await mkdir(/* turbopackIgnore: true */ target, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ target, name), buf);
  return { url: `/uploads/${dir.replaceAll(path.sep, "/")}/${name}` };
}

/** /uploads/2026/12/abc.webp → ডিস্কের ফাইল (UPLOAD_DIR-এর বাইরে যাওয়া আটকানো) */
export async function readUpload(segments: string[]) {
  if (segments.some((s) => !/^[a-zA-Z0-9._-]+$/.test(s) || s.startsWith("."))) return null;
  const filePath = path.resolve(/* turbopackIgnore: true */ UPLOAD_DIR, ...segments);
  if (!filePath.startsWith(UPLOAD_DIR + path.sep)) return null;
  const ext = path.extname(filePath).slice(1) as Ext;
  if (!(ext in TYPES)) return null;
  try {
    return { body: await readFile(/* turbopackIgnore: true */ filePath), contentType: TYPES[ext] };
  } catch {
    return null;
  }
}

// ছোট মাপের ছবি — মোবাইলে ১৬০০px আসল ছবি নয়, দরকারমতো ছোটটা।
// প্রথমবার sharp দিয়ে বানিয়ে UPLOAD_DIR/.cache-এ রাখা (ডট-ফোল্ডার, তাই সরাসরি খোলা যায় না)।
export const IMAGE_WIDTHS = [240, 480, 800, 1200] as const;

export async function readUploadResized(segments: string[], width: number) {
  if (!(IMAGE_WIDTHS as readonly number[]).includes(width)) return null;
  const original = await readUpload(segments);
  if (!original) return null;
  const cached = path
    .join(/* turbopackIgnore: true */ UPLOAD_DIR, ".cache", `w${width}`, ...segments)
    .replace(/\.(jpg|png|webp)$/, ".webp");
  try {
    return { body: await readFile(/* turbopackIgnore: true */ cached), contentType: TYPES.webp };
  } catch {}
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(original.body).metadata();
    // আসলটাই ছোট হলে বড় করা নয়
    if ((meta.width ?? 0) <= width) return original;
    const body = await sharp(original.body).resize({ width }).webp({ quality: 78 }).toBuffer();
    await mkdir(/* turbopackIgnore: true */ path.dirname(cached), { recursive: true });
    await writeFile(/* turbopackIgnore: true */ cached, body);
    return { body, contentType: TYPES.webp };
  } catch {
    return original;
  }
}
