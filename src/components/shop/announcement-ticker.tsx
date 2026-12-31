"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { toast } from "sonner";

type Item = { id: string; text: string; href: string | null; code: string | null };

const KEY = "ann-closed";
const sig = (items: Item[]) =>
  items
    .map((i) => i.id + i.text)
    .join("|")
    .slice(0, 500);

/**
 * চলমান লেখা — মাউস রাখলে/ফোকাসে থামে; "চলমান লেখা কম" সেটিংসে না চলে একটার পর একটা দেখায়।
 * ✕ দিলে এই সেশনে আর দেখায় না (মেসেজ বদলালে আবার দেখায়)।
 */
export function AnnouncementTicker({
  items,
  speed,
  bg,
  fg,
}: {
  items: Item[];
  speed: number;
  bg: string;
  fg: string;
}) {
  const [closed, setClosed] = useState(false);
  const [still, setStill] = useState(false);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    let off = false;
    try {
      off = sessionStorage.getItem(KEY) === sig(items);
    } catch {}
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    // দুটোই ব্রাউজারের জিনিস — মাউন্টের পরে একবার
    queueMicrotask(() => {
      setClosed(off);
      setStill(mq.matches);
    });
  }, [items]);

  useEffect(() => {
    if (!still || items.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % items.length), 4000);
    return () => clearInterval(t);
  }, [still, items.length]);

  if (closed) return null;

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`কোড ${code} কপি হয়েছে — চেকআউটে দিন`);
    } catch {
      toast(`কোড: ${code}`);
    }
  };

  const one = (i: Item, key: string, hidden = false) => (
    <span
      key={key}
      className="inline-flex items-center gap-2 px-6"
      aria-hidden={hidden || undefined}
    >
      {i.href ? (
        <Link
          href={i.href}
          tabIndex={hidden ? -1 : undefined}
          className="underline-offset-2 hover:underline"
        >
          {i.text}
        </Link>
      ) : (
        <span>{i.text}</span>
      )}
      {i.code ? (
        <button
          type="button"
          tabIndex={hidden ? -1 : undefined}
          onClick={() => copy(i.code!)}
          aria-label={`কোড ${i.code} কপি করুন`}
          className="rounded border border-current/40 px-1.5 py-0.5 font-mono text-xs font-semibold"
        >
          {i.code}
        </button>
      ) : null}
      <span aria-hidden className="opacity-50">
        •
      </span>
    </span>
  );

  return (
    <div
      role="region"
      aria-label="অফার"
      className="relative flex h-9 items-center overflow-hidden text-sm"
      style={{ backgroundColor: bg, color: fg }}
    >
      {still ? (
        <div className="flex flex-1 justify-center truncate px-10" aria-live="polite">
          {one(items[idx % items.length], "s")}
        </div>
      ) : (
        <div className="ann-track flex-1 overflow-hidden">
          <div
            className="ann-move flex w-max whitespace-nowrap"
            style={{ animationDuration: `${Math.max(8, speed) * Math.max(1, items.length / 2)}s` }}
          >
            {/* দুবার — একটার শেষে অন্যটা শুরু, ফাঁক ছাড়া ঘোরে */}
            <div className="flex">{items.map((i) => one(i, `a${i.id}`))}</div>
            <div className="flex">{items.map((i) => one(i, `b${i.id}`, true))}</div>
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label="অফার বন্ধ করুন"
        onClick={() => {
          setClosed(true);
          try {
            sessionStorage.setItem(KEY, sig(items));
          } catch {}
        }}
        className="absolute right-0 z-10 grid size-9 place-items-center"
        style={{ backgroundColor: bg }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
