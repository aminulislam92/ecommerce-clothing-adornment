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
export function ImageUploader({
  multiple = false,
  onUploaded,
  label = "ছবি আপলোড",
}: {
  multiple?: boolean;
  onUploaded: (url: string) => void;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      const url = await uploadImage(file);
      if (url) onUploaded(url);
    }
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
      <Button type="button" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        {busy ? "আপলোড হচ্ছে..." : label}
      </Button>
      <p className="text-xs text-muted-foreground">JPG, PNG বা WebP · সর্বোচ্চ ২ MB</p>
    </>
  );
}
