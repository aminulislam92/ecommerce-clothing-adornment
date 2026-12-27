// SSLCommerz v4 — শুধু HTTP কল, ডাটাবেসে হাত দেয় না (docs/sslcommerz.md)
// SSLCZ_BASE_URL — শুধু পরীক্ষার জন্য (নকল সার্ভার)

export type SslczCreds = { storeId: string; storePassword: string; live: boolean };

function base(live: boolean) {
  const override = process.env.SSLCZ_BASE_URL?.replace(/\/+$/, "");
  if (override) return override;
  return live ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com";
}

export type SessionInput = {
  tranId: string;
  amount: number;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  customer: { name: string; phone: string; email?: string | null; address: string; city: string };
  productName: string;
  itemCount: number;
  orderId: string;
};

export async function createSession(
  creds: SslczCreds,
  s: SessionInput,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const body = new URLSearchParams({
    store_id: creds.storeId,
    store_passwd: creds.storePassword,
    total_amount: s.amount.toFixed(2),
    currency: "BDT",
    tran_id: s.tranId,
    success_url: s.successUrl,
    fail_url: s.failUrl,
    cancel_url: s.cancelUrl,
    ipn_url: s.ipnUrl,
    cus_name: s.customer.name.slice(0, 50),
    cus_email: s.customer.email || "customer@example.com",
    cus_phone: s.customer.phone,
    cus_add1: s.customer.address.slice(0, 50) || s.customer.city,
    cus_city: s.customer.city,
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    shipping_method: "Courier",
    ship_name: s.customer.name.slice(0, 50),
    ship_add1: s.customer.address.slice(0, 50) || s.customer.city,
    ship_city: s.customer.city,
    ship_postcode: "1000",
    ship_country: "Bangladesh",
    num_of_item: String(s.itemCount),
    product_name: s.productName.slice(0, 250) || "Order",
    product_category: "General",
    product_profile: "physical-goods",
    value_a: s.orderId,
  });
  try {
    const res = await fetch(`${base(creds.live)}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(20000),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (json.status === "SUCCESS" && typeof json.GatewayPageURL === "string" && json.GatewayPageURL)
      return { ok: true, url: json.GatewayPageURL };
    return {
      ok: false,
      error: String(json.failedreason || `SSLCommerz উত্তর দেয়নি (${res.status})`).slice(0, 200),
    };
  } catch (e) {
    return { ok: false, error: `SSLCommerz-এ যোগাযোগ হয়নি: ${(e as Error).message}`.slice(0, 200) };
  }
}

export type Validation = {
  status: string; // VALID | VALIDATED | INVALID_TRANSACTION
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency_type?: string;
  currency_amount?: string;
  risk_level?: string;
  risk_title?: string;
  card_type?: string;
  bank_tran_id?: string;
  [k: string]: unknown;
};

/** Validation API — success/IPN-এ আসা তথ্য বিশ্বাস না করে SSLCommerz-কে জিজ্ঞেস করা */
export async function validatePayment(
  creds: SslczCreds,
  valId: string,
): Promise<Validation | null> {
  const q = new URLSearchParams({
    val_id: valId,
    store_id: creds.storeId,
    store_passwd: creds.storePassword,
    v: "1",
    format: "json",
  });
  try {
    const res = await fetch(
      `${base(creds.live)}/validator/api/validationserverAPI.php?${q.toString()}`,
      { signal: AbortSignal.timeout(20000) },
    );
    const json = (await res.json()) as Validation;
    return json && typeof json.status === "string" ? json : null;
  } catch {
    return null;
  }
}
