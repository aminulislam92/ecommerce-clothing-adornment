import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/dal";
import { listAddresses, MAX_ADDRESSES } from "@/lib/addresses";
import { Skeleton } from "@/components/ui/skeleton";
import { AddressBook } from "@/components/shop/address-book";

export const metadata: Metadata = { title: "আমার ঠিকানা", robots: { index: false } };

export default function AddressesPage() {
  return (
    <section className="container mx-auto max-w-2xl px-4 py-8">
      <Link
        href="/account"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft className="size-4" /> আমার অ্যাকাউন্ট
      </Link>
      <h1 className="font-display mt-2 text-2xl font-bold">আমার ঠিকানা</h1>
      <p className="text-muted-foreground mt-1 mb-5 text-sm">
        সেভ করা ঠিকানা চেকআউটে এক চাপে বসে যায় — বাসা, অফিস বা যাকে উপহার পাঠান।
      </p>
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-xl" />}>
        <Addresses />
      </Suspense>
    </section>
  );
}

async function Addresses() {
  const user = await requireUser("/account/addresses");
  const addresses = await listAddresses(user.id);
  return (
    <AddressBook
      addresses={addresses}
      defaults={{ name: user.name ?? "", phone: user.phone ?? "" }}
      max={MAX_ADDRESSES}
    />
  );
}
