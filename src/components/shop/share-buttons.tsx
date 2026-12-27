"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Link2, Share2 } from "lucide-react";
import { FacebookIcon, WhatsappIcon } from "@/components/shop/social-icons";

const noop = () => () => {};

/** পণ্য শেয়ার — ফেসবুক, WhatsApp, লিংক কপি; মোবাইলে ফোনের নিজস্ব শেয়ার মেনু */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const native = useSyncExternalStore(
    noop,
    () => "share" in navigator,
    () => false,
  );
  const shareUrl = `${url}${url.includes("?") ? "&" : "?"}utm_source=share&utm_medium=social`;
  const btn =
    "bg-background hover:bg-shelf inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-sm">শেয়ার করুন:</span>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={btn}
      >
        <FacebookIcon className="size-4 text-[#1877F2]" /> ফেসবুক
      </a>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${shareUrl}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={btn}
      >
        <WhatsappIcon className="size-4 text-[#128C7E]" /> WhatsApp
      </a>
      <button
        type="button"
        className={btn}
        onClick={() =>
          navigator.clipboard
            .writeText(shareUrl)
            .then(() => toast.success("লিংক কপি হয়েছে"))
            .catch(() => toast.error("কপি করা যায়নি"))
        }
      >
        <Link2 className="size-4" /> লিংক কপি
      </button>
      {native ? (
        <button
          type="button"
          aria-label="অন্য অ্যাপে শেয়ার"
          className={btn}
          onClick={() => navigator.share({ title, url: shareUrl }).catch(() => {})}
        >
          <Share2 className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
