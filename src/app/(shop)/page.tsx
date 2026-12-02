import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <section className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-4xl font-bold">
        আপনার অনলাইন শপে স্বাগতম
      </h1>
      <p className="mt-4 text-muted-foreground">ফেজ ০ সেটাপ সম্পন্ন — এখান থেকে স্টোরফ্রন্ট তৈরি শুরু হবে।</p>
      <div className="mt-8 flex justify-center gap-4">
        <Button nativeButton={false} render={<Link href="/products" />}>পণ্য দেখুন</Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/admin" />}>
          অ্যাডমিন প্যানেল
        </Button>
      </div>
    </section>
  );
}
