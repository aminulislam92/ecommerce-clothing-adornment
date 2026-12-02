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
  "staff:manage": ["ADMIN"],
} as const satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isStaff(role?: Role | null): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
