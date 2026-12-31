import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCartLines } from "@/lib/cart";
import { getSite } from "@/lib/catalog";
import { getCurrentUser } from "@/lib/dal";
import { getIntegrations, isOnlinePaymentOn } from "@/lib/integrations";
import { listAddresses } from "@/lib/addresses";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { getAutoOffers } from "@/lib/offers";

export const metadata: Metadata = { title: "চেকআউট", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="font-display text-2xl font-bold">অর্ডার করুন</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        অ্যাকাউন্ট লাগবে না — নাম, নম্বর আর ঠিকানা দিলেই হবে।
      </p>
      <div className="mt-5">
        <Suspense fallback={<Skeleton className="h-[640px] w-full rounded-2xl" />}>
          <CheckoutContent />
        </Suspense>
      </div>
    </div>
  );
}

async function CheckoutContent() {
  const lines = await getCartLines();
  if (lines.length === 0 || lines.some((l) => !l.available)) redirect("/cart");
  const site = await getSite();
  const [user, integrations, offers] = await Promise.all([
    getCurrentUser(),
    getIntegrations(),
    getAutoOffers(),
  ]);
  const addresses = user ? await listAddresses(user.id) : [];
  return (
    <CheckoutForm
      lines={lines.map(({ id, variantId, title, variantInfo, price, quantity, image }) => ({
        id,
        variantId,
        title,
        variantInfo,
        price,
        quantity,
        image,
      }))}
      rates={{
        deliveryInsideDhaka: site.deliveryInsideDhaka,
        deliverySubDhaka: site.deliverySubDhaka,
        deliveryOutsideDhaka: site.deliveryOutsideDhaka,
      }}
      defaults={{ name: user?.name ?? "", phone: user?.phone ?? "" }}
      onlinePayment={isOnlinePaymentOn(integrations)}
      addresses={addresses}
      loggedIn={!!user}
      offers={offers}
    />
  );
}
