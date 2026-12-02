import Link from "next/link";

export default function NoAccessPage() {
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-bold">অনুমতি নেই</h1>
      <p className="mt-2 text-muted-foreground">
        এই পেজ দেখার অনুমতি আপনার রোলে নেই। প্রয়োজন হলে অ্যাডমিনের সাথে যোগাযোগ করুন।
      </p>
      <Link href="/admin" className="mt-4 inline-block text-sm underline">
        ড্যাশবোর্ডে ফিরুন
      </Link>
    </div>
  );
}
