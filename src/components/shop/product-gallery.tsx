"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Expand } from "lucide-react";
import { cn } from "@/lib/utils";
import { ImageLightbox } from "@/components/shop/image-lightbox";
import { imgAt, responsive } from "@/lib/image-src";

export type ZoomMode = "side" | "inner" | "off";

// আসল ছবি দেখানো মাপের এর চেয়ে কম বড় হলে জুম করে লাভ নেই — ঝাপসা দেখাত
const MIN_ZOOM = 1.3;
const MAX_ZOOM = 3;

type Geo = {
  url: string; // কোন ছবির মাপ — ছবি বদলালে পুরনো হিসাব খাটে না
  w: number; // দেখানো বাক্স
  h: number;
  rw: number; // object-cover-এ ছবির আসল আঁকা মাপ (বাক্সের চেয়ে বড় হতে পারে)
  rh: number;
  ox: number; // কাটা অংশ — বাক্সের বাইরে চলে যাওয়া ছবির শুরু (০ বা ঋণাত্মক)
  oy: number;
  z: number; // কত গুণ
  pw: number; // পাশের প্যানেলের চওড়া — ডান পাশের পুরো কলাম (কেনার অংশ পুরো ঢাকে)
};

/** আসল (বড়) ছবির মাপ — দেখানো ছবিটা srcset-এর ছোট মাপের হতে পারে, জুম চলে আসলটা দিয়ে */
type Full = { url: string; nw: number; nh: number };

