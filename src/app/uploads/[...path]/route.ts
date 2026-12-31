import { readUpload, readUploadResized } from "@/lib/uploads";

// আপলোড করা ছবি সার্ভ করে। ফাইলের নাম এলোমেলো ও কখনো বদলায় না, তাই দীর্ঘ ক্যাশ।
// ?w=480 দিলে ছোট মাপের (lib/image-src.ts-এর srcset থেকে)
export async function GET(req: Request, { params }: RouteContext<"/uploads/[...path]">) {
  const { path } = await params;
  const w = Number(new URL(req.url).searchParams.get("w"));
  const file = w ? await readUploadResized(path, w) : await readUpload(path);
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(file.body), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
