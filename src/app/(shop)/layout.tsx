import { Suspense } from "react";
import {
  BottomNavWithCart,
  BrandStyle,
  ChatButton,
  HeaderSkeleton,
  SiteFooter,
  SiteHeader,
} from "@/components/shop/site-chrome";
import { DemoBanner } from "@/components/demo-banner";
import { AnnouncementBar } from "@/components/shop/announcement-bar";
import { Tracking } from "@/components/shop/tracking";
import { WishlistProvider, WishlistSync } from "@/components/shop/wishlist-store";
import { getMarketingPublic } from "@/lib/marketing";
import { connection } from "next/server";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <WishlistProvider>
      <div className="bg-paper flex min-h-screen flex-col">
        <Suspense fallback={null}>
          <WishlistSync />
        </Suspense>
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
        <Suspense fallback={null}>
          <AnnouncementBar />
        </Suspense>
        <Suspense fallback={null}>
          <BrandStyle />
        </Suspense>
        <Suspense fallback={<HeaderSkeleton />}>
          <SiteHeader />
        </Suspense>
        <main className="flex-1 pb-16 md:pb-0">{children}</main>
        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
        <Suspense fallback={null}>
          <ChatButton />
        </Suspense>
        {/* কুকি ও usePathname রিকোয়েস্ট-নির্ভর — cacheComponents-এ Suspense লাগে */}
        <Suspense fallback={null}>
          <BottomNavWithCart />
        </Suspense>
        <Suspense fallback={null}>
          <TrackingSlot />
        </Suspense>
      </div>
    </WishlistProvider>
  );
}

async function TrackingSlot() {
  // প্রতি রিকোয়েস্টে — বিল্ডের সময় ডাটাবেস থাকে না, আর পিক্সেল বদলালে সাথে সাথে খাটে
  await connection();
  const m = await getMarketingPublic();
  return <Tracking metaPixelId={m.metaPixelId} ga4Id={m.ga4Id} tiktokPixelId={m.tiktokPixelId} />;
}
