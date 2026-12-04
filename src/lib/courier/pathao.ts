import type { Integrations } from "@/lib/integrations";
import type { BookInput, BookResult, StatusResult } from "@/lib/courier/types";

// পাঠাও merchant API (aladdin) — OAuth টোকেন নিয়ে কাজ। টোকেন প্রসেসে কিছুক্ষণ রাখা হয়।
type Cfg = Integrations["pathao"];

// PATHAO_BASE_URL — শুধু পরীক্ষার জন্য বদলানো যায়
const base = (cfg: Cfg) =>
  process.env.PATHAO_BASE_URL ||
  (cfg.sandbox ? "https://courier-api-sandbox.pathao.com" : "https://api-hermes.pathao.com");

let cached: { key: string; token: string; until: number } | null = null;

async function token(cfg: Cfg) {
  const key = `${cfg.clientId}:${cfg.username}:${cfg.sandbox}`;
  if (cached && cached.key === key && cached.until > Date.now()) return cached.token;
  const res = await fetch(`${base(cfg)}/aladdin/api/v1/issue-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "password",
      username: cfg.username,
      password: cfg.password,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const j = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    message?: string;
  };
  if (!j.access_token)
    throw new Error(j.message ?? "পাঠাও লগইন ব্যর্থ — Client ID/Secret/ইউজারনেম/পাসওয়ার্ড দেখুন");
  // মেয়াদের আগেই নতুন টোকেন — সর্বোচ্চ ১ দিন রাখা
  cached = {
    key,
    token: j.access_token,
    until: Date.now() + Math.min((j.expires_in ?? 3600) * 1000, 86_400_000) - 60_000,
  };
  return j.access_token;
}

async function call(cfg: Cfg, path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${base(cfg)}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${await token(cfg)}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { httpOk: res.ok, json };
}

const errText = (json: Record<string, unknown>) => {
  const errors = json.errors as Record<string, string[]> | undefined;
  return errors
    ? Object.values(errors).flat().join(", ")
    : String(json.message ?? "পাঠাও থেকে উত্তর আসেনি");
};

export async function pathaoBook(cfg: Cfg, o: BookInput): Promise<BookResult> {
  try {
    // ঠিকানা থেকে পাঠাও নিজে শহর/জোন বুঝে নেয় — ঠিকানা কমপক্ষে ১০ অক্ষর
    const address = o.address.length >= 10 ? o.address : `${o.address}, Bangladesh`;
    const { json } = await call(cfg, "/aladdin/api/v1/orders", {
      method: "POST",
      body: {
        store_id: Number(cfg.storeId),
        merchant_order_id: o.invoice,
        recipient_name: o.name.slice(0, 100),
        recipient_phone: o.phone,
        recipient_address: address.slice(0, 220),
        delivery_type: 48, // সাধারণ ডেলিভারি
        item_type: 2, // পার্সেল
        item_quantity: Math.max(1, o.itemQuantity),
        item_weight: 0.5,
        amount_to_collect: Math.round(o.cod),
        item_description: o.itemDescription.slice(0, 250),
        special_instruction: o.note?.slice(0, 250) ?? "",
      },
    });
    const d = json.data as Record<string, unknown> | undefined;
    if (d?.consignment_id)
      return {
        ok: true,
        consignmentId: String(d.consignment_id),
        trackingCode: String(d.consignment_id),
        status: String(d.order_status ?? "Pending"),
      };
    return { ok: false, error: errText(json) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}

export async function pathaoStatus(cfg: Cfg, consignmentId: string): Promise<StatusResult> {
  try {
    const { json } = await call(
      cfg,
      `/aladdin/api/v1/orders/${encodeURIComponent(consignmentId)}/info`,
    );
    const d = json.data as Record<string, unknown> | undefined;
    return d?.order_status
      ? { ok: true, status: String(d.order_status) }
      : { ok: false, error: errText(json) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}

export async function pathaoTest(cfg: Cfg): Promise<{ ok: boolean; text: string }> {
  try {
    const { json } = await call(cfg, "/aladdin/api/v1/stores");
    const stores = ((json.data as Record<string, unknown>)?.data ?? []) as {
      store_id: number;
      store_name: string;
    }[];
    const mine = stores.find((s) => String(s.store_id) === cfg.storeId);
    return mine
      ? { ok: true, text: `সংযোগ ঠিক আছে — স্টোর "${mine.store_name}"` }
      : {
          ok: false,
          text: `লগইন হয়েছে, কিন্তু স্টোর ID ${cfg.storeId} পাওয়া যায়নি। আপনার স্টোর: ${stores.map((s) => `${s.store_id} (${s.store_name})`).join(", ") || "নেই"}`,
        };
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "নেটওয়ার্ক সমস্যা" };
  }
}
