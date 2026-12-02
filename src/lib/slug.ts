// "Cotton Panjabi — White" → "cotton-panjabi-white"
// বাংলা-শুধু নাম হলে খালি হয়ে যায় — তখন এলোমেলো স্লাগ, পরে অ্যাডমিন বদলাতে পারবেন
export function slugify(input: string): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || `item-${Math.random().toString(36).slice(2, 8)}`;
}

/** একই স্লাগ আগে থাকলে -2, -3 … যোগ করে */
export async function uniqueSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = slugify(base);
  let slug = root;
  for (let i = 2; await exists(slug); i++) slug = `${root}-${i}`;
  return slug;
}
