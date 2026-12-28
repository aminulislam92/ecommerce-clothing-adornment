"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export async function uploadImage(file: File): Promise<string | null> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    toast.error(data.error ?? "ছবি আপলোড হয়নি");
    return null;
  }
  return data.url;
}

// এক বা একাধিক ছবি বাছাই করে আপলোড; প্রতিটি সফল URL onUploaded-এ যায়
/** ছবির চওড়া — পড়তে না পারলে null */
async function imageWidth(file: File): Promise<number | null> {
  try {
    const bmp = await createImageBitmap(file);
    const w = bmp.width;
    bmp.close();
    return w;
  } catch {
    return null;
  }
}

export function ImageUploader({
  multiple = false,
  onUploaded,
  label = "ছবি আপলোড",
  minWidth,
}: {
  multiple?: boolean;
  onUploaded: (url: string) => void;
  label?: string;
  // এর চেয়ে সরু ছবিতে সতর্কতা (আপলোড তবু হয়) — পণ্যের ছবিতে জুমের জন্য
  minWidth?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let small = 0;
    for (const file of Array.from(files)) {
      const w = minWidth ? await imageWidth(file) : null;
      const url = await uploadImage(file);
      if (url) {
        onUploaded(url);
        if (w !== null && minWidth && w < minWidth) small++;
      }
    }
    if (small)
      toast.warning(
        `${small.toLocaleString("bn-BD")}টি ছবি ছোট — জুমে ঝাপসা দেখাবে। অন্তত ${minWidth!.toLocaleString("bn-BD")}px চওড়া ছবি দিন।`,
      );
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        hidden
        onChange={(e) => handleFiles(e.target.files)}
      />
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        {busy ? "আপলোড হচ্ছে..." : label}
      </Button>
      <p className="text-muted-foreground text-xs">JPG, PNG বা WebP · সর্বোচ্চ ২ MB</p>
    </>
  );
}
