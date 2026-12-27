import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSite } from "@/lib/catalog";

// দোকানের নাম সেটিংস থেকে (বিল্ডে ডাটাবেস নয় — connection)
async function SiteName() {
  await connection();
  const site = await getSite();
  return <>{site.name}</>;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/40 flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="font-display text-brand mb-6 text-2xl font-bold">
        <Suspense fallback={<span className="invisible">দোকান</span>}>
          <SiteName />
        </Suspense>
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
