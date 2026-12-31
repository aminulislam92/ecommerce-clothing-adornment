// আপলোড করা ছবির srcset — ব্রাউজার স্ক্রিনের মাপ দেখে ছোটটা নেয়।
// বাইরের লিংক (যেমন অন্য সাইটের ছবি) হলে কিছু বদলায় না।
const WIDTHS = [240, 480, 800, 1200] as const;

const isUpload = (src: string) => src.startsWith("/uploads/");

export function imgAt(src: string, w: (typeof WIDTHS)[number]) {
  return isUpload(src) ? `${src}?w=${w}` : src;
}

/** <img {...responsive(src, "(min-width: 768px) 25vw, 50vw")} /> */
export function responsive(src: string, sizes: string, max: (typeof WIDTHS)[number] = 1200) {
  if (!isUpload(src)) return { src };
  const ws = WIDTHS.filter((w) => w <= max);
  return {
    src: imgAt(src, ws[ws.length - 1]),
    srcSet: [...ws.map((w) => `${src}?w=${w} ${w}w`), `${src} 1600w`].join(", "),
    sizes,
  };
}
