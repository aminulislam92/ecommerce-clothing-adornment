// অ্যাডমিন তালিকার জন্য searchParams থেকে পেজ/সার্চ পড়া
export const PAGE_SIZE = 20;

type SP = Record<string, string | string[] | undefined>;

export function getParam(sp: SP, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function getPage(sp: SP): number {
  const n = Number(getParam(sp, "page"));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function paginate(page: number, pageSize = PAGE_SIZE) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
