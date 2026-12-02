# SPG — SSLCommerz Payment Gateway ইন্টিগ্রেশন

কার্ড, bKash, Nagad, Rocket ও ইন্টারনেট ব্যাংকিং — সব এক গেটওয়ে দিয়ে।
পদ্ধতি: **Hosted Payment Page** (কাস্টমার SSLCommerz-এর পেজে গিয়ে পেমেন্ট করে ফিরে আসে)। API ভার্সন: v4।
অফিসিয়াল ডক: https://developer.sslcommerz.com/doc/v4/

## মূল নিয়ম (অবশ্যই মানতে হবে)

1. SSLCommerz-এর সব API কল **শুধু সার্ভার থেকে** — store password কখনো ব্রাউজারে যাবে না।
2. success রিডাইরেক্টে আসা ডাটা বিশ্বাস করবেন না — **Validation API** দিয়ে যাচাই করে তবেই `PAID`।
3. যাচাইয়ে মিলাতে হবে: `status` VALID/VALIDATED, `tran_id`, **`amount` ও `currency`** আমাদের DB-র অর্ডারের সাথে।
4. **IPN** বাধ্যতামূলক — কাস্টমার ব্রাউজার বন্ধ করলেও পেমেন্ট রেকর্ড হবে।
5. একই পেমেন্ট দুবার প্রসেস হবে না (idempotent) — Payment আগেই PAID হলে কিছু করবেন না।
6. SSLCommerz শুধু **TLS 1.2+** গ্রহণ করে।

## এনভায়রনমেন্ট

| | Sandbox | Live |
| --- | --- | --- |
| Session API | `https://sandbox.sslcommerz.com/gwprocess/v4/api.php` | `https://securepay.sslcommerz.com/gwprocess/v4/api.php` |
| Validation API | `https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php` | `https://securepay.sslcommerz.com/validator/api/validationserverAPI.php` |
| অ্যাকাউন্ট | https://developer.sslcommerz.com/registration/ | https://signup.sslcommerz.com/register (ট্রেড লাইসেন্স লাগে) |

```bash
SSLCZ_STORE_ID="..."
SSLCZ_STORE_PASS="..."
SSLCZ_IS_LIVE="false"     # লাইভে true
```

## পুরো ফ্লো

```
কাস্টমার "পেমেন্ট করুন" (চেকআউট, paymentMethod = SSLCOMMERZ)
  │
  ▼
placeOrder (Server Action)
  • অর্ডার তৈরি: status PENDING, paymentStatus UNPAID, স্টক রিজার্ভ
  • Payment তৈরি: tranId = নতুন unique, status UNPAID
  • Session API-তে POST → GatewayPageURL
  │
  ▼
redirect(GatewayPageURL)  →  কাস্টমার SSLCommerz-এ পেমেন্ট করে
  │
  ├──► POST /api/payment/sslcommerz/ipn       (SSLCommerz সার্ভার → আমাদের সার্ভার)
  │       → Validation API → মিললে Payment PAID, Order CONFIRMED
  │
  └──► POST /api/payment/sslcommerz/success   (কাস্টমারের ব্রাউজার)
          → Validation API (IPN আগে না এলে) → /order/success/[orderNumber]
       POST /api/payment/sslcommerz/fail      → Payment FAILED → চেকআউটে ফেরত, আবার চেষ্টা
       POST /api/payment/sslcommerz/cancel    → Payment FAILED → চেকআউটে ফেরত
```

success ও IPN একই যাচাই-ফাংশন (`confirmPayment`) ডাকবে — যেটি আগে আসে সেটি PAID করবে, পরেরটি কিছু করবে না।

## ১. Session তৈরি

`POST` (form-urlencoded) → Session API

| প্যারামিটার | আমাদের মান |
| --- | --- |
| `store_id`, `store_passwd` | env থেকে |
| `total_amount` | `order.total` (২ দশমিক) |
| `currency` | `BDT` |
| `tran_id` | `Payment.tranId` (যেমন `PAY-<orderNumber>-<random>`) |
| `success_url` | `${SITE_URL}/api/payment/sslcommerz/success` |
| `fail_url` | `${SITE_URL}/api/payment/sslcommerz/fail` |
| `cancel_url` | `${SITE_URL}/api/payment/sslcommerz/cancel` |
| `ipn_url` | `${SITE_URL}/api/payment/sslcommerz/ipn` |
| `cus_name`, `cus_phone`, `cus_email` | অর্ডার থেকে (ইমেইল না থাকলে নির্দিষ্ট ডিফল্ট) |
| `cus_add1`, `cus_city`, `cus_country` | ঠিকানা, জেলা, `Bangladesh` |
| `shipping_method` | `Courier` |
| `num_of_item` | মোট পরিমাণ |
| `product_name` | পণ্যের নাম (কমা দিয়ে, সংক্ষিপ্ত) |
| `product_category` | `General` |
| `product_profile` | `physical-goods` |
| `value_a` | `order.id` (ফেরত আসে — সুবিধার জন্য) |

উত্তর (JSON): `status === "SUCCESS"` হলে `GatewayPageURL`-এ রিডাইরেক্ট; নইলে `failedreason` লগ করে কাস্টমারকে বার্তা দিন।

## ২. Validation API

`GET {VALIDATION_URL}?val_id=<val_id>&store_id=<id>&store_passwd=<pass>&v=1&format=json`

`val_id` আসে success/IPN-এর POST বডিতে। উত্তরে যা মেলাতে হবে:

