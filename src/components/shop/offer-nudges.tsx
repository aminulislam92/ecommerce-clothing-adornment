import { Gift } from "lucide-react";

// "আর ৳৩৫০ কিনলে ফ্রি ডেলিভারি" — কার্ট আর চেকআউটে
export function OfferNudges({ nudges }: { nudges: string[] }) {
  if (!nudges.length) return null;
  return (
    <ul aria-label="অফার" className="grid gap-1.5">
      {nudges.map((n) => (
        <li
          key={n}
          className="bg-brand-soft text-brand flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
        >
          <Gift className="size-4 shrink-0" aria-hidden />
          {n}
        </li>
      ))}
    </ul>
  );
}
