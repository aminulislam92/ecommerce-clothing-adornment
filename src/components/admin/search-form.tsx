import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// GET ফর্ম — জাভাস্ক্রিপ্ট ছাড়াও কাজ করে, URL-এ ?q= থাকে বলে শেয়ার/রিফ্রেশ করা যায়
export function SearchForm({
  placeholder = "খুঁজুন...",
  defaultValue = "",
  children,
}: {
  placeholder?: string;
  defaultValue?: string;
  children?: React.ReactNode; // অতিরিক্ত ফিল্টার (select)
}) {
  return (
    <form method="get" className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative w-full max-w-xs">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={defaultValue} placeholder={placeholder} className="pl-8" />
      </div>
      {children}
      <Button type="submit" variant="outline">
        খুঁজুন
      </Button>
    </form>
  );
}
