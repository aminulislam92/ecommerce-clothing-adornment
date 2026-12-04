import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

// টাইটেলে দোকানের নাম রিকোয়েস্টের সময় আসে — এই মার্কার Next.js-কে জানায় যে পেজটির
// কিছু অংশ ইচ্ছা করেই রানটাইমে (বাকি পেজ আগে থেকেই তৈরি থাকে)
async function RuntimeMarker() {
  await connection();
  return null;
}

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-3xl font-bold">পেজটি পাওয়া যায়নি</h1>
      <p className="text-muted-foreground mt-3">লিংকটি ভুল হতে পারে, অথবা পণ্যটি আর বিক্রি হচ্ছে না।</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="bg-brand text-brand-ink rounded-full px-6 py-2.5 font-medium">
          হোমে ফিরুন
        </Link>
        <Link href="/products" className="rounded-full border px-6 py-2.5 font-medium">
          সব পণ্য দেখুন
        </Link>
      </div>
      <Suspense fallback={null}>
        <RuntimeMarker />
      </Suspense>
    </div>
  );
}
