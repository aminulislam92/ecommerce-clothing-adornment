import { jsonLd } from "@/lib/seo";

// গুগলের জন্য structured data — একাধিক জিনিস হলে @graph-এ একসাথে
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const body = Array.isArray(data)
    ? { "@context": "https://schema.org", "@graph": data }
    : { "@context": "https://schema.org", ...data };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(body) }} />;
}
