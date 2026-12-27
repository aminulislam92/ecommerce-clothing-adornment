"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateIncomplete } from "@/actions/admin/incomplete";
import { cn } from "@/lib/utils";

const OPTIONS = [
  ["CALLED", "ফোন করেছি"],
  ["NO_ANSWER", "ধরেননি"],
  ["NOT_INTERESTED", "আগ্রহী নন"],
] as const;

export function IncompleteFollow({
  id,
  status,
  note,
}: {
  id: string;
  status: string;
  note: string | null;
}) {
  const [s, setS] = useState(status);
  const [n, setN] = useState(note ?? "");
  const [pending, start] = useTransition();
  const save = (next: string, nextNote = n) =>
    start(async () => {
      const r = await updateIncomplete({ id, status: next, note: nextNote });
      if (r.ok) {
        setS(next);
        toast.success(r.message ?? "সেভ হয়েছে");
      } else toast.error(r.error);
    });
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ফলো-আপ">
        {OPTIONS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            disabled={pending}
            aria-pressed={s === k}
            onClick={() => save(s === k ? "NEW" : k)}
            className={cn(
              "h-8 rounded-full border px-3 text-xs",
              s === k && "border-primary bg-primary/10 font-medium",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(s, n);
        }}
      >
        <input
          value={n}
          onChange={(e) => setN(e.target.value)}
          maxLength={300}
          placeholder="নোট — যেমন: বিকেলে আবার ফোন করতে বলেছেন"
          aria-label="নোট"
          className="bg-background h-8 min-w-0 flex-1 rounded-lg border px-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending || n === (note ?? "")}
          className="h-8 rounded-lg border px-3 text-xs font-medium disabled:opacity-50"
        >
          নোট সেভ
        </button>
      </form>
    </div>
  );
}
