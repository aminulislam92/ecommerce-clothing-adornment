import { Suspense } from "react";
import { BottomNav } from "@/components/shop/bottom-nav";
import {
  BrandStyle,
  ChatButton,
  HeaderSkeleton,
  SiteFooter,
  SiteHeader,
} from "@/components/shop/site-chrome";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="bg-paper flex min-h-screen flex-col">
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
      {/* usePathname রিকোয়েস্ট-নির্ভর — cacheComponents-এ Suspense লাগে */}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
