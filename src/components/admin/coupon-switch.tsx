"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { setCouponActive } from "@/actions/admin/coupons";
import { Switch } from "@/components/ui/switch";

export function CouponSwitch({
  id,
  code,
  isActive,
}: {
  id: string;
  code: string;
  isActive: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      aria-label={`${code} চালু/বন্ধ`}
      checked={isActive}
      disabled={pending}
      onCheckedChange={(v) =>
        startTransition(async () => {
          const res = await setCouponActive(id, v);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        })
      }
    />
  );
}
