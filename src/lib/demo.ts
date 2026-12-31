// ডেমো সাইট (DEMO_MODE=true) — সবাই admin@demo.com দিয়ে ঢুকে ঘুরে দেখেন।
// - ডেমো অ্যাকাউন্টে (@demo.com) দোকানের সেটিংস সেভ হয় না; আপনার নিজের অ্যাকাউন্টে হয়
// - আসল SMS, ইমেইল, কুরিয়ার বুকিং বা বিজ্ঞাপনের ইভেন্ট যায় না — শুধু খাতায় লেখা
// - প্রতি রাতে ডাটা আগের মতো (lib/demo-reset.ts)

export const isDemo = () => process.env.DEMO_MODE === "true";

/** সবার জন্য খোলা ডেমো অ্যাকাউন্ট */
export function isDemoAccount(user: { email: string | null } | null | undefined) {
  return isDemo() && !!user?.email?.toLowerCase().endsWith("@demo.com");
}

export const DEMO_SAVE_MSG = "ডেমো সাইটে এই সেটিংস সেভ হয় না — নিজের দোকানে সব বদলাতে পারবেন";

export const DEMO_SEND_NOTE = "ডেমো সাইট — আসলে পাঠানো হয়নি";