| ফিল্ড | শর্ত |
| --- | --- |
| `status` | `VALID` (প্রথমবার) বা `VALIDATED` (আগেই যাচাই হয়েছে) |
| `tran_id` | আমাদের `Payment.tranId`-এর সাথে মিল |
| `amount` | `order.total`-এর সাথে মিল (Decimal তুলনা) |
| `currency_type` / `currency` | `BDT` |
| `risk_level` | `0` = নিরাপদ; `1` = ঝুঁকিপূর্ণ → PAID করুন কিন্তু অর্ডার হাতে যাচাইয়ের জন্য চিহ্নিত করুন |

সব মিললে **এক ট্রানজ্যাকশনে**: `Payment.status = PAID`, `valId`, `rawResponse` সংরক্ষণ → `Order.paymentStatus = PAID`, `status = CONFIRMED` → কনফার্মেশন SMS।
না মিললে: Payment FAILED, `rawResponse` সংরক্ষণ, লগ — অর্ডার PAID হবে না।

## ৩. কলব্যাক রুট

| রুট | কে ডাকে | করণীয় | উত্তর |
| --- | --- | --- | --- |
| `success` | ব্রাউজার (POST) | `confirmPayment(val_id, tran_id)` | 303 → `/order/success/[orderNumber]` |
| `fail` | ব্রাউজার (POST) | Payment FAILED | 303 → `/checkout?payment=failed` |
| `cancel` | ব্রাউজার (POST) | Payment FAILED | 303 → `/checkout?payment=cancelled` |
| `ipn` | SSLCommerz সার্ভার (POST) | `status` VALID হলে `confirmPayment`; FAILED/CANCELLED হলে Payment FAILED | 200 OK |

নোট:
- এগুলো বাইরের সাইট থেকে আসা POST — Server Action নয়, **Route Handler** (`route.ts`) দিয়ে।
- ব্রাউজার POST থেকে GET পেজে পাঠাতে **303** রিডাইরেক্ট দিন।
- `/api/payment/*` রুট `proxy.ts`-এর matcher-এ যোগ করবেন না।
- IPN URL মার্চেন্ট প্যানেলেও সেট করুন: **My Store → IPN Settings**।

## ৪. ফেইল হওয়া অর্ডার

- UNPAID অনলাইন-পেমেন্ট অর্ডার ৩০ মিনিট পর CANCELLED, রিজার্ভ স্টক ফেরত (cPanel Cron Job → একটি স্ক্রিপ্ট)।
- কাস্টমার চাইলে একই অর্ডারে আবার পেমেন্ট চেষ্টা করতে পারবে — প্রতিবার নতুন `Payment` ও নতুন `tranId`।

## ৫. ফাইল কাঠামো (ফেজ ৩-এ তৈরি হবে)

```
src/lib/payment/sslcommerz.ts       createSession(), validatePayment() — শুধু HTTP কল
src/lib/payment/confirm-payment.ts  confirmPayment() — যাচাই + DB আপডেট (idempotent)
src/app/api/payment/sslcommerz/success/route.ts
src/app/api/payment/sslcommerz/fail/route.ts
src/app/api/payment/sslcommerz/cancel/route.ts
src/app/api/payment/sslcommerz/ipn/route.ts
```

## ৬. Sandbox টেস্ট

1. developer.sslcommerz.com-এ sandbox অ্যাকাউন্ট → ইমেইলে store ID/password।
2. লোকালে IPN পরীক্ষার জন্য পাবলিক URL লাগে — `cloudflared tunnel --url http://localhost:3000` বা ngrok; সেই URL `NEXT_PUBLIC_SITE_URL`-এ দিন।
3. sandbox পেমেন্ট পেজে দেখানো টেস্ট কার্ড/মোবাইল ব্যাংকিং অপশন ব্যবহার করুন।

টেস্ট কেস (ফেজ ৩-এর শেষ শর্ত):

- [ ] সফল পেমেন্ট → অর্ডার CONFIRMED, PAID
- [ ] ব্যর্থ পেমেন্ট → FAILED, চেকআউটে বার্তা
- [ ] বাতিল → চেকআউটে ফেরত, আবার চেষ্টা করা যায়
- [ ] success-এর আগে ব্রাউজার বন্ধ → শুধু IPN দিয়ে PAID
- [ ] success ও IPN দুটোই এলে একবারই প্রসেস (SMS একবার)
- [ ] amount বদলানো জাল success POST → PAID হয় না
- [ ] ৩০ মিনিট UNPAID → CANCELLED, স্টক ফেরত

## ৭. লাইভে যাওয়ার চেকলিস্ট

- [ ] ক্লায়েন্টের লাইভ মার্চেন্ট অ্যাকাউন্ট অনুমোদিত
- [ ] `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASS` লাইভ মান, `SSLCZ_IS_LIVE=true`
- [ ] মার্চেন্ট প্যানেলে IPN URL = `https://<domain>/api/payment/sslcommerz/ipn`
- [ ] সাইটে HTTPS চালু
- [ ] রিফান্ড ও রিটার্ন পলিসি পেজ প্রকাশিত (গেটওয়ের শর্ত)
- [ ] ছোট অঙ্কে একটি আসল পেমেন্ট, তারপর মার্চেন্ট প্যানেল থেকে রিফান্ড

## ৮. ভবিষ্যৎ (P2)

- **bKash Tokenized Checkout** সরাসরি (কম ফি) — আলাদা `src/lib/payment/bkash.ts`, একই `confirmPayment` ধারা।
- SSLCommerz Refund API — অ্যাডমিন থেকে রিফান্ড।
