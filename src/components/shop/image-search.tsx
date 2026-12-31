"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImageOff, Loader2 } from "lucide-react";
import type { ProductCard as Card } from "@/lib/catalog";
import { embedInBrowser, shrinkPhoto } from "@/lib/image-embed-browser";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type State =
  | { step: "idle" }
  | { step: "working"; note: string }
  | { step: "ask-download" } // সার্ভারে চলছে না — ফোনে মডেল নামানোর অনুমতি
  | { step: "done"; products: Card[] }
  | { step: "error"; message: string };

const bn = (n: number) => n.toLocaleString("bn-BD");

async function post(body: FormData | { vecs: number[][] }) {
  const res = await fetch("/api/image-search", {
    method: "POST",
    ...(body instanceof FormData
      ? { body }
      : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    products?: Card[];
    fallback?: boolean;
    notReady?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? "খোঁজা গেল না — আবার চেষ্টা করুন");
  return data;
}

/** সার্চ বক্সের ক্যামেরা বোতাম — ছবি তুলে বা গ্যালারি থেকে দেখতে-কাছাকাছি পণ্য */
export function ImageSearchButton({ className }: { className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ step: "idle" });
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);

  const finish = (d: { products?: Card[]; notReady?: boolean }) =>
    setState(
      d.notReady
        ? { step: "error", message: "ছবি দিয়ে খোঁজা এখনো তৈরি হচ্ছে — একটু পরে চেষ্টা করুন" }
        : { step: "done", products: d.products ?? [] },
    );

  async function runInBrowser(blob: Blob) {
    setState({ step: "working", note: "প্রস্তুত হচ্ছে…" });
    try {
      const vecs = await embedInBrowser(blob, {
        withCenter: true,
        onProgress: (p) =>
          setState({ step: "working", note: `প্রথমবারের প্রস্তুতি… ${bn(Math.round(p * 100))}%` }),
      });
      setState({ step: "working", note: "মিলিয়ে দেখছি…" });
      finish(await post({ vecs }));
    } catch (e) {
      setState({ step: "error", message: e instanceof Error ? e.message : "খোঁজা গেল না" });
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setOpen(true);
      setState({ step: "error", message: "একটা ছবি বাছাই করুন" });
      return;
    }
    setOpen(true);
    setState({ step: "working", note: "ছবি দেখছি…" });
    try {
      const small = await shrinkPhoto(file);
      setPhoto({ blob: small, url: URL.createObjectURL(small) });
      const fd = new FormData();
      fd.append("image", small, "photo.jpg");
      const d = await post(fd);
      if (d.fallback) {
        // আগে নামানো থাকলে (ব্রাউজারে জমা) আর জিজ্ঞেস নয়
        let cached = false;
        try {
          cached = localStorage.getItem("img-search-model") === "1";
        } catch {}
        if (cached) return runInBrowser(small);
        return setState({ step: "ask-download" });
      }
      finish(d);
    } catch (e) {
      setState({ step: "error", message: e instanceof Error ? e.message : "খোঁজা গেল না" });
    }
  }

  const pickAgain = () => input.current?.click();

  return (
    <>
      <button
        type="button"
        onClick={pickAgain}
        aria-label="ছবি দিয়ে খুঁজুন"
        title="ছবি দিয়ে খুঁজুন"
        className={className}
      >
        <Camera className="size-[18px]" aria-hidden />
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="image-search-input"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>ছবির সাথে মিলে যাওয়া পণ্য</DialogTitle>
            <DialogDescription>দেখতে কাছাকাছি পণ্যগুলো — রং, নকশা আর ধরন মিলিয়ে।</DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-3">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo.url}
                alt="আপনার ছবি"
                className="size-16 shrink-0 rounded-lg border object-cover"
              />
            ) : null}
            <div className="min-w-0 flex-1 text-sm" aria-live="polite">
              {state.step === "working" ? (
                <span className="text-muted-foreground flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> {state.note}
                </span>
              ) : state.step === "done" ? (
                <span>
                  {state.products.length
                    ? `${bn(state.products.length)}টি পণ্য পাওয়া গেছে`
                    : "কাছাকাছি কিছু পাওয়া যায়নি"}
                </span>
              ) : null}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={pickAgain}>
              <Camera aria-hidden /> আরেকটা ছবি
            </Button>
          </div>

          {state.step === "ask-download" ? (
            <div className="grid gap-3 rounded-xl border bg-amber-50 p-4 text-sm text-amber-950">
              <p>
                এই প্রথমবার ছবি দিয়ে খোঁজার জন্য আপনার ফোনে প্রায় ৪০ MB নামবে (পরের বার আর নামবে না)।
                Wi-Fi-তে থাকলে ভালো।
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem("img-search-model", "1");
                    } catch {}
                    if (photo) void runInBrowser(photo.blob);
                  }}
                >
                  নামিয়ে খুঁজুন
                </Button>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  এখন না
                </Button>
              </div>
            </div>
          ) : null}

          {state.step === "error" ? (
            <p role="alert" className="text-destructive text-sm">
              {state.message}
            </p>
          ) : null}

          {state.step === "done" && !state.products.length ? (
            <div className="text-muted-foreground grid justify-items-center gap-2 py-8 text-center text-sm">
              <ImageOff className="size-8" aria-hidden />
              <p>
                এই ছবির মতো পণ্য পাওয়া যায়নি। পণ্যটা কাছ থেকে, ভালো আলোতে, পুরোটা দেখা যায় এমনভাবে তুলে
                আবার চেষ্টা করুন — অথবা নাম লিখে খুঁজুন।
              </p>
            </div>
          ) : null}

          {state.step === "done" && state.products.length ? (
            <ul
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
              aria-label="মিলে যাওয়া পণ্য"
              data-testid="image-results"
            >
              {state.products.map((p) => (
                <li key={p.id} onClick={() => setOpen(false)}>
                  <ProductCard product={p} heart={false} cart={false} />
                </li>
              ))}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
