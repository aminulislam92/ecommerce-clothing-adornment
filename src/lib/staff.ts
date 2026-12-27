// স্টাফের রোল ও তাদের কাজের সংক্ষেপ — permissions.ts-এর সাথে মিল রেখে
export const ROLE_OPTIONS = [
  { value: "STAFF", label: "স্টাফ", hint: "অর্ডার দেখা, কনফার্ম, প্যাক ও কুরিয়ার বুকিং" },
  { value: "MANAGER", label: "ম্যানেজার", hint: "স্টাফের সব + পণ্য, কাস্টমার, কুপন ও রিপোর্ট" },
  { value: "ADMIN", label: "অ্যাডমিন", hint: "সবকিছু — সেটিংস ও স্টাফ সহ" },
] as const;
