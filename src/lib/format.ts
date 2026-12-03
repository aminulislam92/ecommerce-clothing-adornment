// টাকা ফরম্যাট: ১২৫০ → "৳1,250"
export function formatBDT(amount: number | string | { toString(): string }) {
  const n = typeof amount === "number" ? amount : Number(amount.toString());
  return "৳" + n.toLocaleString("en-BD", { maximumFractionDigits: 0 });
}

// বাংলাদেশি মোবাইল নম্বর যাচাই: 01XXXXXXXXX (১১ ডিজিট)
export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

// অর্ডার নম্বর: ORD-251203-4821
// তারিখ বাংলাদেশ সময়ে (UTC+6) — রাত ১২টার পরের অর্ডার যেন আগের দিনের নম্বর না পায়
export function generateOrderNumber(date = new Date()) {
  const dhaka = new Date(date.getTime() + 6 * 60 * 60 * 1000);
  const ymd = dhaka.toISOString().slice(2, 10).replaceAll("-", "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${ymd}-${rand}`;
}

// 25 → "২৫" (ছাড়ের ট্যাগ, ছোট সংখ্যা — দাম ইংরেজি অঙ্কেই থাকে, দেশে সেটাই প্রচলিত)
const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
export function toBnDigits(value: number | string) {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}
