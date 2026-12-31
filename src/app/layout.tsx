import type { Metadata } from "next";
import { Baloo_Da_2, Geist, Geist_Mono, Hind_Siliguri } from "next/font/google";
import { connection } from "next/server";
import { Toaster } from "@/components/ui/sonner";
import { getSite } from "@/lib/catalog";
import { getMarketingPublic } from "@/lib/marketing";
import { isDemo, siteOrigin } from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// preload: false — আগে থেকে সব ওজনের ফাইল না নামিয়ে পাতায় যেটা লাগে শুধু সেটা (মোবাইলে ছবি আগে আসে)
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
// বাংলা লেখার জন্য
const hindSiliguri = Hind_Siliguri({
  variable: "--font-bangla",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

// স্টোরফ্রন্টের শিরোনাম (বাংলা ও ইংরেজি দুটোই আছে)
const baloo = Baloo_Da_2({
  variable: "--font-baloo",
  subsets: ["bengali", "latin"],
  weight: ["500", "600", "700", "800"],
  preload: false,
});

// দোকানের নাম সেটিংস থেকে — প্রতিটি ক্লায়েন্টের ট্যাবে তার নিজের দোকানের নাম।
// connection(): বিল্ডের সময় ডাটাবেস ছোঁয়া হয় না; সব পেজেই রিকোয়েস্ট-নির্ভর অংশ আছে,
// তাই মেটাডেটা বাকি স্ট্রিমের সাথে আসে।
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const [site, mk, origin] = await Promise.all([getSite(), getMarketingPublic(), siteOrigin()]);
  const description = `${site.name} — অনলাইনে অর্ডার করুন, সারা দেশে ক্যাশ অন ডেলিভারি`;
  const shareImage = site.banner ?? site.logo;
  const other: Record<string, string> = {};
  // Meta Business ও Bing-এ ডোমেইন যাচাই
  if (mk.domainVerification) other["facebook-domain-verification"] = mk.domainVerification;
  if (mk.bingVerification) other["msvalidate.01"] = mk.bingVerification;
  return {
    // পেজের canonical, og:image ইত্যাদি "/..." লিখলে এটা ধরে পুরো ঠিকানা হয়
    metadataBase: new URL(origin),
    title: { default: site.name, template: `%s | ${site.name}` },
    description,
    applicationName: site.name,
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: "bn_BD",
      title: site.name,
      description,
      ...(shareImage ? { images: [shareImage] } : {}),
    },
    twitter: { card: shareImage ? "summary_large_image" : "summary" },
    // ডেমো সাইট সার্চে আসবে না
    ...(isDemo() ? { robots: { index: false, follow: false } } : {}),
    ...(mk.googleVerification ? { verification: { google: mk.googleVerification } } : {}),
    ...(Object.keys(other).length ? { other } : {}),
    // সেটিংসের আইকন → লোগো → public/favicon.ico (app/favicon.ico রাখা যাবে না, সেটা এটাকে ঢেকে দেয়)
    icons: {
      icon: site.favicon ?? site.logo ?? "/favicon.ico",
      apple: site.favicon ?? site.logo ?? undefined,
    },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="bn"
      className={`${geistSans.variable} ${geistMono.variable} ${hindSiliguri.variable} ${baloo.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
