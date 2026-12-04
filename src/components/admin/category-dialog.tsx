"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveCategory } from "@/actions/admin/categories";
import type { CategoryInput } from "@/validations/catalog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/auth/field";
import { NativeSelect } from "@/components/admin/native-select";

type Option = { id: string; label: string };
type Existing = CategoryInput & { id: string };

export function CategoryDialog({ category, parents }: { category?: Existing; parents: Option[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [isActive, setIsActive] = useState(category?.isActive ?? true);

  function onSubmit(formData: FormData) {
    const input: CategoryInput = {
      name: String(formData.get("name") ?? ""),
      nameBn: String(formData.get("nameBn") ?? ""),
      slug: String(formData.get("slug") ?? ""),
      parentId: String(formData.get("parentId") ?? ""),
      sortOrder: Number(formData.get("sortOrder") ?? 0),
      isActive,
    };
    startTransition(async () => {
      const res = await saveCategory(category?.id ?? null, input);
      if (res.ok) {
        toast.success(res.message);
        setErrors({});
        setOpen(false);
      } else {
        setErrors(res.fieldErrors ?? {});
        if (res.error) toast.error(res.error);
      }
    });
  }

  return (
    <>
      {category ? (
        <Button variant="ghost" size="icon-sm" aria-label="এডিট" onClick={() => setOpen(true)}>
          <Pencil />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus /> নতুন ক্যাটাগরি
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{category ? "ক্যাটাগরি এডিট" : "নতুন ক্যাটাগরি"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              // form action নয়: ভুল থাকলে React ফর্ম খালি করে দিত, লেখা হারিয়ে যেত
              e.preventDefault();
              onSubmit(new FormData(e.currentTarget));
            }}
            className="grid gap-4"
          >
            <Field label="নাম (ইংরেজি)" name="name" defaultValue={category?.name} errors={errors.name} required />
            <Field label="বাংলা নাম" name="nameBn" defaultValue={category?.nameBn ?? ""} errors={errors.nameBn} />
            <Field
              label="স্লাগ (URL) — খালি রাখলে নাম থেকে তৈরি হবে"
              name="slug"
              defaultValue={category?.slug ?? ""}
              placeholder="mens-fashion"
              errors={errors.slug}
            />
            <div className="grid gap-2">
              <Label htmlFor="parentId">প্যারেন্ট ক্যাটাগরি</Label>
              <NativeSelect
                id="parentId"
                name="parentId"
                defaultValue={category?.parentId ?? ""}
                aria-invalid={!!errors.parentId}
              >
                <option value="">— কোনোটি নয় (মূল ক্যাটাগরি) —</option>
                {parents
                  .filter((p) => p.id !== category?.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
              </NativeSelect>
              {errors.parentId ? <p className="text-sm text-destructive">{errors.parentId[0]}</p> : null}
            </div>
            <Field
              label="ক্রম (ছোট সংখ্যা আগে)"
              name="sortOrder"
              type="number"
              min={0}
              defaultValue={String(category?.sortOrder ?? 0)}
              errors={errors.sortOrder}
            />
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              স্টোরে দেখানো হবে
            </label>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "সেভ হচ্ছে..." : "সেভ করুন"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
