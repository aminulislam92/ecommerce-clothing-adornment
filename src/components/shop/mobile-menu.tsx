"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import type { CategoryNode } from "@/lib/catalog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export function MobileMenu({
  categories,
  siteName,
}: {
  categories: CategoryNode[];
  siteName: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        aria-label="মেনু খুলুন"
        onClick={() => setOpen(true)}
        className="hover:bg-shelf grid size-10 place-items-center rounded-full md:hidden"
      >
        <Menu className="size-5" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-80 overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-display text-xl">{siteName}</SheetTitle>
          </SheetHeader>
          <nav className="grid gap-1 px-4 pb-8">
            <Link
              href="/products"
              onClick={close}
              className="hover:bg-shelf rounded-lg px-3 py-2.5 font-medium"
            >
              সব পণ্য
            </Link>
            {categories.map((c) => (
              <div key={c.id}>
                <Link
                  href={`/category/${c.slug}`}
                  onClick={close}
                  className="hover:bg-shelf block rounded-lg px-3 py-2.5 font-medium"
                >
                  {c.nameBn || c.name}
                </Link>
                {c.children.map((s) => (
                  <Link
                    key={s.id}
                    href={`/category/${s.slug}`}
                    onClick={close}
                    className="text-muted-foreground hover:bg-shelf hover:text-foreground block rounded-lg py-2 pr-3 pl-7 text-sm"
                  >
                    {s.nameBn || s.name}
                  </Link>
                ))}
              </div>
            ))}
            <Link
              href="/track-order"
              onClick={close}
              className="hover:bg-shelf mt-2 rounded-lg border-t px-3 py-2.5 pt-4 font-medium"
            >
              অর্ডার ট্র্যাক করুন
            </Link>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