/** object-cover-এ ছবি কোথায় কত বড় আঁকা — জুমের সব হিসাব এখান থেকে */
function geometry(box: HTMLElement, full: Full, column: number): Geo | null {
  const w = box.clientWidth;
  const h = box.clientHeight;
  const { nw, nh } = full;
  if (!w || !h || !nw || !nh) return null;
  const s = Math.max(w / nw, h / nh);
  const z = Math.min(MAX_ZOOM, 1 / s);
  if (z < MIN_ZOOM) return null;
  const rw = nw * s;
  const rh = nh * s;
  return {
    url: full.url,
    w,
    h,
    rw,
    rh,
    ox: (w - rw) / 2,
    oy: (h - rh) / 2,
    z,
    pw: Math.max(w, column),
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** মাউস কোথায় — বাক্সের ভেতরে px */
type Point = { x: number; y: number };

export function ProductGallery({
  images,
  title,
  zoom = "side",
}: {
  images: { url: string; alt: string | null }[];
  title: string;
  zoom?: ZoomMode;
}) {
  const [index, setIndex] = useState(0);
  const [point, setPoint] = useState<Point | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [full, setFull] = useState<Full | null>(null);
  // কম্পিউটারে চওড়া স্ক্রিনে পাশে, মাঝারি স্ক্রিনে ভেতরে, টাচে কিছু না
  const [mode, setMode] = useState<"side" | "inner" | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const box = useRef<HTMLButtonElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const root = useRef<HTMLDivElement>(null);

  // ভ্যারিয়েন্ট বাছাই করলে তার ছবিতে যাওয়া (product-purchase থেকে)
  useEffect(() => {
    const onImage = (e: Event) => {
      const i = images.findIndex((im) => im.url === (e as CustomEvent<string>).detail);
      if (i >= 0) setIndex(i);
    };
    window.addEventListener("product:image", onImage);
    return () => window.removeEventListener("product:image", onImage);
  }, [images]);

  useEffect(() => {
    if (zoom === "off") return;
    const hover = window.matchMedia("(hover: hover) and (pointer: fine)");
    const wide = window.matchMedia("(min-width: 1024px)");
    const pick = () =>
      setMode(!hover.matches ? null : zoom === "side" && wide.matches ? "side" : "inner");
    pick();
    hover.addEventListener("change", pick);
    wide.addEventListener("change", pick);
    return () => {
      hover.removeEventListener("change", pick);
      wide.removeEventListener("change", pick);
    };
  }, [zoom]);

  const i = Math.min(index, Math.max(0, images.length - 1));
  const current = images[i] as (typeof images)[number] | undefined;
  const currentUrl = current?.url;

  const measure = useCallback(() => {
    if (box.current && full && full.url === currentUrl)
      setGeo(geometry(box.current, full, root.current?.clientWidth ?? 0));
  }, [full, currentUrl]);

  // আসল ছবির মাপ জানা হলে হিসাব
  useEffect(() => {
    measure();
  }, [measure]);

  /** প্রথম হোভারে আসল বড় ছবি আনা — মোবাইলে কখনো নয় */
  const loadFull = () => {
    if (!mode || !currentUrl || full?.url === currentUrl) return;
    const im = new Image();
    im.onload = () => setFull({ url: currentUrl, nw: im.naturalWidth, nh: im.naturalHeight });
    im.src = currentUrl;
  };

  if (!current) return <div className="bg-shelf aspect-[4/5] rounded-2xl" />;

  const fresh = geo && geo.url === current.url ? geo : null;
  const active = mode && fresh && point ? { geo: fresh, point } : null;
  // লেন্স: পাশের প্যানেলে যতটুকু দেখায়, ছবির উপর ঠিক ততটুকু চৌকো
  let lens: { left: number; top: number; w: number; h: number } | null = null;
  let panelBg: { size: string; pos: string } | null = null;
  if (active && mode === "side") {
    const { geo: g, point: p } = active;
    // লেন্স প্যানেলের আকারের — প্যানেলে ঠিক লেন্সের ভেতরটাই দেখায়
    const lw = Math.min(g.w, g.pw / g.z);
    const lh = g.h / g.z;
    const left = clamp(p.x - lw / 2, 0, g.w - lw);
    const top = clamp(p.y - lh / 2, 0, g.h - lh);
    lens = { left, top, w: lw, h: lh };
    panelBg = {
      size: `${g.rw * g.z}px ${g.rh * g.z}px`,
      pos: `${-(left - g.ox) * g.z}px ${-(top - g.oy) * g.z}px`,
    };
  }
  // ভেতরে জুম: মাউসের নিচের বিন্দু যেখানে ছিল সেখানেই থাকে, ছবি বাক্সের বাইরে ফাঁকা দেখায় না
  let innerBg: { size: string; pos: string } | null = null;
  if (active && mode === "inner") {
    const { geo: g, point: p } = active;
    const zw = g.rw * g.z;
    const zh = g.rh * g.z;
    const x = clamp(p.x - (p.x - g.ox) * g.z, g.w - zw, 0);
    const y = clamp(p.y - (p.y - g.oy) * g.z, g.h - zh, 0);
    innerBg = { size: `${zw}px ${zh}px`, pos: `${x}px ${y}px` };
  }

  return (
    <div ref={root} className="grid gap-3 md:grid-cols-[72px_1fr]">
      <div className="order-2 flex gap-2 overflow-x-auto md:order-1 md:flex-col">
        {images.map((im, n) => (
          <button
            key={im.url}
            type="button"
            onClick={() => setIndex(n)}
            onMouseEnter={() => mode && setIndex(n)}
            aria-label={`ছবি ${n + 1}`}
            aria-current={n === i}
            className={cn(
              "focus-visible:ring-brand/30 size-16 shrink-0 overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-3 md:size-[72px]",
              n === i ? "border-brand" : "border-transparent opacity-70 hover:opacity-100",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imgAt(im.url, 240)} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>

      <div className="relative order-1 md:order-2">
        <button
          ref={box}
          type="button"
          aria-label={`${current.alt || title} — বড় করে দেখুন`}
          data-zoom={mode ?? "none"}
          onClick={() => setLightbox(i)}
          onMouseMove={(e) => {
            if (!mode) return;
            const r = e.currentTarget.getBoundingClientRect();
            setPoint({ x: e.clientX - r.left, y: e.clientY - r.top });
            if (!fresh) measure();
          }}
          onMouseEnter={() => {
            loadFull();
            measure();
          }}
          onMouseLeave={() => setPoint(null)}
          className={cn(
            "group bg-shelf focus-visible:ring-brand/40 relative block aspect-[4/5] w-full overflow-hidden rounded-2xl outline-none focus-visible:ring-3",
            active ? (mode === "side" ? "cursor-crosshair" : "cursor-zoom-in") : "cursor-zoom-in",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={img}
            key={current.url}
            {...responsive(current.url, "(min-width: 768px) 560px, 100vw")}
            alt={current.alt || title}
            fetchPriority={i === 0 ? "high" : "auto"}
            onLoad={measure}
            className="size-full object-cover"
          />
          {lens ? (
            <span
              aria-hidden
              data-testid="zoom-lens"
              className="border-foreground/20 pointer-events-none absolute border bg-white/35"
              style={{ left: lens.left, top: lens.top, width: lens.w, height: lens.h }}
            />
          ) : null}
          {innerBg ? (
            <span
              aria-hidden
              data-testid="zoom-inner"
              className="pointer-events-none absolute inset-0 bg-no-repeat"
              style={{
                backgroundImage: `url("${current.url}")`,
                backgroundSize: innerBg.size,
                backgroundPosition: innerBg.pos,
              }}
            />
          ) : null}
          <span
            aria-hidden
            className="bg-background/85 text-foreground pointer-events-none absolute right-3 bottom-3 grid size-9 place-items-center rounded-full opacity-80 shadow-sm transition-opacity group-hover:opacity-100 motion-reduce:transition-none"
          >
            <Expand className="size-4" />
          </span>
        </button>

        {/* পাশের বড় ছবি — কেনার অংশের উপর ভাসে, মূল ছবির সমান মাপ */}
        {panelBg && fresh ? (
          <div
            aria-hidden
            data-testid="zoom-panel"
            className="bg-background pointer-events-none absolute top-0 left-[calc(100%+3rem)] z-30 overflow-hidden rounded-2xl border bg-no-repeat shadow-xl"
            style={{
              width: fresh.pw,
              height: fresh.h,
              backgroundImage: `url("${current.url}")`,
              backgroundSize: panelBg.size,
              backgroundPosition: panelBg.pos,
            }}
          />
        ) : null}
      </div>

      {lightbox !== null ? (
        <ImageLightbox
          images={images}
          start={lightbox}
          title={title}
          onClose={(last) => {
            setLightbox(null);
            setIndex(last);
            // কিবোর্ডে যে ছিলেন সেখানেই ফেরা
            requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
          }}
        />
      ) : null}
    </div>
  );
}
