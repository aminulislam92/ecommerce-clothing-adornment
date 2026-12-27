"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { track } from "@/lib/track-client";

// দোকানের প্রতিটি পেজে: বিজ্ঞাপনের লিংক থেকে এলে উৎস মনে রাখা (mk_src কুকি),
// চালু থাকলে Meta/GA4/TikTok-এর ট্যাগ লোড, পেজ বদলালে PageView, ফোন/WhatsApp/Messenger চাপলে Contact।

const SRC_COOKIE = "mk_src";
const DAY = 86400;

function getCookie(name: string) {
  return document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
function setCookie(name: string, value: string, days: number) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${value}; Max-Age=${days * DAY}; Path=/; SameSite=Lax${secure}`;
}

function captureSource() {
  const p = new URLSearchParams(location.search);
  const fbclid = p.get("fbclid");
  const ttclid = p.get("ttclid");
  const gclid = p.get("gclid");
  const utm = p.get("utm_source");
  const now = Date.now();
  if (utm || fbclid || ttclid || gclid) {
    // বিজ্ঞাপনের ক্লিক — শেষ ক্লিকটাই গোনা হয়
    const src = {
      s: utm ?? (fbclid ? "facebook" : ttclid ? "tiktok" : "google"),
      m: p.get("utm_medium") ?? (fbclid || ttclid || gclid ? "paid" : null),
      c: p.get("utm_campaign"),
      ct: p.get("utm_content"),
      t: p.get("utm_term"),
      fbclid,
      ttclid,
      gclid,
      l: location.pathname,
      ts: now,
    };
    setCookie(SRC_COOKIE, encodeURIComponent(JSON.stringify(src)), 30);
    if (fbclid && !getCookie("_fbc")) setCookie("_fbc", `fb.1.${now}.${fbclid}`, 90);
    return;
  }
  if (getCookie(SRC_COOKIE)) return;
  // বিজ্ঞাপন ছাড়া প্রথমবার — কোন সাইট থেকে এসেছেন (ফেসবুক পোস্ট, গুগল...)
  let ref = "";
  try {
    ref = document.referrer
      ? new URL(document.referrer).hostname.replace(/^www\.|^m\.|^l\./, "")
      : "";
  } catch {}
  if (!ref || ref === location.hostname) return;
  const name = /facebook|fb\.com/.test(ref)
    ? "facebook"
    : /instagram/.test(ref)
      ? "instagram"
      : /tiktok/.test(ref)
        ? "tiktok"
        : /google\./.test(ref)
          ? "google"
          : /youtube/.test(ref)
            ? "youtube"
            : ref;
  setCookie(
    SRC_COOKIE,
    encodeURIComponent(JSON.stringify({ s: name, m: "referral", l: location.pathname, ts: now })),
    30,
  );
}

const META_BASE = (id: string) =>
  `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(id)});`;

const GA4_BASE = (id: string) =>
  `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(id)},{send_page_view:false});`;

const TIKTOK_BASE = (id: string) =>
  `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load(${JSON.stringify(id)});}(window,document,'ttq');`;

type W = Window & {
  fbq?: (...a: unknown[]) => void;
  gtag?: (...a: unknown[]) => void;
  ttq?: { page: () => void };
};

export function Tracking({
  metaPixelId,
  ga4Id,
  tiktokPixelId,
}: {
  metaPixelId: string | null;
  ga4Id: string | null;
  tiktokPixelId: string | null;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const last = useRef("");

  useEffect(() => {
    captureSource();
  }, [pathname, search]);

  // পেজ বদলালে PageView — একই URL দুবার নয়
  useEffect(() => {
    const url = `${pathname}?${search.toString()}`;
    if (url === last.current) return;
    last.current = url;
    const w = window as W;
    // ট্যাগ লোড হতে একটু সময় লাগে — প্রতিটির জন্য আলাদা করে অপেক্ষা (সর্বোচ্চ ৫ সেকেন্ড)
    const pending = {
      meta: !!metaPixelId,
      ga4: !!ga4Id,
      tiktok: !!tiktokPixelId,
    };
    let tries = 0;
    const timer = window.setInterval(() => {
      try {
        if (pending.meta && w.fbq) {
          w.fbq("track", "PageView");
          pending.meta = false;
        }
        if (pending.ga4 && w.gtag) {
          w.gtag("event", "page_view", {
            page_location: location.href,
            page_title: document.title,
          });
          pending.ga4 = false;
        }
        if (pending.tiktok && w.ttq) {
          w.ttq.page();
          pending.tiktok = false;
        }
      } catch {}
      if ((!pending.meta && !pending.ga4 && !pending.tiktok) || ++tries > 50)
        window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [pathname, search, metaPixelId, ga4Id, tiktokPixelId]);

  // ফোন, WhatsApp, Messenger বোতাম — Contact
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      const href = a?.getAttribute("href") ?? "";
      if (/^tel:|wa\.me\/|m\.me\/|api\.whatsapp\.com/.test(href)) track("Contact");
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return (
    <>
      {metaPixelId ? (
        <Script id="meta-pixel" strategy="afterInteractive">
          {META_BASE(metaPixelId)}
        </Script>
      ) : null}
      {ga4Id ? (
        <>
          <Script id="ga4-base" strategy="afterInteractive">
            {GA4_BASE(ga4Id)}
          </Script>
          <Script
            id="ga4-lib"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
          />
        </>
      ) : null}
      {tiktokPixelId ? (
        <Script id="tiktok-pixel" strategy="afterInteractive">
          {TIKTOK_BASE(tiktokPixelId)}
        </Script>
      ) : null}
    </>
  );
}
