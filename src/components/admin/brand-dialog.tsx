"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { saveBrand } from "@/actions/admin/categories";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/auth/field";
import { ImageUploader } from "@/components/admin/image-uploader";

type Existing = { id: string; name: string; slug: string; logo: string | null };

export function BrandDialog({ brand }: { brand?: Existing }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [logo, setLogo] = useState(brand?.logo ?? "");

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const res = await saveBrand(brand?.id ?? null, {
        name: String(formData.get("name") ?? ""),
        slug: String(formData.get("slug") ?? ""),
        logo,
      });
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
      {brand ? (
        <Button variant="ghost" size="icon-sm" aria-label="এডিট" onClick={() => setOpen(true)}>
          <Pencil />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus /> নতুন ব্র্যান্ড
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{brand ? "ব্র্যান্ড এডিট" : "নতুন ব্র্যান্ড"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              // form action নয়: ভুল থাকলে React ফর্ম খালি করে দিত, লেখা হারিয়ে যেত
              e.preventDefault();
              onSubmit(new FormData(e.currentTarget));
            }}
            className="grid gap-4"
          >
            <Field label="নাম" name="name" defaultValue={brand?.name} errors={errors.name} required />
            <Field
              label="স্লাগ (URL) — খালি রাখলে নাম থেকে"
              name="slug"
              defaultValue={brand?.slug ?? ""}
              errors={errors.slug}
            />
            <div className="grid gap-2">
              <span className="text-sm font-medium">লোগো</span>
              {logo ? (
                <div className="relative w-fit">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logo} alt="লোগো" className="size-20 rounded-md border object-contain" />
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="secondary"
                    className="absolute -top-2 -right-2"
                    aria-label="লোগো সরান"
                    onClick={() => setLogo("")}
                  >
                    <X />
                  </Button>
                </div>
              ) : (
                <ImageUploader label="লোগো আপলোড" onUploaded={setLogo} />
              )}
            </div>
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
