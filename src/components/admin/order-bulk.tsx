"use client";

import { createContext, useContext, useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCheck, Printer, Truck, X } from "lucide-react";
import { bookCourierBulk, bulkConfirm } from "@/actions/admin/courier";

type Ctx = {
  selected: Set<string>;
  toggle: (id: string) => void;
  clear: () => void;
  setAll: (ids: string[]) => void;
};
const BulkCtx = createContext<Ctx | null>(null);

/** অর্ডার তালিকায় একাধিক অর্ডার বাছাই করে একসাথে কাজ */
export function OrderBulkProvider({
  children,
  allIds,
  courier,
  canUpdate,
}: {
  children: React.ReactNode;
  allIds: string[];
  courier: { id: "steadfast" | "pathao"; label: string; ready: boolean };
  canUpdate: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const ctx: Ctx = {
    selected,
    toggle: (id) =>
      setSelected((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    clear: () => setSelected(new Set()),
    setAll: (ids) => setSelected(new Set(ids)),
  };
  const ids = [...selected];
  const run = (
    fn: () => Promise<
      { ok: true; message?: string; data?: { failed: string[] } } | { ok: false; error: string }
    >,
  ) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message ?? "হয়েছে");
        for (const f of r.data?.failed ?? []) toast.error(f);
        setSelected(new Set());
      } else toast.error(r.error);
    });

  return (
    <BulkCtx.Provider value={ctx}>
      {canUpdate && allIds.length > 1 ? (
        <label className="text-muted-foreground mb-2 inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-primary size-4"
            checked={selected.size > 0 && selected.size === allIds.length}
            onChange={(e) => (e.target.checked ? ctx.setAll(allIds) : ctx.clear())}
          />
          এই পাতার সব বাছাই
        </label>
      ) : null}
      {children}
      {ids.length ? (
        <div
          role="toolbar"
          aria-label="বাছাই করা অর্ডারে কাজ"
          className="bg-background fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border p-2 shadow-lg md:bottom-4"
        >
          <span className="px-2 text-sm font-medium">{ids.length}টি বাছাই</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => bulkConfirm(ids))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
          >
            <CheckCheck className="size-4" /> কনফার্ম
          </button>
          <button
            type="button"
            disabled={pending || !courier.ready}
            title={courier.ready ? undefined : "সেটিংসে কুরিয়ারের চাবি বসান"}
            onClick={() => run(() => bookCourierBulk(ids, courier.id))}
            className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium disabled:opacity-50"
          >
            <Truck className="size-4" /> {pending ? "হচ্ছে..." : `${courier.label}-এ বুক`}
          </button>
          <a
            href={`/admin/labels?ids=${ids.join(",")}`}
            target="_blank"
            rel="noopener"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
          >
            <Printer className="size-4" /> লেবেল
          </a>
          <button
            type="button"
            aria-label="বাছাই বাতিল"
            onClick={ctx.clear}
            className="ml-auto grid size-9 place-items-center rounded-lg"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}
    </BulkCtx.Provider>
  );
}

export function OrderCheckbox({ id, label }: { id: string; label: string }) {
  const ctx = useContext(BulkCtx);
  if (!ctx) return null;
  return (
    <input
      type="checkbox"
      aria-label={`${label} বাছাই`}
      checked={ctx.selected.has(id)}
      onChange={() => ctx.toggle(id)}
      className="accent-primary relative z-10 mt-1 size-5 shrink-0"
    />
  );
}
