"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addOrderNote } from "@/actions/admin/orders";
import { Textarea } from "@/components/ui/textarea";

export function OrderNoteForm({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await addOrderNote(id, text);
          if (res.ok) {
            setText("");
            toast.success(res.message);
          } else toast.error(res.error);
        });
      }}
    >
      <Textarea
        aria-label="নিজের নোট"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="যেমন: বিকাশে অগ্রিম পেয়েছি, কাস্টমার শুক্রবার নেবে..."
      />
      <button
        type="submit"
        disabled={pending || !text.trim()}
        className="h-10 justify-self-end rounded-lg border px-4 text-sm font-medium disabled:opacity-50"
      >
        {pending ? "যোগ হচ্ছে..." : "নোট যোগ করুন"}
      </button>
    </form>
  );
}
