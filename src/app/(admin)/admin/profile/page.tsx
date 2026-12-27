import type { Metadata } from "next";
import { Suspense } from "react";
import { requireStaff } from "@/lib/dal";
import { profileView } from "@/lib/profile-view";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileForms } from "@/components/profile-forms";

export const metadata: Metadata = { title: "আমার প্রোফাইল" };

export default function AdminProfilePage() {
  return (
    <div className="grid max-w-2xl gap-4">
      <div>
        <h1 className="text-2xl font-bold">আমার প্রোফাইল</h1>
        <p className="text-muted-foreground text-sm">
          নিজের নাম, লগইনের মোবাইল/ইমেইল আর পাসওয়ার্ড। রোল বদলাতে পারেন শুধু অন্য একজন অ্যাডমিন।
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const user = await requireStaff("/admin/profile");
  return <ProfileForms view={await profileView(user.id, true)} />;
}
