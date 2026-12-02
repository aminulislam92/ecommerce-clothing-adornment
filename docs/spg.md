# SPG — Sonali Payment Gateway (সোনালী ব্যাংক) ইন্টিগ্রেশন

সোনালী ব্যাংক PLC-এর অনলাইন পেমেন্ট গেটওয়ে। কাস্টমার কার্ড, মোবাইল ব্যাংকিং (MFS), সোনালী ব্যাংক অ্যাকাউন্ট ট্রান্সফার বা কাউন্টারে পেমেন্ট করতে পারে; টাকা সরাসরি মার্চেন্টের **সোনালী ব্যাংক অ্যাকাউন্টে** জমা হয়।
পদ্ধতি: **Hosted Payment Page** — কাস্টমারকে SPG-র পেজে পাঠানো হয়, পেমেন্ট শেষে আমাদের সাইটে ফেরত আসে। API ভার্সন: `v3`।

> ⚠️ **সতর্কতা:** SPG-র কোনো পাবলিক ডেভেলপার ডকুমেন্টেশন নেই। এই গাইডের endpoint ও ফিল্ডের নাম একটি ওপেন-সোর্স ইন্টিগ্রেশন প্যাকেজের সোর্স কোড থেকে নেওয়া ([exceptio/laravel-sonali-payment](https://github.com/azcpavel/laravel-sonali-payment))।
> সোনালী ব্যাংক মার্চেন্ট অনবোর্ডিংয়ের সময় অফিসিয়াল API ডকুমেন্ট দেয় — **সেটি পাওয়ার পর এই ফাইলের প্রতিটি "যাচাই করুন" চিহ্নিত অংশ মিলিয়ে আপডেট করুন।**

## মূল নিয়ম

1. SPG-র সব API কল **শুধু সার্ভার থেকে** — API token কখনো ব্রাউজারে যাবে না।
2. রিটার্ন URL-এ আসা `Mode=success` বিশ্বাস করবেন না — **TransactionVerificationWithToken** API দিয়ে যাচাই করে তবেই `PAID`।
3. যাচাইয়ে মেলাতে হবে: সফল স্ট্যাটাস, **InvoiceNo** ও **amount** আমাদের DB-র অর্ডারের সাথে।
4. **IPN** (সার্ভার-টু-সার্ভার নোটিফিকেশন) চালু রাখুন — কাস্টমার ব্রাউজার বন্ধ করলেও পেমেন্ট রেকর্ড হবে।
5. একই পেমেন্ট দুবার প্রসেস হবে না (idempotent)।
6. প্রোডাকশনে TLS সার্টিফিকেট যাচাই **কখনো বন্ধ করবেন না**। (রেফারেন্স প্যাকেজটি টেস্ট মোডে যাচাই বন্ধ রাখে — আমরা তা করব না; UAT সার্টিফিকেটে সমস্যা হলে ব্যাংকের CA দিয়ে `NODE_EXTRA_CA_CERTS` ব্যবহার করুন।)

## মার্চেন্ট অনবোর্ডিং (ক্লায়েন্টের করণীয়)

1. ক্লায়েন্টের নামে **সোনালী ব্যাংক অ্যাকাউন্ট** (টাকা এখানে জমা হবে)।
2. সোনালী ব্যাংকের শাখা / ICT বিভাগের মাধ্যমে SPG মার্চেন্ট আবেদন (ট্রেড লাইসেন্স, TIN ইত্যাদি)।
3. ব্যাংক থেকে পাওয়া যাবে: **UAT (টেস্ট) URL ও token**, **লাইভ URL ও token**, অফিসিয়াল API ডকুমেন্ট।
4. ব্যাংককে জানাতে হবে: সাইটের ডোমেইন, রিটার্ন URL, IPN URL (নিচে)।

সময় লাগতে পারে — ততদিন সাইট COD দিয়ে চালু রাখুন।

## এনভায়রনমেন্ট

| | UAT (টেস্ট) | লাইভ |
| --- | --- | --- |
| Base URL | `https://spgapiuat.sonalibank.com.bd` | ব্যাংক দেবে — যাচাই করুন |
| Token | ব্যাংক দেবে | ব্যাংক দেবে |

```bash
SPG_BASE_URL="https://spgapiuat.sonalibank.com.bd"
SPG_TOKEN=""                       # Authorization: Basic <SPG_TOKEN>
SPG_CREDIT_ACCOUNT_NO=""           # মার্চেন্টের সোনালী ব্যাংক অ্যাকাউন্ট (১৩–২৬ অক্ষর)
SPG_IS_LIVE="false"
```

## API সারসংক্ষেপ

সব রিকোয়েস্ট: `POST`, হেডার `Authorization: Basic <SPG_TOKEN>`, `Content-Type: application/json`

| কাজ | Endpoint |
| --- | --- |
| পেমেন্ট রিকোয়েস্ট তৈরি | `/api/v3/spgservice/CreatePaymentRequest` |
| রিটার্নের পর যাচাই | `/api/v3/spgservice/TransactionVerificationWithToken` |
| IPN যাচাই | `/api/v3/spgservice/IPNCheck` |

## পুরো ফ্লো

```
কাস্টমার "সোনালী পেমেন্ট" বেছে চেকআউট
  │
  ▼
placeOrder (Server Action)
  • অর্ডার: status PENDING, paymentStatus UNPAID, স্টক রিজার্ভ
  • Payment: gateway SONALI_SPG, tranId = InvoiceNo
  • CreatePaymentRequest → RedirectToGateway URL
  │
  ▼
redirect(RedirectToGateway) → কাস্টমার SPG-তে পেমেন্ট করে
  │
  ├──► POST /api/payment/spg/ipn       (SPG সার্ভার → আমাদের সার্ভার)
  │       → IPNCheck → সফল হলে Payment PAID, Order CONFIRMED
  │
  └──► POST /api/payment/spg/return    (কাস্টমারের ব্রাউজার; Mode, Token সহ)
          Mode = success → TransactionVerificationWithToken → /order/success/[orderNumber]
          অন্য Mode     → Payment FAILED → /checkout?payment=failed
```

return ও IPN একই `confirmPayment()` ডাকবে — যেটি আগে আসে সেটি PAID করবে, পরেরটি কিছু করবে না।

## ১. CreatePaymentRequest

```json
{
  "InvoiceNo": "ORD-261203-4821",
  "InvoiceDate": "2026-12-03",
  "RequestTotalAmount": 1380.00,
  "CustomerName": "রহিম উদ্দিন",
  "CustomerContactNo": "01711111111",
  "Email": "rahim@example.com",
  "ResponseUrl": "https://shop.example.com/api/payment/spg/return",
  "AllowDuplicateInvoiceNoDate": "N",
  "CreditInformations": [
    {
      "SerialNo": 1,
      "CrAccountOrChallanNo": "<SPG_CREDIT_ACCOUNT_NO>",
      "CrAmount": 1380.00,
      "TranMode": "TRN",
      "Onbehalf": "Demo Shop"
    }
  ]
}
```

| ফিল্ড | নিয়ম | আমাদের মান |
| --- | --- | --- |
| `InvoiceNo` | ≤ ৫০ অক্ষর, unique | পেমেন্ট চেষ্টার unique ID (`orderNumber` + চেষ্টা নম্বর, যেমন `ORD-261203-4821-1`) |
| `InvoiceDate` | `YYYY-MM-DD` | আজকের তারিখ (Asia/Dhaka) |
| `RequestTotalAmount` | দশমিক | `order.total` |
| `CustomerName` | ≤ ১২০ অক্ষর | অর্ডার থেকে |
| `CustomerContactNo` | ৮–১৫ ডিজিট | `01XXXXXXXXX` |
| `Email` | বৈধ ইমেইল | না থাকলে দোকানের ডিফল্ট ইমেইল |
| `ResponseUrl` | URL | `${SITE_URL}/api/payment/spg/return` |
| `AllowDuplicateInvoiceNoDate` | `Y` / `N` | `N` — একই ইনভয়েস দুবার নয় |
| `CreditInformations[]` | `CrAmount`-এর যোগফল = `RequestTotalAmount` | একটি লাইন: পুরো টাকা মার্চেন্ট অ্যাকাউন্টে |
| `TranMode` | `TRN` (অ্যাকাউন্টে জমা), `CHL` / `ACHL` (সরকারি চালান) | `TRN` |
| `CrAccountOrChallanNo` | ১৩–২৬ অক্ষর | `SPG_CREDIT_ACCOUNT_NO` |
| `Onbehalf` | ≤ ১২০ অক্ষর | দোকানের নাম |

একাধিক অ্যাকাউন্টে টাকা ভাগ করা যায় (`SerialNo` 1, 2, …) — যেমন মার্কেটপ্লেস বা কমিশন; আমাদের এখন দরকার নেই।

উত্তর: `Status === 200` হলে `RedirectToGateway`-এ রিডাইরেক্ট করুন। অন্যথায় `Message` লগ করে কাস্টমারকে বার্তা দিন। (উত্তরে সেশন/ট্রানজ্যাকশন ID থাকলে `Payment`-এ রাখুন — অফিসিয়াল ডক দেখে যাচাই করুন।)

## ২. রিটার্ন ও যাচাই

SPG কাস্টমারকে `ResponseUrl`-এ **POST** করে পাঠায়; বডিতে অন্তত `Mode` ও `Token` থাকে।

- `Mode === "success"` হলে → `TransactionVerificationWithToken` কল করুন:
  ```json
  { "Token": "<রিটার্নে পাওয়া Token>" }
  ```
- উত্তরে যা মেলাতে হবে (ফিল্ডের সঠিক নাম অফিসিয়াল ডক থেকে যাচাই করুন):

| যাচাই | শর্ত |
| --- | --- |
| স্ট্যাটাস | সফল (যেমন `Status` 200 / transaction status সফল) |
| ইনভয়েস | আমাদের `Payment.tranId` (= `InvoiceNo`)-এর সাথে মিল |
| পরিমাণ | `order.total`-এর সাথে মিল (Decimal তুলনা) |

সব মিললে **এক ট্রানজ্যাকশনে**: `Payment.status = PAID`, ব্যাংকের ট্রানজ্যাকশন ID → `valId`, পুরো উত্তর → `rawResponse` → `Order.paymentStatus = PAID`, `status = CONFIRMED` → কনফার্মেশন SMS।
না মিললে বা `Mode` সফল না হলে: Payment FAILED, `rawResponse` সংরক্ষণ, লগ।

## ৩. IPN

SPG সার্ভার পেমেন্টের ফলাফল আমাদের IPN URL-এ POST করে (বডিতে `Token` সহ)।
আমরা পুরো বডি হুবহু `IPNCheck`-এ POST করে যাচাই করি; সফল হলে `confirmPayment()`। উত্তরে 200 OK।
IPN URL ব্যাংককে অনবোর্ডিংয়ের সময় জানাতে হবে।

## ৪. রুট

| রুট | কে ডাকে | করণীয় | উত্তর |
| --- | --- | --- | --- |
| `POST /api/payment/spg/return` | ব্রাউজার | `Mode` দেখে যাচাই | 303 → `/order/success/[orderNumber]` বা `/checkout?payment=failed` |
| `POST /api/payment/spg/ipn` | SPG সার্ভার | `IPNCheck` → `confirmPayment()` | 200 |

- বাইরের সাইট থেকে আসা POST — **Route Handler** (`route.ts`), Server Action নয়।
- `proxy.ts`-এর matcher-এ যোগ করবেন না।
- POST থেকে পেজে পাঠাতে **303** রিডাইরেক্ট।

## ৫. ডাটাবেসে যা বদলাতে হবে (ফেজ ৩)

- `PaymentMethod` enum-এ `SONALI_SPG` যোগ → migration `add-sonali-spg`।
- `checkoutSchema`-এর `paymentMethod`-এ `"SONALI_SPG"`।
- সাইট সেটিংস `payment`-এ `spgEnabled`।

## ৬. ফাইল কাঠামো

```
src/lib/payment/spg.ts               createPaymentRequest(), verifyWithToken(), checkIpn() — শুধু HTTP কল
src/lib/payment/confirm-payment.ts   confirmPayment() — যাচাই + DB আপডেট (সব গেটওয়ের জন্য এক)
src/app/api/payment/spg/return/route.ts
src/app/api/payment/spg/ipn/route.ts
```

## ৭. UAT টেস্ট

লোকালে IPN পেতে পাবলিক URL লাগবে (`cloudflared tunnel --url http://localhost:3000`) — এবং সেই URL ব্যাংকের UAT-এ নিবন্ধিত হতে হতে পারে; না হলে demo.aminsdev.com-এ টেস্ট করুন।

- [ ] সফল পেমেন্ট → অর্ডার CONFIRMED, PAID, টাকা মার্চেন্ট অ্যাকাউন্টে (ব্যাংক স্টেটমেন্টে)
- [ ] ব্যর্থ/বাতিল → FAILED, চেকআউটে বার্তা, আবার চেষ্টা (নতুন `InvoiceNo`)
- [ ] রিটার্নের আগে ব্রাউজার বন্ধ → শুধু IPN দিয়ে PAID
- [ ] রিটার্ন ও IPN দুটোই এলে একবারই প্রসেস (SMS একবার)
- [ ] জাল রিটার্ন POST (`Mode=success`, ভুয়া Token) → PAID হয় না
- [ ] ৩০ মিনিট UNPAID → CANCELLED, স্টক ফেরত

## ৮. লাইভে যাওয়ার চেকলিস্ট

- [ ] অফিসিয়াল API ডক পাওয়া গেছে এবং এই ফাইলের "যাচাই করুন" অংশ মিলানো হয়েছে
- [ ] লাইভ `SPG_BASE_URL`, `SPG_TOKEN`, `SPG_CREDIT_ACCOUNT_NO`; `SPG_IS_LIVE=true`
- [ ] ব্যাংকে লাইভ রিটার্ন ও IPN URL নিবন্ধিত
- [ ] সাইটে HTTPS
- [ ] ছোট অঙ্কে একটি আসল পেমেন্ট → মার্চেন্ট অ্যাকাউন্টে জমা নিশ্চিত

## SSLCommerz নাকি SPG?

| | SSLCommerz | SPG |
| --- | --- | --- |
| পাবলিক ডক ও sandbox | আছে | নেই (ব্যাংক দেয়) |
| টাকা জমা | যেকোনো ব্যাংক অ্যাকাউন্ট | সোনালী ব্যাংক অ্যাকাউন্ট |
| উপযুক্ত | সাধারণ ই-কমার্স | সরকারি/প্রাতিষ্ঠানিক ক্লায়েন্ট, সোনালী ব্যাংকের গ্রাহক |

দুটোই একই `confirmPayment()` কাঠামোতে চলবে — ক্লায়েন্ট অনুযায়ী সেটিংস থেকে চালু/বন্ধ। SSLCommerz গাইড: `docs/sslcommerz.md`।
