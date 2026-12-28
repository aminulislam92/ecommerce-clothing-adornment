"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

// পুরো স্ক্রিনে ছবি — সোয়াইপে পরের ছবি, পিঞ্চ/ডাবল-ট্যাপে জুম, জুম থাকলে টেনে সরানো।
// ফোনের ব্যাক বোতামে বন্ধ হয় (পেজ থেকে চলে যায় না)।

const MAX_SCALE = 4;
const TAP_SCALE = 2.5;
const SWIPE_PX = 60;
const bn = (n: number) => n.toLocaleString("bn-BD");

type View = { s: number; x: number; y: number };
const NONE: View = { s: 1, x: 0, y: 0 };

export function ImageLightbox({
  images,
  start,
  title,
  onClose,
}: {
  images: { url: string; alt: string | null }[];
  start: number;
  title: string;
  onClose: (lastIndex: number) => void;
}) {
  const [index, setIndex] = useState(start);
  const [view, setView] = useState<View>(NONE);
  const [dragX, setDragX] = useState(0); // সোয়াইপের সময় আঙুলের সাথে সরা
  const [moving, setMoving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    view: View;
    pinchDist?: number;
    moved: boolean;
  } | null>(null);
  const lastTap = useRef(0);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  const closed = useRef(false);

  const finish = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    onClose(indexRef.current);
  }, [onClose]);

  // খোলার সময় ইতিহাসে একটা ধাপ — ফোনের ব্যাক চাপলে শুধু এটা বন্ধ হবে
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    window.history.pushState({ lightbox: true }, "");
    const onPop = () => finish();
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      html.style.overflow = prevOverflow;
      d?.close();
    };
  }, [finish]);

  // বন্ধ বোতাম/Esc — ইতিহাসের ধাপটা ফেরত, তারপর popstate-এ বন্ধ
  const requestClose = useCallback(() => {
    if (window.history.state?.lightbox) window.history.back();
    else finish();
  }, [finish]);

  const go = useCallback(
    (to: number) => {
      const n = (to + images.length) % images.length;
      setIndex(n);
      setView(NONE);
      setDragX(0);
    },
    [images.length],
  );

  const bounds = useCallback((v: View): View => {
    const el = stage.current;
    if (!el || v.s <= 1) return NONE;
    const mx = ((v.s - 1) * el.clientWidth) / 2;
    const my = ((v.s - 1) * el.clientHeight) / 2;
    return {
      s: Math.min(MAX_SCALE, v.s),
      x: Math.max(-mx, Math.min(mx, v.x)),
      y: Math.max(-my, Math.min(my, v.y)),
    };
  }, []);

  /** কোনো বিন্দুতে জুম — সেই বিন্দু যেখানে ছিল সেখানেই থাকে */
  const zoomAt = useCallback(
    (s: number, clientX?: number, clientY?: number) => {
      const el = stage.current;
      if (!el) return;
      if (s <= 1) return setView(NONE);
      const r = el.getBoundingClientRect();
      const dx = (clientX ?? r.left + r.width / 2) - (r.left + r.width / 2);
      const dy = (clientY ?? r.top + r.height / 2) - (r.top + r.height / 2);
      setView(bounds({ s, x: dx * (1 - s), y: dy * (1 - s) }));
    },
    [bounds],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") go(index + 1);
    else if (e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "+" || e.key === "=") zoomAt(view.s > 1 ? view.s : TAP_SCALE);
    else if (e.key === "-") setView(NONE);
  };

  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const current = images[index];
  const many = images.length > 1;

  return (
    <dialog
      ref={dialog}
      aria-label={`${title} — ছবি`}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onKeyDown={onKey}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black"
    >
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/70 to-transparent p-3">
        <p className="text-sm tabular-nums" aria-live="polite">
          {bn(index + 1)} / {bn(images.length)}
        </p>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="ছোট করুন"
            disabled={view.s <= 1}
            onClick={() => setView(NONE)}
            className="grid size-11 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40"
          >
            <Minus className="size-5" />
          </button>
          <button
            type="button"
            aria-label="বড় করুন"
            disabled={view.s >= MAX_SCALE}
            onClick={() => zoomAt(view.s > 1 ? Math.min(MAX_SCALE, view.s + 1) : TAP_SCALE)}
            className="grid size-11 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            autoFocus
            onClick={requestClose}
            className="grid size-11 place-items-center rounded-full hover:bg-white/10"
          >
            <X className="size-6" />
          </button>
        </div>
      </div>

      <div
        ref={stage}
        data-testid="lightbox-stage"
        className="absolute inset-0 touch-none overflow-hidden select-none"
        onDoubleClick={(e) =>
          view.s > 1 ? setView(NONE) : zoomAt(TAP_SCALE, e.clientX, e.clientY)
        }
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          setMoving(true);
          gesture.current = {
            startX: e.clientX,
            startY: e.clientY,
            view,
            pinchDist: pointers.current.size === 2 ? dist() : undefined,
            moved: pointers.current.size > 1,
          };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || !pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const dx = e.clientX - g.startX;
          const dy = e.clientY - g.startY;
          if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
          if (pointers.current.size === 2 && g.pinchDist) {
            setView(bounds({ ...g.view, s: Math.max(1, (g.view.s * dist()) / g.pinchDist) }));
          } else if (pointers.current.size === 1) {
            if (g.view.s > 1) setView(bounds({ ...g.view, x: g.view.x + dx, y: g.view.y + dy }));
            else if (many) setDragX(dx);
          }
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          const g = gesture.current;
          if (pointers.current.size > 0) {
            // পিঞ্চের একটা আঙুল উঠল — বাকিটা দিয়ে টানা চলবে
            const [p] = [...pointers.current.values()];
            gesture.current = { startX: p.x, startY: p.y, view, moved: true };
            return;
          }
          setMoving(false);
          gesture.current = null;
          if (!g) return;
          if (g.view.s <= 1 && Math.abs(dragX) > SWIPE_PX) {
            go(index + (dragX < 0 ? 1 : -1));
            return;
          }
          setDragX(0);
          // টাচে ডাবল-ট্যাপ (মাউসে dblclick আলাদা)
          if (!g.moved && e.pointerType === "touch") {
            const now = Date.now();
            if (now - lastTap.current < 300) {
              lastTap.current = 0;
              if (view.s > 1) setView(NONE);
              else zoomAt(TAP_SCALE, e.clientX, e.clientY);
            } else lastTap.current = now;
          }
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size === 0) {
            gesture.current = null;
            setMoving(false);
            setDragX(0);
          }
        }}
      >
        <div
          className={cn(
            "flex h-full",
            !moving && "transition-transform duration-200 motion-reduce:transition-none",
          )}
          style={{ transform: `translateX(calc(${-index * 100}% + ${dragX}px))` }}
        >
          {images.map((im, n) => (
            <div
              key={im.url}
              className="h-full w-full shrink-0 p-2 pt-16 pb-6"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={im.url}
                alt={im.alt || `${title} — ছবি ${n + 1}`}
                draggable={false}
                loading={Math.abs(n - index) <= 1 ? "eager" : "lazy"}
                data-current={n === index ? "true" : undefined}
                className={cn(
                  "size-full object-contain",
                  !moving && "transition-transform duration-150 motion-reduce:transition-none",
                )}
                style={
                  n === index
                    ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }
                    : undefined
                }
              />
            </div>
          ))}
        </div>
      </div>

      {many ? (
        <>
          <button
            type="button"
            aria-label="আগের ছবি"
            onClick={() => go(index - 1)}
            className="absolute top-1/2 left-2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60 sm:grid"
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            type="button"
            aria-label="পরের ছবি"
            onClick={() => go(index + 1)}
            className="absolute top-1/2 right-2 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60 sm:grid"
          >
            <ChevronRight className="size-6" />
          </button>
        </>
      ) : null}
      <p className="sr-only">{current.alt || title}</p>
    </dialog>
  );
}
