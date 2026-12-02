import Link from "next/link";
import { cacheLife } from "next/cache";

// cacheComponents চালু থাকায় new Date() ক্যাশ করা কম্পোনেন্টে রাখতে হয়
async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/" className="text-xl font-bold">
            Demo Shop
          </Link>
          <nav className="flex gap-6 text-sm">
            <Link href="/products">পণ্য</Link>
            <Link href="/cart">কার্ট</Link>
            <Link href="/account">অ্যাকাউন্ট</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        © <CurrentYear /> Demo Shop
      </footer>
    </>
  );
}
