"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  embedPendingBatch,
  pendingForBrowser,
  refreshImageSearchPage,
  saveBrowserVectors,
  setImageSearchAction,
} from "@/actions/admin/image-search";
import { embedInBrowser } from "@/lib/image-embed-browser";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

const bn = (n: number) => n.toLocaleString("bn-BD");

export function ImageSearchPanel({
  enabled,
  serverOk,
  serverError,
  total,
  pending,
}: {
  enabled: boolean;
  serverOk: boolean;
  serverError: string | null;
  total: number;
  pending: number;
}) {
  const [on, setOn] = useState(enabled);
  const [left, setLeft] = useState(pending);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [, start] = useTransition();
  const done = total - left;

  const toggle = (v: boolean) =>
    start(async () => {
      const r = await setImageSearchAction(v);
      if (r.ok) {
        setOn(v);
        toast.success(r.message ?? "সেভ হয়েছে");
      } else toast.error(r.error);
    });

  // সার্ভারে না চললে অ্যাডমিনের ব্রাউজারেই — ৫টা করে জমা
  async function inBrowser() {
    const list = await pendingForBrowser();
    let batch: { id: string; url: string; vec: number[] }[] = [];
    let n = 0;
    for (const p of list) {
      try {
        const [vec] = await embedInBrowser(p.url, {
          onProgress: (x) => setStatus(`মডেল নামছে… ${bn(Math.round(x * 100))}%`),
        });
        batch.push({ id: p.id, url: p.url, vec });
      } catch {}
      n++;
      setStatus(`ব্রাউজারে বানানো হচ্ছে… ${bn(n)}/${bn(list.length)}`);
      if (batch.length === 5 || n === list.length) {
        const sent = batch.length;
        await saveBrowserVectors(batch);
        setLeft((l) => Math.max(0, l - sent));
        batch = [];
      }
    }
  }

  async function build() {
    setBusy(true);
    try {
      let serverWorks = serverOk;
      if (serverWorks) {
        for (;;) {
          const r = await embedPendingBatch();
          setLeft(r.remaining);
          setStatus(`সার্ভারে বানানো হচ্ছে… বাকি ${bn(r.remaining)}`);
          if (!r.serverOk) {
            serverWorks = false;
            break;
          }
          if (!r.remaining || !r.done) break;
        }
      }
      if (!serverWorks) await inBrowser();
      toast.success("ছবির ছাপ তৈরি শেষ");
      setStatus("");
      await refreshImageSearchPage();
    } catch {
      toast.error("কিছু ছাপ তৈরি হয়নি — আবার চেষ্টা করুন");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-2xl gap-4">
      <section className="grid gap-3 rounded-xl border p-4" aria-labelledby="is-h">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="is-h" className="font-semibold">
              ছবি দিয়ে খোঁজা
            </h2>
            <p className="text-muted-foreground text-sm">
              সার্চ বক্সে ক্যামেরা বোতাম দেখায়। কাস্টমারের ছবি কোথাও রাখা হয় না।
            </p>
          </div>
          <Switch checked={on} onCheckedChange={toggle} aria-label="ছবি দিয়ে খোঁজা চালু" />
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="bg-muted/50 rounded-lg p-3">
            <dt className="text-muted-foreground">যেখানে চলছে</dt>
            <dd className="font-medium" data-testid="engine">
              {serverOk ? "সার্ভারে — কাস্টমারের কিছু নামাতে হয় না" : "কাস্টমারের ফোনে"}
            </dd>
            {!serverOk ? (
              <dd className="text-muted-foreground mt-1 text-xs">
                সার্ভারে মডেল চালু হয়নি{serverError ? ` (${serverError})` : ""}। প্রথমবার খুঁজতে
                কাস্টমারের প্রায় ৪০ MB নামবে। হোস্টিংয়ে RAM বাড়ালে বা VPS-এ নিলে সার্ভারে চলবে।
              </dd>
            ) : null}
          </div>
          <div className="bg-muted/50 rounded-lg p-3">
            <dt className="text-muted-foreground">ছবির ছাপ তৈরি</dt>
            <dd className="font-medium" data-testid="indexed">
              {bn(done)}/{bn(total)}টি পণ্য
            </dd>
            <dd className="text-muted-foreground mt-1 text-xs">
              নতুন পণ্য বা ছবি বদলালে সেভের পরে নিজে থেকে হয়।
            </dd>
          </div>
        </dl>
        {left > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={build} disabled={busy}>
              বাকি {bn(left)}টির ছাপ তৈরি করুন
            </Button>
            <span className="text-muted-foreground text-sm" aria-live="polite">
              {status}
            </span>
          </div>
        ) : (
          <p className="text-sm text-emerald-700">সব পণ্যের ছাপ তৈরি আছে।</p>
        )}
      </section>
      <p className="text-muted-foreground text-sm">
        ভালো ফলের জন্য: পণ্যের প্রথম ছবি পরিষ্কার হোক, সাদা বা সাধারণ ব্যাকগ্রাউন্ডে, পুরো পণ্যটা দেখা যায়
        এমন।
      </p>
    </div>
  );
}
