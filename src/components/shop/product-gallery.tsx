"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export function ProductGallery({
  images,
  title,
}: {
  images: { url: string; alt: string | null }[];
  title: string;
}) {
  const [index, setIndex] = useState(0);
  if (images.length === 0) return <div className="bg-shelf aspect-[4/5] rounded-2xl" />;
  const current = images[Math.min(index, images.length - 1)];
  return (
    <div className="grid gap-3 md:grid-cols-[72px_1fr]">
      <div className="order-2 flex gap-2 overflow-x-auto md:order-1 md:flex-col">
        {images.map((img, i) => (
          <button
            key={img.url}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`ছবি ${i + 1}`}
            aria-current={i === index}
            className={cn(
              "focus-visible:ring-brand/30 size-16 shrink-0 overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-3 md:size-[72px]",
              i === index ? "border-brand" : "border-transparent opacity-70 hover:opacity-100",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>
      <div className="bg-shelf order-1 aspect-[4/5] overflow-hidden rounded-2xl md:order-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.url} alt={current.alt || title} className="size-full object-cover" />
      </div>
    </div>
  );
}
