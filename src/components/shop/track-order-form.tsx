"use client";

import { useActionState } from "react";
import { trackOrder, type TrackState } from "@/actions/track";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrderStatusView } from "@/components/shop/order-status-view";

export function TrackOrderForm({ initialOrderNumber = "" }: { initialOrderNumber?: string }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackOrder, {
    status: "idle",
  });
  // React ফর্ম জমার পর ঘর খালি করে দেয় — তাই জমা দেওয়া মানগুলোই আবার বসানো
  const values = state.status === "idle" ? { orderNumber: initialOrderNumber, phone: "" } : state;

  return (
    <div className="grid gap-5">
      <form action={action} className="bg-background grid gap-4 rounded-2xl border p-4">
        <div className="grid gap-2">
          <Label htmlFor="orderNumber">অর্ডার নম্বর</Label>
          <Input
            id="orderNumber"
            name="orderNumber"
            required
            autoCapitalize="characters"
            placeholder="ORD-261204-1247"
            defaultValue={values.orderNumber}
            className="h-11 uppercase"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="track-phone">মোবাইল নম্বর</Label>
          <Input
            id="track-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            placeholder="অর্ডারের সময় যে নম্বর দিয়েছিলেন"
            defaultValue={values.phone}
            className="h-11"
          />
        </div>
        {state.status === "error" ? (
          <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {state.error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-brand text-brand-ink h-12 rounded-full font-medium disabled:opacity-60"
        >
          {pending ? "খোঁজা হচ্ছে..." : "অর্ডার দেখুন"}
        </button>
      </form>

      {state.status === "found" ? (
        <section aria-live="polite" className="bg-background rounded-2xl border p-4">
          <OrderStatusView order={state.order} />
        </section>
      ) : null}
    </div>
  );
}
