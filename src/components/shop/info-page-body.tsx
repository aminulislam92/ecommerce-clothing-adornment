import { parsePageBody } from "@/lib/pages";

/** তথ্য পেজের লেখা — শিরোনাম, অনুচ্ছেদ আর তালিকা */
export function InfoPageBody({ body, vars }: { body: string; vars: Record<string, string> }) {
  return (
    <div className="grid gap-3 leading-relaxed">
      {parsePageBody(body, vars).map((b, i) =>
        b.type === "h" ? (
          <h2 key={i} className="font-display mt-3 text-lg font-bold">
            {b.text}
          </h2>
        ) : b.type === "ul" ? (
          <ul key={i} className="grid list-disc gap-1 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.text}</p>
        ),
      )}
    </div>
  );
}

export function pageVars(site: {
  name: string;
  phone: string | null;
  deliveryInsideDhaka: number;
  deliverySubDhaka: number;
  deliveryOutsideDhaka: number;
}) {
  return {
    shop: site.name,
    phone: site.phone ?? "",
    inside: String(site.deliveryInsideDhaka),
    sub: String(site.deliverySubDhaka),
    outside: String(site.deliveryOutsideDhaka),
  };
}
