// ছবি দিয়ে খোঁজার ফাইল তৈরি — `npm run build`-এর আগে নিজে চলে।
// ১) ছবি-চেনা মডেল (DINOv2-small, ~২৪ MB) — নির্দিষ্ট সংস্করণ, sha256 মিলিয়ে; আগে থাকলে আবার নামায় না
// ২) ব্রাউজারের ইঞ্জিন (onnxruntime-web) — সার্ভারে মডেল না চললে কাস্টমারের ফোনে চলে
// দুটোই git-এ রাখা হয় না (.gitignore), বিল্ডের সময় public/-এ আসে।
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const MODEL_URL =
  "https://huggingface.co/Xenova/dinov2-small/resolve/c2bb04a51fab207c420665f1946016107bffc701/onnx/model_quantized.onnx";
const MODEL_SHA256 = "3afdc8bc63b50558d6e5770f5b799bb82455c2311183a2de43803f343a29d917";
const modelFile = path.join(root, "public/models/dinov2-small-q8.onnx");

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  );

async function model() {
  if (await exists(modelFile)) {
    if (sha(await readFile(modelFile)) === MODEL_SHA256) return console.log("✓ মডেল আছে");
    console.log("! মডেল ফাইল মেলেনি — আবার নামানো হচ্ছে");
  }
  if (process.env.SKIP_IMAGE_MODEL === "1")
    return console.log("— SKIP_IMAGE_MODEL=1, মডেল নামানো হলো না");
  console.log("↓ মডেল নামানো হচ্ছে (~২৪ MB)…");
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`মডেল নামানো গেল না: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== MODEL_SHA256) throw new Error("মডেলের sha256 মেলেনি — ফাইল নষ্ট বা বদলানো");
  await mkdir(path.dirname(modelFile), { recursive: true });
  await writeFile(modelFile + ".tmp", buf);
  await rename(modelFile + ".tmp", modelFile);
  console.log("✓ মডেল নামানো হয়েছে");
}

async function browserEngine() {
  const src = path.join(root, "node_modules/onnxruntime-web/dist");
  const dst = path.join(root, "public/vendor/ort");
  await mkdir(dst, { recursive: true });
  for (const f of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"])
    await copyFile(path.join(src, f), path.join(dst, f));
  console.log("✓ ব্রাউজারের ইঞ্জিন কপি হয়েছে");
}

try {
  await browserEngine();
  await model();
} catch (e) {
  // মডেল ছাড়াও দোকান চলে — শুধু ছবি দিয়ে খোঁজা বন্ধ থাকে
  console.warn("⚠ ছবি দিয়ে খোঁজার ফাইল তৈরি হয়নি:", e.message);
}
