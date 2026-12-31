import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MessageCircle, Phone, ShoppingBag } from "lucide-react";
import { getCartCount } from "@/lib/cart";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NotificationBell } from "@/components/shop/notification-bell";
import { BottomNav } from "@/components/shop/bottom-nav";
import { getCategoryTree, getSite } from "@/lib/catalog";
import { getMarketingPublic } from "@/lib/marketing";
import {
  FacebookIcon,
  InstagramIcon,
  TiktokIcon,
  YoutubeIcon,
} from "@/components/shop/social-icons";
import { formatBDT, toBnDigits } from "@/lib/format";
import { SearchBox } from "@/components/shop/search-box";
import { imageSearchEnabled } from "@/lib/image-search";
import { MobileMenu } from "@/components/shop/mobile-menu";

// সাইট সেটিংস থেকে ব্র্যান্ড রং — white-label
export async function BrandStyle() {
  await connection();
  const site = await getSite();
  const safe = /^#[0-9a-fA-F]{6}$/.test(site.primaryColor) ? site.primaryColor : "#B0174F";
  return <style>{`:root{--brand:${safe}}`}</style>;
}

export async function SiteHeader() {
  await connection(); // ডাটা বিল্ডের সময় নয়, রানটাইমে (তারপর "use cache")
  const [site, categories, lens] = await Promise.all([
    getSite(),
    getCategoryTree(),
    imageSearchEnabled(),
  ]);
  return (
    <header className="bg-background/95 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <MobileMenu categories={categories} siteName={site.name} />
        <Link
          href="/"
          className="font-display text-brand shrink-0 text-2xl leading-none font-extrabold"
        >
          {site.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={site.logo} alt={site.name} className="h-9 w-auto" />
          ) : (
            site.name
          )}
        </Link>
        <SearchBox className="ml-auto hidden max-w-md flex-1 md:block" lens={lens} />
        {site.phone ? (
          <a
            href={`tel:${site.phone}`}
            className="ml-auto hidden items-center gap-2 text-sm font-medium md:ml-4 lg:flex"
          >
            <Phone className="text-brand size-4" /> {site.phone}
          </a>
        ) : null}
        <Link href="/account" className="ml-auto hidden text-sm font-medium md:ml-4 md:block">
          অ্যাকাউন্ট
        </Link>
        <WishlistLink />
        <NotificationBell />
        <Suspense fallback={<CartLinkShell count={0} />}>
          <CartLink />
        </Suspense>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchBox lens={lens} />
      </div>
      <nav aria-label="ক্যাটাগরি" className="hidden border-t md:block">
        <ul className="mx-auto flex max-w-6xl gap-1 px-2">
          <li>
            <Link
              href="/products"
              className="hover:text-brand block px-3 py-2.5 text-sm font-medium"
            >
              সব পণ্য
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Link
                href={`/category/${c.slug}`}
                className="hover:text-brand block px-3 py-2.5 text-sm"
              >
                {c.nameBn || c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

// কার্ট কুকি-নির্ভর — আলাদা Suspense, যাতে হেডারের বাকিটা আগে আসে
async function CartLink() {
  const count = await getCartCount();
  return <CartLinkShell count={count} />;
}

function CartLinkShell({ count }: { count: number }) {
  return (
    <Link
      href="/cart"
      aria-label={count ? `কার্ট, ${count}টি পণ্য` : "কার্ট"}
      className="relative ml-auto hidden size-10 place-items-center rounded-full md:ml-2 md:grid"
    >
      <ShoppingBag className="size-5" />
      {count ? (
        <span className="bg-brand text-brand-ink absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[11px] leading-none font-semibold">
          {toBnDigits(count)}
        </span>
      ) : null}
    </Link>
  );
}

/** মোবাইলের নিচের নেভ — কার্টের সংখ্যা সার্ভার থেকে */
export async function BottomNavWithCart() {
  const count = await getCartCount();
  return <BottomNav cartCount={count} />;
}

export function HeaderSkeleton() {
  return <div className="h-[7.5rem] border-b md:h-[6.6rem]" aria-hidden />;
}

export async function SiteFooter() {
  await connection();
  const [site, categories, mk] = await Promise.all([
    getSite(),
    getCategoryTree(),
    getMarketingPublic(),
  ]);
  const socials = (
    [
      ["facebook", "ফেসবুক পেজ", FacebookIcon],
      ["instagram", "ইনস্টাগ্রাম", InstagramIcon],
      ["tiktok", "টিকটক", TiktokIcon],
      ["youtube", "ইউটিউব", YoutubeIcon],
    ] as const
  ).filter(([k]) => mk.social[k]);
  return (
    <footer className="bg-shelf mt-12 border-t pb-20 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-brand text-xl font-bold">{site.name}</p>
          {site.address ? (
            <p className="text-muted-foreground mt-2 text-sm">{site.address}</p>
          ) : null}
          {site.phone ? (
            <p className="mt-2 text-sm">
              ফোন:{" "}
              <a href={`tel:${site.phone}`} className="font-medium">
                {site.phone}
              </a>
            </p>
          ) : null}
          {socials.length ? (
            <ul className="mt-3 flex gap-2" aria-label="সোশ্যাল মিডিয়া">
              {socials.map(([k, label, Icon]) => (
                <li key={k}>
                  <a
                    href={mk.social[k]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    title={label}
                    className="bg-background hover:text-brand grid size-9 place-items-center rounded-full border"
                  >
                    <Icon className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-3 text-sm">
            <Link
              href="/track-order"
              className="text-brand font-medium underline-offset-4 hover:underline"
            >
              অর্ডার ট্র্যাক করুন
            </Link>
          </p>
        </div>
        <div>
          <p className="font-medium">ক্যাটাগরি</p>
          <ul className="text-muted-foreground mt-2 grid gap-1.5 text-sm">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/category/${c.slug}`} className="hover:text-foreground">
                  {c.nameBn || c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-medium">ডেলিভারি</p>
          <ul className="text-muted-foreground mt-2 grid gap-1.5 text-sm">
            <li>ঢাকার ভেতরে {formatBDT(site.deliveryInsideDhaka)}</li>
            <li>ঢাকার আশেপাশে {formatBDT(site.deliverySubDhaka)}</li>
            <li>ঢাকার বাইরে {formatBDT(site.deliveryOutsideDhaka)}</li>
            <li>সারা দেশে ক্যাশ অন ডেলিভারি</li>
          </ul>
        </div>
      </div>
      <nav aria-label="নীতিমালা" className="mx-auto max-w-6xl px-4 pb-6">
        <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {[
            ["delivery", "ডেলিভারি নীতি"],
            ["return", "রিটার্ন ও রিফান্ড"],
            ["privacy", "গোপনীয়তা নীতি"],
            ["terms", "শর্তাবলি"],
            ["about", "আমাদের সম্পর্কে"],
          ].map(([slug, label]) => (
            <li key={slug}>
              <Link href={`/page/${slug}`} className="hover:text-foreground">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="text-muted-foreground border-t py-4 text-center text-xs">© {site.name}</p>
    </footer>
  );
}

// ভাসমান চ্যাট বাটন (WhatsApp / Messenger) — সেটিংসে থাকলে দেখায়
export async function ChatButton() {
  await connection();
  const site = await getSite();
  const href = site.whatsapp
    ? `https://wa.me/${site.whatsapp}`
    : site.messenger
      ? // সেটিংসে শুধু পেজের ইউজারনেম থাকে; পুরনো ডাটায় "m.me/..." থাকতে পারে
        `https://${site.messenger.includes("/") ? site.messenger.replace(/^https?:\/\//, "") : `m.me/${site.messenger}`}`
      : null;
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={site.whatsapp ? "WhatsApp-এ মেসেজ দিন" : "Messenger-এ মেসেজ দিন"}
      className="fixed right-4 bottom-20 z-40 grid size-13 place-items-center rounded-full bg-[#25D366] text-white shadow-lg md:bottom-6"
    >
      <MessageCircle className="size-6" />
    </a>
  );
}
