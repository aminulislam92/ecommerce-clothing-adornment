import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AlertCircle, Clock, XCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { LAST_ORDER_COOKIE } from "@/lib/cart";
import { getSite } from "@/lib/catalog";
import { formatBDT } from "@/lib/format";
import { PAYMENT_TIMEOUT_MIN } from "@/lib/payment/online";
import { Skeleton } from "@/components/ui/skeleton";
import { PayActions } from "@/components/shop/pay-actions";

export const metadata: Metadata = { title: "পেমেন্ট", robots: { index: false } };

export default function PayPage({ params, searchParams }: PageProps<"/order/pay/[orderNumber]">) {
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-2xl" />}>
        <Pay params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const MESSAGE: Record<string, { title: string; text: string }> = {
  failed: {
    title: "পেমেন্ট হয়নি",
    text: "টাকা কাটা হয়নি। আবার চেষ্টা করুন, অথবা পণ্য হাতে পেয়ে টাকা দিন।",
  },
  cancelled: {
    title: "পেমেন্ট বাতিল করেছেন",
    text: "অর্ডারটি রাখা আছে। চাইলে আবার পেমেন্ট করুন, অথবা পণ্য হাতে পেয়ে টাকা দিন।",
  },
  error: {
    title: "পেমেন্ট পেজ খোলা যায়নি",
    text: "অর্ডার সেভ হয়েছে। একটু পরে আবার চেষ্টা করুন, অথবা পণ্য হাতে পেয়ে টাকা দিন।",
  },
};

async function Pay({
  params,
  searchParams,
}: {
  params: PageProps<"/order/pay/[orderNumber]">["params"];
  searchParams: PageProps<"/order/pay/[orderNumber]">["searchParams"];
}) {
  const [{ orderNumber }, sp] = await Promise.all([params, searchParams]);
  const mine = (await cookies()).get(LAST_ORDER_COOKIE)?.value === orderNumber;
  const site = await getSite();
  if (!mine)
    return (
      <Box icon={<AlertCircle className="text-muted-foreground mx-auto size-12" />}>
        <h1 className="font-display mt-3 text-xl font-bold">অর্ডার {orderNumber}</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          অর্ডারের অবস্থা জানতে{" "}
          <Link href="/track-order" className="text-primary underline">
            অর্ডার ট্র্যাক
          </Link>{" "}
          করুন বা {site.phone ? `${site.phone} নম্বরে ` : ""}ফোন করুন।
        </p>
      </Box>
    );

  const order = await prisma.order.findUnique({ where: { orderNumber } });
  if (!order) redirect("/");
  if (order.paymentStatus === "PAID" || order.paymentMethod === "COD")
    redirect(`/order/success/${orderNumber}`);

  if (order.status === "CANCELLED")
    return (
      <Box icon={<Clock className="text-muted-foreground mx-auto size-12" />}>
        <h1 className="font-display mt-3 text-xl font-bold">অর্ডারটি বাতিল হয়ে গেছে</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {PAYMENT_TIMEOUT_MIN} মিনিটের মধ্যে পেমেন্ট না হওয়ায় অর্ডার {orderNumber} বাতিল হয়েছে। টাকা
          কেটে থাকলে {site.phone ? `${site.phone} নম্বরে ` : "আমাদের "}ফোন করুন।
        </p>
        <Link
          href="/products"
          className="bg-brand text-brand-ink mt-5 inline-flex h-11 items-center rounded-xl px-5 font-medium"
        >
          আবার কেনাকাটা করুন
        </Link>
      </Box>
    );

  const msg = MESSAGE[String(sp.status)] ?? {
    title: "পেমেন্ট বাকি আছে",
    text: "অর্ডার সেভ হয়েছে, কিন্তু পেমেন্ট এখনো হয়নি।",
  };
  return (
    <Box icon={<XCircle className="mx-auto size-12 text-amber-600" strokeWidth={1.6} />}>
      <h1 className="font-display mt-3 text-xl font-bold">{msg.title}</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        অর্ডার নম্বর <span className="text-foreground font-semibold">{orderNumber}</span>
      </p>
      <p className="bg-shelf mt-4 rounded-xl p-3 text-left text-sm">{msg.text}</p>
      <p className="text-muted-foreground mt-2 text-left text-xs">
        {PAYMENT_TIMEOUT_MIN} মিনিটের মধ্যে কিছু না করলে অর্ডারটি নিজে বাতিল হয়ে যাবে।
      </p>
      <div className="mt-5">
        <PayActions orderNumber={orderNumber} total={formatBDT(order.total)} />
      </div>
    </Box>
  );
}

function Box({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-background rounded-2xl border p-6 text-center">
      {icon}
      {children}
    </div>
  );
}
