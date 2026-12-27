import { Check, CircleAlert } from "lucide-react";
import { formatBDT } from "@/lib/format";
import { CUSTOMER_STATUS, STEPS, type CustomerOrder } from "@/lib/order-view";
import { cn } from "@/lib/utils";

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

/** অর্ডারের অবস্থা (ধাপ) + পণ্য + মোট — ট্র্যাকিং ও অ্যাকাউন্ট পেজ দুটোতেই */
export function OrderStatusView({ order }: { order: CustomerOrder }) {
  const info = CUSTOMER_STATUS[order.status];
  const current = STEPS.indexOf(order.status);
  const offTrack = current === -1; // বাতিল/ফেরত/অপেক্ষা

  return (
    <div className="grid gap-5">
      <div>
        <p className="text-muted-foreground text-sm">
          {order.orderNumber} · {dateFmt.format(new Date(order.createdAt))}
        </p>
        <p className="font-display mt-1 text-xl font-bold">{info.label}</p>
        <p className="text-muted-foreground text-sm">{info.hint}</p>
      </div>

      {offTrack ? (
        <p className="bg-shelf flex items-center gap-2 rounded-xl p-3 text-sm">
          <CircleAlert className="text-brand size-4 shrink-0" />
          সর্বশেষ আপডেট: {dateFmt.format(new Date(order.updatedAt))}
        </p>
      ) : (
        <ol className="grid grid-cols-5 gap-1" aria-label="অর্ডারের ধাপ">
          {STEPS.map((s, i) => {
            const done = i <= current;
            return (
              <li
                key={s}
                className="grid justify-items-center gap-1.5 text-center"
                aria-current={i === current ? "step" : undefined}
              >
                <span className="relative flex w-full items-center justify-center">
                  {i > 0 ? (
                    <span
                      className={cn(
                        "absolute right-1/2 h-0.5 w-full -translate-x-3",
                        done ? "bg-brand" : "bg-border",
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative grid size-6 place-items-center rounded-full border-2 text-[10px]",
                      done ? "bg-brand border-brand text-brand-ink" : "bg-background border-border",
                    )}
                  >
                    {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                </span>
                <span
                  className={cn(
                    "text-[11px] leading-tight sm:text-xs",
                    done ? "font-medium" : "text-muted-foreground",
                  )}
                >
                  {CUSTOMER_STATUS[s].label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div>
        <ul className="divide-y text-sm">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3 py-2">
              <span>
                {i.name}
                {i.variantInfo ? (
                  <span className="text-muted-foreground"> · {i.variantInfo}</span>
                ) : null}
                <span className="text-muted-foreground"> × {i.quantity}</span>
              </span>
              <span className="whitespace-nowrap">{formatBDT(i.unitPrice * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid gap-1 border-t pt-2 text-sm">
          <div className="flex justify-between">
            <dt>
              ডেলিভারি
              {order.place ? (
                <span className="text-muted-foreground text-xs"> ({order.place})</span>
              ) : null}
            </dt>
            <dd>{formatBDT(order.deliveryCharge)}</dd>
          </div>
          {order.discount > 0 ? (
            <div className="flex justify-between text-emerald-700">
              <dt>ছাড়</dt>
              <dd>−{formatBDT(order.discount)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold">
            <dt>মোট</dt>
            <dd>{formatBDT(order.total)}</dd>
          </div>
          <div className="text-muted-foreground flex justify-between text-xs">
            <dt>পেমেন্ট</dt>
            <dd>
              {order.paymentMethod === "COD" ? "ক্যাশ অন ডেলিভারি" : order.paymentMethod} ·{" "}
              {order.paymentStatus === "PAID" ? "পরিশোধিত" : "বাকি"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
