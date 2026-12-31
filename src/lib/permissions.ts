import type { Role } from "@/generated/prisma/enums";

// অ্যাডমিন প্যানেলে ঢুকতে পারে যারা
export const STAFF_ROLES: Role[] = ["STAFF", "MANAGER", "ADMIN"];

// কোন রোল কী করতে পারবে — নতুন ফিচার এলে এখানে permission যোগ করুন
const PERMISSIONS = {
  "dashboard:view": ["STAFF", "MANAGER", "ADMIN"],
  "orders:view": ["STAFF", "MANAGER", "ADMIN"],
  "orders:update": ["STAFF", "MANAGER", "ADMIN"],
  "products:view": ["STAFF", "MANAGER", "ADMIN"],
  "products:edit": ["MANAGER", "ADMIN"],
  "customers:view": ["MANAGER", "ADMIN"],
  "coupons:manage": ["MANAGER", "ADMIN"],
  "reports:view": ["MANAGER", "ADMIN"],
  "settings:manage": ["ADMIN"],
  // ইউজার নিয়ন্ত্রণ: ম্যানেজার দেখতে ও কাস্টমারের নাম/লগইন বন্ধ করতে পারেন, বাকি সব শুধু অ্যাডমিন
  "users:view": ["MANAGER", "ADMIN"],
  "users:manage": ["ADMIN"],
  // ক্রয়, সাপ্লায়ার ও স্টক সমন্বয়
  "purchases:manage": ["MANAGER", "ADMIN"],
  "inventory:manage": ["MANAGER", "ADMIN"],
  // খরচ লেখা ও লাভ-ক্ষতির হিসাব
  "expenses:manage": ["MANAGER", "ADMIN"],
  "reports:profit": ["MANAGER", "ADMIN"],
  // কুরিয়ারের পাওনা, টাকা বুঝে নেওয়া
  "couriers:manage": ["MANAGER", "ADMIN"],
  "notifications:send": ["MANAGER", "ADMIN"],
} as const satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isStaff(role?: Role | null): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** ইউজার পেজে দেখানোর জন্য — অনুমতির সহজ নাম */
export const PERMISSION_LABEL: Record<Permission, string> = {
  "dashboard:view": "ড্যাশবোর্ড",
  "orders:view": "অর্ডার দেখা",
  "orders:update": "অর্ডার কনফার্ম ও কুরিয়ার",
  "products:view": "পণ্য দেখা",
  "products:edit": "পণ্য যোগ ও বদল",
  "customers:view": "কাস্টমার",
  "coupons:manage": "কুপন",
  "reports:view": "রিপোর্ট",
  "settings:manage": "সেটিংস",
  "users:view": "ইউজার দেখা",
  "users:manage": "ইউজার নিয়ন্ত্রণ",
  "purchases:manage": "ক্রয় ও সাপ্লায়ার",
  "inventory:manage": "স্টক সমন্বয়",
  "expenses:manage": "খরচ",
  "reports:profit": "লাভ-ক্ষতি",
  "couriers:manage": "কুরিয়ারের হিসাব",
  "notifications:send": "কাস্টমারকে নোটিফিকেশন",
};

export function permissionsFor(role: Role): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}
