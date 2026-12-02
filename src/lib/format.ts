// টাকা ফরম্যাট: ১২৫০ → "৳1,250"
export function formatBDT(amount: number | string | { toString(): string }) {
  const n = typeof amount === "number" ? amount : Number(amount.toString());
  return "৳" + n.toLocaleString("en-BD", { maximumFractionDigits: 0 });
}

// বাংলাদেশি মোবাইল নম্বর যাচাই: 01XXXXXXXXX (১১ ডিজিট)
export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

// অর্ডার নম্বর: ORD-251203-4821
export function generateOrderNumber(date = new Date()) {
  const ymd = date.toISOString().slice(2, 10).replaceAll("-", "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${ymd}-${rand}`;
}
