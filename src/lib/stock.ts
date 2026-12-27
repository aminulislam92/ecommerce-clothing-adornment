// কম স্টকের সীমা — ভ্যারিয়েন্টে আলাদা সীমা না দিলে এটা খাটে
export const DEFAULT_LOW_STOCK = 5;

export const isLowStock = (v: { stock: number; lowStockAt: number | null }) =>
  v.stock <= (v.lowStockAt ?? DEFAULT_LOW_STOCK);

export const STOCK_REASON_LABEL: Record<string, string> = {
  SALE: "বিক্রি",
  CANCEL: "বাতিলে ফেরত",
  RETURN: "ফেরত এসেছে",
  ORDER_EDIT: "অর্ডার এডিট",
  PRODUCT_EDIT: "পণ্যের ফর্মে বদল",
  INITIAL: "শুরুর স্টক",
  PURCHASE: "ক্রয়ের মাল",
  ADJUST: "সমন্বয়",
  DAMAGE: "নষ্ট",
  LOSS: "হারানো",
  COUNT: "গণনা",
};
