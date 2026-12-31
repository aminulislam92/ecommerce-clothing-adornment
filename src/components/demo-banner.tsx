import Link from "next/link";
import { connection } from "next/server";
import { isDemo } from "@/lib/demo";

// ডেমো সাইটের উপরে সরু ফিতা — ভিজিটর যেন বোঝেন অর্ডার আসল নয়, আর কোথায় অ্যাডমিন দেখবেন।
// connection(): DEMO_MODE সার্ভার চালুর সময়ের, বিল্ডের সময়ের নয়।
export async function DemoBanner({ admin = false }: { admin?: boolean }) {
  await connection();
  if (!isDemo()) return null;
  return (
    <div
      role="note"
      aria-label="ডেমো সাইট"
      className="bg-foreground text-background px-3 py-1.5 text-center text-xs leading-relaxed sm:text-sm"
    >
      {admin ? (
        <>
          ডেমো — সেটিংস সেভ হয় না, SMS/ইমেইল/কুরিয়ারে আসলে কিছু যায় না। প্রতি রাতে সব আগের মতো হয়ে যায়।
        </>
      ) : (
        <>
          এটা ডেমো দোকান — অর্ডার আসল নয়, প্রতি রাতে সব আগের মতো হয়ে যায়।{" "}
          <Link href="/admin" className="font-semibold underline underline-offset-2">
            অ্যাডমিন দেখুন
          </Link>{" "}
          (admin@demo.com / demo1234)
        </>
      )}
    </div>
  );
}
