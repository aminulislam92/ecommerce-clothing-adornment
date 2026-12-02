"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setProductFlag } from "@/actions/admin/products";
import { Switch } from "@/components/ui/switch";

export function ProductFlagSwitch({
  id,
  flag,
  value,
  label,
}: {
  id: string;
  flag: "isActive" | "isFeatured";
  value: boolean;
  label: string;
}) {
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [, startTransition] = useTransition();

  return (
    <Switch
      aria-label={label}
      checked={optimistic}
      onCheckedChange={(next) =>
        startTransition(async () => {
          setOptimistic(next);
          const res = await setProductFlag(id, flag, next);
          if (!res.ok) toast.error(res.error);
        })
      }
    />
  );
}
