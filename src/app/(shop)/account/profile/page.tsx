import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { profileView } from "@/lib/profile-view";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileForms } from "@/components/profile-forms";

export const metadata: Metadata = { title: "প্রোফাইল", robots: { index: false } };

export default function ProfilePage() {
  return (
    <section className="container mx-auto max-w-2xl px-4 py-8">
      <Link
        href="/account"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" /> আমার অ্যাকাউন্ট
      </Link>
      <h1 className="font-display mt-2 mb-5 text-2xl font-bold">প্রোফাইল</h1>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Profile />
      </Suspense>
    </section>
  );
}

async function Profile() {
  const user = await requireUser("/account/profile");
  return <ProfileForms view={await profileView(user.id, false)} />;
}
