// ডেলিভারির পরে কাস্টমারের ফেরত/বদল — লেবেল ও নিয়ম

export const RETURN_REASON_LABEL: Record<string, string> = {
  SIZE: "সাইজ মেলেনি",
  DAMAGED: "নষ্ট/ত্রুটিপূর্ণ এসেছে",
  WRONG_ITEM: "ভুল পণ্য গেছে",
  NOT_AS_DESCRIBED: "ছবি/বর্ণনার সাথে মেলেনি",
  CHANGED_MIND: "মত বদলেছেন",
  OTHER: "অন্য কারণ",
};
export const RETURN_REASONS = Object.keys(RETURN_REASON_LABEL) as [string, ...string[]];

export const RETURN_STATUS_LABEL: Record<string, string> = {
  REQUESTED: "পণ্য আসার অপেক্ষায়",
  RECEIVED: "পণ্য হাতে এসেছে",
  CLOSED: "শেষ",
  CANCELLED: "বাতিল",
};

export const RETURN_TYPE_LABEL: Record<string, string> = {
  RETURN: "ফেরত — টাকা ফেরত",
  EXCHANGE: "বদল — অন্য সাইজ/রঙ/পণ্য",
};

export const REFUND_METHOD_LABEL: Record<string, string> = {
  CASH: "নগদ",
  BKASH: "বিকাশ",
  NAGAD: "নগদ (মোবাইল)",
  BANK: "ব্যাংক",
};

/** RT-২৬১২২৭-৪৮২১ */
export function generateReturnNumber(now = new Date()) {
  const d = new Date(now.getTime() + 6 * 3600 * 1000);
  return `RT-${d.toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export const RETURN_TONE: Record<string, string> = {
  REQUESTED: "bg-amber-100 text-amber-950",
  RECEIVED: "bg-sky-100 text-sky-900",
  CLOSED: "bg-emerald-100 text-emerald-900",
  CANCELLED: "bg-muted text-muted-foreground",
};
