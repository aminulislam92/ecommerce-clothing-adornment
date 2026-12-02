import type { Metadata } from "next";
import { Baloo_Da_2, Geist, Geist_Mono, Hind_Siliguri } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// বাংলা লেখার জন্য
const hindSiliguri = Hind_Siliguri({
  variable: "--font-bangla",
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
});

// স্টোরফ্রন্টের শিরোনাম (বাংলা ও ইংরেজি দুটোই আছে)
const baloo = Baloo_Da_2({ variable: "--font-baloo", subsets: ["bengali", "latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "Demo Shop", template: "%s | Demo Shop" },
  description: "বাংলাদেশের জন্য অনলাইন শপ",
};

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
