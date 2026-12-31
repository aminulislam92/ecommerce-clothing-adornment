// ছবি দিয়ে খোঁজা — সার্ভার আর ব্রাউজার দুই জায়গায় একই নিয়ম (মডেল বদলালে IMAGE_MODEL বদলাতে হবে,
// তখন সব পণ্যের ছাপ আবার বানাতে হয়)।
export const IMAGE_MODEL = "dinov2s-q8-v1";
export const IMAGE_MODEL_URL = "/models/dinov2-small-q8.onnx";
export const IMAGE_SIZE = 224;
export const VEC_DIM = 384;
export const IMAGE_MEAN = [0.485, 0.456, 0.406] as const;
export const IMAGE_STD = [0.229, 0.224, 0.225] as const;

export function normalize(v: number[]): number[] {
  let q = 0;
  for (const x of v) q += x * x;
  q = Math.sqrt(q) || 1;
  return v.map((x) => Math.round((x / q) * 1e6) / 1e6);
}
