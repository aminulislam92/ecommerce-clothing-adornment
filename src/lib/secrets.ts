import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// API key/secret ডাটাবেসে এনক্রিপ্ট করে রাখা — ডাটাবেস ব্যাকআপ ফাঁস হলেও চাবি পড়া যাবে না।
// চাবি AUTH_SECRET থেকে; AUTH_SECRET বদলালে আগের চাবিগুলো আবার বসাতে হবে।
function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET সেট করা নেই");
  return createHash("sha256").update(`integrations:${secret}`).digest();
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${data.toString("base64")}`;
}

export function decryptSecret(value: string | null | undefined) {
  if (!value) return "";
  try {
    const [v, iv, tag, data] = value.split(":");
    if (v !== "v1") return "";
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString(
      "utf8",
    );
  } catch {
    return "";
  }
}

/** স্ক্রিনে দেখানোর জন্য — শেষ ৪টি অক্ষর */
export function maskSecret(plain: string) {
  return plain ? `••••${plain.slice(-4)}` : "";
}
