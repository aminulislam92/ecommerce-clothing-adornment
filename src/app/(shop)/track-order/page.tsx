import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackOrderForm } from "@/components/shop/track-order-form";

export const metadata: Metadata = {
  title: "অর্ডার ট্র্যাক করুন",
  description: "অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন",
};

export default function TrackOrderPage({ searchParams }: PageProps<"/track-order">) {
  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="font-display text-2xl font-bold">অর্ডার ট্র্যাক করুন</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        অর্ডারের পর SMS বা সাকসেস পেজে পাওয়া অর্ডার নম্বর আর আপনার মোবাইল নম্বর দিন।
      </p>
      <div className="mt-5">
        <Suspense fallback={<TrackOrderForm />}>
          <WithParams searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

// সাকসেস পেজ থেকে ?order=... সহ এলে অর্ডার নম্বর আগেই বসানো থাকে
async function WithParams({
  searchParams,
}: {
  searchParams: PageProps<"/track-order">["searchParams"];
}) {
  const sp = await searchParams;
  const order = typeof sp.order === "string" ? sp.order.slice(0, 20) : "";
  return <TrackOrderForm initialOrderNumber={order} />;
}
