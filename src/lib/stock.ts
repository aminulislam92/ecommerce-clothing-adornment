// কম স্টকের সীমা — ভ্যারিয়েন্টে আলাদা সীমা না দিলে এটা খাটে
export const DEFAULT_LOW_STOCK = 5;

export const isLowStock = (v: { stock: number; lowStockAt: number | null }) =>
  v.stock <= (v.lowStockAt ?? DEFAULT_LOW_STOCK);
