import type { BookInput, BookResult, StatusResult } from "@/lib/courier/types";

// Steadfast (packzy) — হেডারে Api-Key ও Secret-Key
// STEADFAST_BASE_URL — শুধু পরীক্ষার জন্য বদলানো যায় (অফিসিয়াল প্যাকেজেও একই নাম)
const BASE = (process.env.STEADFAST_BASE_URL || "https://portal.packzy.com/api/v1").replace(
  /\/+$/,
  "",
);

type Creds = { apiKey: string; secretKey: string };

async function call(creds: Creds, path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      "Api-Key": creds.apiKey,
      "Secret-Key": creds.secretKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { httpOk: res.ok, json, text };
}

function errorText(json: Record<string, unknown>, text: string) {
  const errors = json.errors as Record<string, string[]> | undefined;
  if (errors) return Object.values(errors).flat().join(", ");
  return String(json.message ?? text).slice(0, 200) || "Steadfast থেকে উত্তর আসেনি";
}

export async function steadfastBook(creds: Creds, o: BookInput): Promise<BookResult> {
  try {
    const { json, text } = await call(creds, "/create_order", {
      method: "POST",
      body: {
        invoice: o.invoice,
        recipient_name: o.name.slice(0, 100),
        recipient_phone: o.phone,
        recipient_address: o.address.slice(0, 250),
        cod_amount: Math.round(o.cod),
        note: o.note?.slice(0, 250) ?? "",
        item_description: o.itemDescription.slice(0, 250),
      },
    });
    const c = json.consignment as Record<string, unknown> | undefined;
    if (Number(json.status) === 200 && c?.consignment_id)
      return {
        ok: true,
        consignmentId: String(c.consignment_id),
        trackingCode: c.tracking_code ? String(c.tracking_code) : null,
        status: String(c.status ?? "in_review"),
      };
    return { ok: false, error: errorText(json, text) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? `Steadfast-এ পৌঁছানো যায়নি: ${e.message}` : "নেটওয়ার্ক সমস্যা",
    };
  }
}

export async function steadfastStatus(creds: Creds, consignmentId: string): Promise<StatusResult> {
  try {
    const { json, text } = await call(creds, `/status_by_cid/${encodeURIComponent(consignmentId)}`);
    return json.delivery_status
      ? { ok: true, status: String(json.delivery_status) }
      : { ok: false, error: errorText(json, text) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}

export async function steadfastBalance(creds: Creds): Promise<{ ok: boolean; text: string }> {
  try {
    const { json, text } = await call(creds, "/get_balance");
    return json.current_balance !== undefined
      ? { ok: true, text: `সংযোগ ঠিক আছে — ব্যালান্স ৳${json.current_balance}` }
      : { ok: false, text: errorText(json, text) };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}

/** কুরিয়ারের কাছে জমা টাকা (Steadfast-এর নিজের হিসাব) — না পেলে null */
export async function steadfastBalanceAmount(creds: Creds): Promise<number | null> {
  try {
    const { json } = await call(creds, "/get_balance");
    const v = Number(json.current_balance);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

export type FraudScore = {
  score: number | null;
  level: string | null;
  delivered: number;
  cancelled: number;
  deliveryRatio: number | null;
  reasons: string[];
};

/** কুরিয়ার নেটওয়ার্কে নম্বরটির রেকর্ড — দৈনিক কোটা আছে, তাই শুধু চাইলে */
export async function steadfastFraudScore(
  creds: Creds,
  phone: string,
): Promise<{ ok: true; data: FraudScore } | { ok: false; error: string }> {
  try {
    const { httpOk, json, text } = await call(
      creds,
      `/fraud_check/score/${encodeURIComponent(phone)}`,
    );
    if (!httpOk)
      return {
        ok: false,
        error:
          text.includes("429") || json.status === 429
            ? "আজকের খোঁজার সীমা শেষ"
            : errorText(json, text),
      };
    const n = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
    return {
      ok: true,
      data: {
        score: n(json.score),
        level: json.level ? String(json.level) : null,
        delivered: Number(json.delivered_count ?? 0),
        cancelled: Number(json.cancelled_count ?? 0),
        deliveryRatio: n(json.delivery_ratio),
        reasons: Array.isArray(json.reasons) ? json.reasons.map(String) : [],
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}
