// ব্রাউজারেও লাগে — এখানে ডাটাবেস import নয়
import type { ExpenseCategory } from "@/generated/prisma/enums";

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  ADS: "বিজ্ঞাপন",
  RENT: "ভাড়া",
  SALARY: "বেতন",
  PACKAGING: "প্যাকেজিং",
  COURIER: "কুরিয়ার বিল",
  UTILITY: "বিদ্যুৎ/ইন্টারনেট",
  OTHER: "অন্যান্য",
};
export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABEL) as [
  ExpenseCategory,
  ...ExpenseCategory[],
];
