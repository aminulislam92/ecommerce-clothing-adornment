import type { z } from "zod";
import { flattenError } from "zod";

// সব অ্যাডমিন Server Action একই আকারে ফল ফেরত দেয়
export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export function validationError(error: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    error: "ফর্মে কিছু ভুল আছে — লাল চিহ্নিত ঘর দেখুন",
    fieldErrors: flattenError(error).fieldErrors as Record<string, string[] | undefined>,
  };
}

/** নেস্টেড পাথসহ এরর ("variants.0.sku") — পণ্যের ফর্মের মতো জটিল ফর্মের জন্য */
export function nestedValidationError(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, error: "ফর্মে কিছু ভুল আছে — লাল চিহ্নিত ঘর দেখুন", fieldErrors };
}
