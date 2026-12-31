# 02 — ডাটাবেস ডিজাইন

সোর্স অফ ট্রুথ: `prisma/schema.prisma`। এই ডক শুধু ব্যাখ্যা ও নিয়ম — স্কিমা বদলালে দুটোই আপডেট করুন।

- ডাটাবেস: PostgreSQL 16 (লোকাল: Docker, পোর্ট 5433)
- ORM: Prisma 7.10 (`@prisma/adapter-pg`)
- ID: `cuid()` স্ট্রিং
- টাকা: `Decimal(10, 2)` — কখনো `Float` নয়

## মডেলের সম্পর্ক

```
User ─┬─< Address
      ├─< Order ─┬─< OrderItem >── ProductVariant
      │          ├─< Payment
      │          └── Coupon
      ├─< Review >── Product
      ├─< WishlistItem >── Product
      ├── Cart ─< CartItem >── ProductVariant
      └─< Account / Session   (Auth.js — ভবিষ্যতের OAuth-এর জন্য)

Category ─< Category (parent/children)
Category ─< Product >── Brand
Product ─< ProductVariant
Product ─< ProductImage
Setting   (key → JSON)
```

`─<` = এক-থেকে-অনেক, `──` = এক-থেকে-এক বা ঐচ্ছিক।

## মডেল

### User
| ফিল্ড | টাইপ | নোট |
| --- | --- | --- |
| email | String? unique | lowercase-এ রাখা হয় |
| phone | String? unique | `01XXXXXXXXX`; লগইনের মূল পরিচয় |
| passwordHash | String? | bcrypt (cost 10) |
| role | Role | CUSTOMER (ডিফল্ট), STAFF, MANAGER, ADMIN |
| isBlocked | Boolean | true হলে লগইন ও সেশন দুটোই বন্ধ |

রেজিস্ট্রেশনে সবসময় CUSTOMER। স্টাফ রোল শুধু অ্যাডমিন দেবে (AD-10)।

### Address
বিভাগ → জেলা → উপজেলা + পূর্ণ ঠিকানা। `isDefault` প্রতি ইউজারে একটি।

### Category
নেস্টেড (`parentId`)। `nameBn` বাংলা নাম, `slug` URL-এর জন্য unique। `sortOrder` দিয়ে মেনুর ক্রম।

### Product / ProductVariant / ProductImage
- `basePrice` আসল দাম, `salePrice` থাকলে সেটিই বিক্রয়মূল্য।
- **স্টক থাকে ভ্যারিয়েন্টে**, পণ্যে নয়। সাইজ/কালার না থাকা পণ্যেও অন্তত একটি ভ্যারিয়েন্ট থাকবে।
- `ProductVariant.price` null হলে পণ্যের দাম প্রযোজ্য।
- `sku` ভ্যারিয়েন্টে unique।
- ইনডেক্স: `[categoryId, isActive]` — ক্যাটাগরি পেজের কুয়েরির জন্য।

### Cart / CartItem
- গেস্ট: `sessionId` (কুকি), লগইন: `userId`। লগইনের পর গেস্ট কার্ট ইউজার কার্টে মার্জ হবে।
- `[cartId, variantId]` unique — একই ভ্যারিয়েন্ট দুবার যোগ হলে quantity বাড়ে।

### Order / OrderItem
- `orderNumber`: `ORD-YYMMDD-XXXX` (`generateOrderNumber()`)।
- `userId` ঐচ্ছিক — গেস্ট অর্ডারও হয়; কাস্টমারের তথ্য অর্ডারেই রাখা (`customerName`, `customerPhone`, `shippingAddress` JSON)।
- `OrderItem`-এ `productName`, `variantInfo`, `unitPrice` **স্ন্যাপশট** — পণ্য পরে বদলালে বা মুছলেও পুরোনো অর্ডার ঠিক থাকে (`variantId` তখন null)।
- `total = subtotal + deliveryCharge − discount` — সার্ভারে হিসাব।
- ইনডেক্স: `[status, createdAt]` (অ্যাডমিন তালিকা), `[customerPhone]` (ট্র্যাকিং ও ফ্রড চেক)।

**অর্ডার স্ট্যাটাসের ধারা**

```
PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED
   │          │            │           └──→ RETURNED
   └──────────┴────────────┴──→ CANCELLED
```

CANCELLED বা RETURNED হলে ভ্যারিয়েন্টের স্টক ফেরত যোগ হবে।

### Payment
প্রতিটি পেমেন্ট চেষ্টা আলাদা রেকর্ড। `tranId` unique (আমাদের তৈরি; SSLCommerz-এ `tran_id`, SPG-তে `InvoiceNo`), `valId` গেটওয়ের দেওয়া যাচাই/ট্রানজ্যাকশন ID। `rawResponse`-এ গেটওয়ের পুরো উত্তর (ডিবাগের জন্য)। বিস্তারিত: `docs/sslcommerz.md`, `docs/spg.md`।

> ফেজ ৩-এ `PaymentMethod` enum-এ `SONALI_SPG` যোগ হবে (migration `add-sonali-spg`)।

### Coupon
`type`: PERCENT বা FIXED। `minOrder`, `maxUses`, `usedCount`, `expiresAt`। অর্ডার সফল হলে `usedCount` বাড়ে (একই ট্রানজ্যাকশনে)।

### Product.specs
কাস্টমার যা জানতে চায় (কাপড়, ঝুল, ম্যাটেরিয়াল, মেয়াদ…) — `[{ "label": "কাপড়", "value": "সুতি" }]`, সর্বোচ্চ ২০টি। ফিল্টারে লাগে এমন জিনিস (সাইজ, কালার) এখানে নয়, ভ্যারিয়েন্টে।

### Setting (white-label)
| key | value (JSON) উদাহরণ |
| --- | --- |
| `site` | `{ name, phone, primaryColor, logo }` |
| `delivery` | `{ insideDhaka: 70, subDhaka: 100, outsideDhaka: 130 }` — ঢাকা / আশেপাশে / বাইরে |
| `payment` | `{ codEnabled, sslcommerzEnabled }` (কী থাকবে env-এ) |
| `sms` | `{ enabled, provider, templates }` |

গোপন কী (পাসওয়ার্ড, API key) **env-এ** থাকবে, Setting টেবিলে নয়।

## পরিকল্পিত স্কিমা পরিবর্তন (অর্ডার অপারেশন — ফেজ ৩/৪)

| পরিবর্তন | কারণ | PRD |
| --- | --- | --- |
| `OrderStatus`-এ `ON_HOLD` | হোল্ড অর্ডার | OP-03 |
| `OrderStatus`-এ `RETURN_PENDING` (কুরিয়ার ফেরত পাঠাচ্ছে) ও `RETURNED` (দোকানে বুঝে পাওয়া) আলাদা | রিটার্ন রিসিভ | OP-07 |
| `enum OrderSource { WEBSITE FACEBOOK MESSENGER WHATSAPP PHONE INSTAGRAM TIKTOK OTHER }` + `Order.source` | উৎসভিত্তিক রিপোর্ট | OP-02 |
| `Order.createdById` (স্টাফ) | ম্যানুয়াল অর্ডার কে তুলেছে | OP-01 |
| `OrderItem.discount` | লাইনভিত্তিক ছাড় | OP-01 |
| `model OrderNote { orderId, authorId, type (STAFF/SALE), body, createdAt }` | দুই ধরনের নোট | OP-05 |
| `model OrderActivity { orderId, actorId?, action, data Json, createdAt }` | অ্যাক্টিভিটি লগ | OP-06 |
| `model CourierShipment { orderId, courier, consignmentId, trackingCode, status, codAmount, deliveryFee, paidAmount, paidAt }` | পার্সেল ও সেটেলমেন্ট | OP-08, OP-09 |
| `model CourierEvent { shipmentId, status, raw Json, occurredAt }` | webhook টাইমলাইন | OP-08 |
| `model StockMovement { variantId, type (PURCHASE/SALE/RETURN/ADJUST), quantity, refOrderId?, note, createdById, createdAt }` | স্টক রিপোর্ট ও অডিট | RP-04 |
| `ProductVariant.costPrice Decimal?` | লাভ হিসাব | RP-05 |
| `model FraudCheckCache { phone, courier, total, delivered, returned, checkedAt }` | কুরিয়ার API-তে বারবার কল না করা | OP-10 |
| `OrderStatus`-এ `PACKING`, `PRE_COURIER`, `PARTIAL`, `EXCHANGE`; `Order.isIncomplete` বা আলাদা `IncompleteCheckout` মডেল | স্ট্যাটাস ট্যাব, অ্যাবান্ডনড চেকআউট | OP-13, OP-16 |
| ~~`Order.paidAmount`, `Order.dueAmount`~~ → `advancePaid` + `Payment`-এ হাতে যোগ ✅ (`payments_manual`) | আংশিক/অগ্রিম পেমেন্ট | OP-15 |
| `model Complaint { orderId?, customerId, subject, status, assignedToId }` | কমপ্লেইন | OP-21 |
| ফেজ ৭: `Channel`, `Conversation`, `Message` মডেল | ওমনিচ্যানেল ইনবক্স | AI-01 |
| ফেজ ৬/৮: `Account` (ক্যাশ/ব্যাংক/MFS), `Transaction`, `Expense`, `ExpenseCategory` | হিসাব ও P&L | BM-01–BM-04 |
| ফেজ ৬/৮: `Supplier`, `Purchase`, `PurchaseItem` | ক্রয় | BM-05 |
| ফেজ ৮: `Warehouse` + `StockLevel { variantId, warehouseId, qty }` (তখন `ProductVariant.stock` সরানো) | মাল্টি-ওয়্যারহাউস | BM-06 |
| ফেজ ৮: `Employee`, `Department`, `Attendance { selfieUrl, lat, lng, status }`, `OfficeLocation { lat, lng, radiusM }`, `Payroll` | HRM | BM-10, BM-11 |

> নোট: Auth.js-এর `Account` টেবিলের সাথে নামের সংঘর্ষ এড়াতে হিসাবের মডেলের নাম হবে `LedgerAccount`।

এগুলো একসাথে নয় — যে টাস্কে লাগবে সেই টাস্কের migration-এ যোগ হবে।

## নিয়ম

1. স্কিমা বদল: `schema.prisma` এডিট → `npm run db:migrate -- --name <বর্ণনা>` → migration ফাইল commit।
2. প্রোডাকশনে শুধু `prisma migrate deploy` (CI করে) — `db push` বা `migrate reset` কখনো নয়।
3. স্টক কমানো/বাড়ানো ও অর্ডার তৈরি একই `prisma.$transaction`-এ।
4. ফিল্ড মুছতে হলে আগে কোড থেকে ব্যবহার সরান, পরের রিলিজে কলাম মুছুন।
5. seed (`prisma/seed.ts`) সবসময় `upsert` — বারবার চালালেও ডুপ্লিকেট হবে না।

## Migration ইতিহাস

| নাম | কী |
| --- | --- |
| `0001_init` | প্রাথমিক স্কিমা (১৫টি মডেল, ৫টি enum) |
| `20261202213159_product_specs` | `Product.specs` (JSON: `[{label, value}]`) — পণ্যের বৈশিষ্ট্য |
| `20261202211302_product_min_price_stock` | `Product.minPrice`, `Product.totalStock` (ডিনরমালাইজড, `saveProduct` হিসাব করে) + ইনডেক্স; পুরোনো পণ্যের মান backfill |


### ফেজ ৩-এর migration — `20261202215235_order_zone_source_hold`

- নতুন enum `DeliveryZone` (INSIDE_DHAKA / SUB_DHAKA / OUTSIDE_DHAKA) ও `OrderSource` (WEBSITE, FACEBOOK, MESSENGER, WHATSAPP, PHONE, INSTAGRAM, TIKTOK, OTHER)
- `OrderStatus`-এ `ON_HOLD` (কাস্টমার পরে নেবে / টাকার অপেক্ষা)
- `Order`-এ `source` (ডিফল্ট WEBSITE) ও `deliveryZone` — রিপোর্ট ও কুরিয়ার চার্জ মেলানোর জন্য
- `Order.shippingAddress` JSON এখন: `{ division, district, districtEn, area, address }`

### ফেজ ৪-এর migration — `20261204143547_order_ops`

- `Order.advancePaid` — বিকাশ/নগদে আগে পাওয়া টাকা; কুরিয়ারে আদায় = `total − advancePaid`
- `Order.createdById` → `User` (relation `OrderCreatedBy`) — হাতে তোলা অর্ডার কে তুলেছেন
- নতুন `OrderActivity` (`CREATED` / `STATUS_CHANGED` / `NOTE`) — অর্ডারের ইতিহাস ও মালিকের নিজের নোট; কাস্টমার কখনো দেখেন না
- `User.orders` relation-এর নাম এখন `OrderCustomer` (ডাটাবেসে কোনো বদল নেই)

### ফেজ ৪-এর migration — `20261204151920_customers_edit`

- নতুন `BlockedPhone` (ফোন, কারণ, কে ব্লক করেছেন) — ব্লক নম্বরে ওয়েবসাইট অর্ডার বন্ধ
- `OrderActivityKind`-এ `EDITED` — অর্ডার এডিটের ইতিহাস
- তথ্য পেজ `Setting` টেবিলে `page:<slug>` কী-তে (`{ title, body }`); না থাকলে কোডের ডিফল্ট লেখা

### ফেজ ৪-এর migration — `20261204153147_returns_incomplete`

- `OrderStatus`-এ `RETURN_PENDING` (কুরিয়ার ফেরত দিচ্ছে, পার্সেল এখনো হাতে আসেনি) — `RETURNED` হয় রিসিভের পর
- নতুন `IncompleteCheckout` (কার্ট কুকি ধরে একটি; ফোন, নাম, ঠিকানা, পণ্যের স্ন্যাপশট) — অর্ডার হলে মুছে যায়

### ফেজ ৪-এর migration — `20261204163829_integrations`

- `Order`-এ `courierConsignmentId`, `courierStatus`, `courierUpdatedAt` — কুরিয়ারের নিজের আইডি ও শেষ অবস্থা
- নতুন `CourierEvent` (প্রতিটি কুরিয়ার আপডেট — অর্ডার পেজের টাইমলাইন), `SmsLog` (পাঠানো সব SMS, প্রোভাইডার না থাকলে `LOGGED`), `FraudCheck` (ফোন নম্বরের কুরিয়ার স্কোর, ২৪ ঘণ্টা ক্যাশ), `PasswordResetOtp` (কোডের হ্যাশ, মেয়াদ, ভুলের সংখ্যা)
- কুরিয়ার/SMS-এর চাবি `Setting` টেবিলে `integrations` কী-তে; secret গুলো `AUTH_SECRET` থেকে বানানো চাবিতে AES-256-GCM এনক্রিপ্ট (`src/lib/secrets.ts`) — `AUTH_SECRET` বদলালে চাবি আবার বসাতে হবে

### ফেজ ৪-এর migration — `20261204165841_payments_manual`

- `PaymentMethod`-এ `NAGAD`, `ROCKET`, `CASH`, `BANK_TRANSFER`
- `Payment`-এ `note`, `createdById` (হাতে যোগ করলে কে করেছেন) ও `orderId` ইনডেক্স; TrxID না থাকলে `tranId` = `manual-<uuid>`
- পেমেন্ট যোগ করলে `Order.advancePaid` বাড়ে — আলাদা `paidAmount`/`dueAmount` কলাম লাগেনি (বাকি = `total − advancePaid`)

### migration — `20261227124042_address_book`

- `Address.dhakaArea` (city | outskirts — ঢাকা জেলায় ডেলিভারি চার্জের জন্য), `Address(userId)` ইনডেক্স

### migration — `20261227125557_user_control`

- `User.sessionKey` — এলোমেলো লেখা, টোকেনে থাকে; DB-রটার সাথে না মিললে লগইন বাতিল। বদলায়: পাসওয়ার্ড/নম্বর বদল, রিসেট, লগইন বন্ধ, সব ডিভাইস থেকে লগআউট। খালি থাকলে পুরনো টোকেন চলে, তাই ডিপ্লয়ে কেউ লগআউট হয় না
- `User.lastLoginAt`, `User.passwordChangedAt`, `User.anonymizedAt` (“বন্ধ ও তথ্য মুছুন” — নাম/ইমেইল/মোবাইল/পাসওয়ার্ড মোছে, অর্ডার থাকে)
- `PasswordResetOtp.purpose` (reset | phone), `target` (নতুন নম্বর)
- নতুন `UserAudit` — কে, কার, কী বদলেছেন (পাসওয়ার্ড কখনো লেখা হয় না)

### migration — `20261227132304_marketing_recovery`
- `IncompleteCheckout`: `status` (NEW/CALLED/NO_ANSWER/CONVERTED/NOT_INTERESTED), `note`, `handledById`, `handledAt`, `convertedOrderId`, `source` (checkout/cart), `userId`, `smsSentAt`, `restoreToken` (unique); index `phone`, `status`। অর্ডার হলে মোছা হয় না, CONVERTED হয়
- `Order`: `utmSource`, `utmMedium`, `utmCampaign` (index), `tracking` Json (fbp, fbc, ttp, ttclid, gclid, gaCid, ip, ua, landing, url)
- নতুন `MarketingEventLog` (platform, event, eventId, status, response, orderId; unique platform+event+eventId) — একই ইভেন্ট দুবার যায় না, ৬০ দিনে মোছে
- `Setting` key `marketing` (টোকেন এনক্রিপ্ট), `cron` (ক্রনের চাবি, নিজে তৈরি)

### migration — `20261227170000_variable_products`
- `Product.type` (SIMPLE/VARIABLE), `Product.maxPrice` (কার্ডে দামের রেঞ্জ)
- `ProductVariant`: `label` (দেখানোর লেখা "লাল, সাইজ XL, সুতি"), `salePrice`, `costPrice`, `barcode`, `lowStockAt`, `weight` (গ্রাম), `image`, `isActive`, `position`; `size`/`color` এখন "সাইজ"/"কালার" অ্যাট্রিবিউট থেকে নিজে ভরে
- নতুন `Attribute` (name, slug, kind TEXT/COLOR/IMAGE, position), `AttributeValue` (value, hex, image, position; unique attributeId+value), `ProductAttribute` (পণ্যে কোন অ্যাট্রিবিউট কোন ক্রমে), `VariantOption` (ভ্যারিয়েন্ট × অ্যাট্রিবিউট → মান)
- ডাটা রূপান্তর: আগের সাইজ/কালার → `attr_size`/`attr_color`, পরিচিত রঙের নামে hex, একটাই ভ্যারিয়েন্ট ও সাইজ/কালার নেই → SIMPLE। seed-এর পরে একই নিয়ম `prisma/variant-sync.ts`
- দামের নিয়ম (`unitPrice`): ভ্যারিয়েন্টের সেল দাম → ভ্যারিয়েন্টের দাম → পণ্যের সেল প্রাইস → পণ্যের দাম; বন্ধ ভ্যারিয়েন্ট বিক্রি হয় না, মোট স্টকে গোনা হয় না

### migration — `20261227180000_stock_ledger`
- নতুন `StockMovement` (স্টকের খাতা): variantId, productId, sku/label স্ন্যাপশট, change, before, after, reason (SALE, CANCEL, RETURN, ORDER_EDIT, PRODUCT_EDIT, INITIAL, PURCHASE, ADJUST, DAMAGE, LOSS, COUNT), note, orderId, refId, userId — শুধু যোগ হয়, বদলায় না
- `OrderItem.unitCost` — বিক্রির মুহূর্তের কেনা দাম (`linkOrderStock`)
- চালুর সময় প্রতিটি ভ্যারিয়েন্টে একটা "শুরুর স্টক" লাইন
- স্টক বদলের সব পথ (`takeStock`, `returnStock`, পণ্যের ফর্ম, গণনা) খাতায় লেখে

### migration — `20261227190000_purchases`
- `Supplier` (name, phone, address, note, isActive)
- `Purchase` (number `PO-YYMMDD-XXXX`, supplierId, status DRAFT/ORDERED/PARTIAL/RECEIVED/CANCELLED, expectedAt, orderedAt, receivedAt, subtotal, extraCost, discount, total, note), `PurchaseItem` (variantId, title/label/sku স্ন্যাপশট, quantity, received, unitCost)
- `SupplierPayment` (supplierId, purchaseId?, amount, method CASH/BKASH/NAGAD/BANK/OTHER, paidAt, note)
- মাল এলে: স্টক বাড়ে, `costPrice` = গড় (weighted average) — নতুন মালের দাম ভাড়া যোগ ও ছাড় বাদ দিয়ে (landed cost); খাতায় PURCHASE, refId = ক্রয়
- বাকি = ORDERED/PARTIAL/RECEIVED ক্রয়ের মোট − পরিশোধ; আংশিক ক্রয় "বন্ধ" করলে মোট = এসে পৌঁছানো মালের দাম
- নতুন অনুমতি: `purchases:manage`, `inventory:manage` (ম্যানেজার, অ্যাডমিন)

### migration — `20261227200000_customer_returns`
- `OrderReturn` (number `RT-YYMMDD-XXXX`, orderId, type RETURN/EXCHANGE, status REQUESTED/RECEIVED/CLOSED/CANCELLED, reason SIZE/DAMAGED/WRONG_ITEM/NOT_AS_DESCRIBED/CHANGED_MIND/OTHER, note, shippingCost, refundAmount, refundMethod, refundedAt, exchangeOrderId, receivedAt, createdById)
- `OrderReturnItem` (orderItemId, variantId, title/label স্ন্যাপশট, quantity, unitPrice, condition RESELLABLE/DAMAGED)
- `Order.returnCharge` — কুরিয়ার ফেরতের চার্জ (রিসিভের সময় লেখা)
- শুধু DELIVERED অর্ডারে; একই লাইন অর্ডারের পরিমাণের বেশি ফেরত নয় (বাতিলগুলো বাদে গুনে)
- হাতে এলে ভালোগুলো স্টকে (খাতায় RETURN, refId = ফেরত, নোটে RT নম্বর), নষ্টগুলো ওঠে না
- বদল: নতুন অর্ডার `?exchange=` দিয়ে তুললে `exchangeOrderId` বসে; পণ্য হাতে আসা + নতুন অর্ডার দুটো হলে CLOSED। ফেরত: টাকা ফেরত (একবার, অর্ডারের মোটের বেশি নয়) + হাতে আসা হলে CLOSED


### migration — `20261228010000_expenses`
- `Expense` (date `@db.Date`, category ADS/RENT/SALARY/PACKAGING/COURIER/UTILITY/OTHER, amount, note, campaign — বিজ্ঞাপনে utm_campaign-এর সাথে মেলে, receipt ছবি, recurringId + period "YYYY-MM" ইউনিক)
- `RecurringExpense` (category, amount, note, dayOfMonth ১–২৮, startMonth, isActive) — খরচের পাতা, লাভ-ক্ষতি আর ক্রন খুললে দিন পেরোনো মাসেরটা বসে (বড়জোর ১২ মাস পেছনে, দুবার নয়)
- `Order.deliveredAt`, `Order.returnedAt` — অবস্থা বদলের সময় বসে; পুরনো অর্ডারে ইতিহাস থেকে (না পেলে updatedAt)
- নতুন অনুমতি: `expenses:manage`, `reports:profit` (ম্যানেজার, অ্যাডমিন)
- লাভ-ক্ষতি (`lib/profit.ts`): বিক্রি = মাসে ডেলিভারি হওয়া অর্ডারের মোট; − টাকা ফেরত − কেনা দাম (OrderItem.unitCost) + ফেরত এসে স্টকে ওঠা মালের কেনা দাম = মোট লাভ; − কুরিয়ার ফেরত চার্জ − কাস্টমারের ফেরত আনার খরচ − নষ্ট/হারানো মাল (এখনকার কেনা দামে) − খরচ = নিট লাভ

### migration — `20261228020000_admin_alerts`
- `AdminAlert` (kind: NEW_ORDER, ONLINE_PAYMENT, LOW_STOCK, OUT_OF_STOCK, COURIER_RETURN, STUCK_SHIPPED, INCOMPLETE, SUPPLIER_DUE, PURCHASE_DUE; title, body, href, permission — কারা দেখবে, refKey ইউনিক — একই ঘটনায় দুবার নয়)
- `User.alertsReadAt` — ঘণ্টা খুললে বসে; এর পরেরগুলো "নতুন"
- `ProductVariant.stockAlert` (০ = না, ১ = কম, ২ = শেষ) — শর্তসহ আপডেটে একবারই জানায়, স্টক বাড়লে ০; চালুর সময় এখনকার অবস্থা বসানো, তাই পুরনো কম স্টকের জন্য একসাথে অনেক নোটিফিকেশন নয়
- সেটিংস `Setting["alerts"]`: কোনগুলো মালিকের SMS-এ, রাতের সারাংশ, কুরিয়ারে আটকের দিন (২–৩০), অসম্পূর্ণের সীমা
- কোথা থেকে আসে: নতুন অর্ডার (`notifyOwnerNewOrder`), অনলাইন পেমেন্ট (`confirmOnlinePayment`), কুরিয়ার ফেরত (`transitionOrder` → RETURN_PENDING), স্টক (চেকআউট/হাতের অর্ডারের পরে আর ক্রন), বাকিগুলো ক্রন (`scanAlerts`); কুরিয়ারে আটকে — দিনে একটা (কতগুলো), অসম্পূর্ণ — দিনে একটা, সাপ্লায়ারের বাকি — সপ্তাহে একটা, রাতের সারাংশ — রাত ৯টার পরে দিনে একবার (SmsLog `DAILY_SUMMARY`)

### migration — `20261228030000_email_log`
- `EmailLog` (to, subject — ৬ অঙ্কের কোড `******` করে, purpose: OTP_RESET / OTP_EMAIL / SECURITY / TEST, status SENT/FAILED/LOGGED, response)
- SMTP সেটিংস `Setting["integrations"].email` (host, port, secure, user, password — এনক্রিপ্ট, fromEmail, fromName); `.env` এ `SMTP_*` দিলে সেটিংস খালি থাকলে সেগুলো
- `PasswordResetOtp` আগের টেবিলই: purpose `reset` (target = `email:<ইমেইল>` হলে ইমেইলের কোড, null হলে SMS), `phone`, নতুন `email` (target = যে ইমেইল যাচাই হচ্ছে)
- `User.emailVerified` — কোড মিললে বসে; SMTP ছাড়া ইমেইল বদলালে null

### migration — `20261228040000_courier_settlement`
- `CourierSettlement` (number `CS-…` ইউনিক, courier, date, reference, expected — বাছাই করা অর্ডারের COD পাওনা, received, deliveryFee, codFee, returnFee, method BANK/BKASH/NAGAD/CASH, note, receipt, createdById)
- `Order.settlementId` (মুছলে null), `Order.settledAt` — কুরিয়ার থেকে টাকা বুঝে পাওয়ার সময়; পাওনা = DELIVERED + settledAt null, টাকা = COD হলে `total − advancePaid` (অনলাইনে দেওয়া অর্ডারে ০)
- `Order.shippedAt` (SHIPPED হলে), `Order.returningAt` (RETURN_PENDING হলে) — `transitionOrder` বসায়; পুরনো অর্ডারে OrderActivity থেকে, না পেলে updatedAt
- চালুর সময় আগের সব DELIVERED অর্ডারে `settledAt = deliveredAt` — পুরনো অর্ডার পাওনায় আসে না
- index `[courierName, status, settlementId]`
- `AlertKind` নতুন: COURIER_DUE, RETURN_NOT_RECEIVED, RETURN_RATE, SETTLEMENT_SHORT; `Setting["alerts"]` নতুন সীমা: courierDueDays (৭), courierDueAmount (৳৫০,০০০, অন্তত ৳১,০০০), returnStuckDays (৭), returnRate (৩০%)
- লাভ-ক্ষতিতে কুরিয়ারের চার্জ = এই মাসে বুঝে নেওয়ার deliveryFee + codFee

### migration — `20261231060000_customer_notifications`
- `CustomerNotification` — কাস্টমারের বেল: kind (ORDER_STATUS, PAYMENT, PRICE_DROP, BACK_IN_STOCK, SECURITY, OFFER), title, body, href, `refKey` (`@@unique([userId, refKey])` — একই ঘটনা দুবার নয়, যেমন `order:<id>:SHIPPED`, `price:<productId>:<দাম>`, `offer:<broadcastId>`), readAt, broadcastId; ৯০ দিনের পুরনো ক্রনে মোছা
- `NotificationBroadcast` — মালিকের পাঠানো অফার: audience (ALL / BUYERS / WISHLIST), productId, sentCount, smsCount; খুলেছেন = নোটিফিকেশনের readAt গুনে
- `PushSubscription` — ফোন/ব্রাউজারের পুশ: endpoint (ইউনিক), p256dh, auth; ৪০৪/৪১০ এলে মোছা
- `User.offersOptOut` — অফার বন্ধ
- `WishlistItem.lastPrice`, `lastInStock` — শেষ দেখা দাম/স্টক; চালুর সময় আগের সব পছন্দে এখনকার মান বসানো (প্রথম দিন একসাথে নোটিফিকেশন যায় না)
- `Setting["customerNotify"]` — মালিক কোন ধরন নিজে থেকে পাঠাবেন; `Setting["push"]` — VAPID চাবি (private এনক্রিপ্ট করা)

### migration — `20261231140000_offers_coupons_flash`
- `CouponType` নতুন: `FREE_DELIVERY` (value ০)
- `Coupon` নতুন: `startsAt`, `maxDiscount` (শুধু শতাংশে), `perCustomer` (একজন কতবার — ফোন বা অ্যাকাউন্ট ধরে), `firstOrderOnly`, `scope` (ALL / INCLUDE / EXCLUDE), `categoryIds[]` (উপ-ক্যাটাগরিসহ ধরে), `productIds[]`, `allowSaleItems` (ডিফল্ট হ্যাঁ), `isPublic` (দোকানে দেখায়), `note`; আগের কুপন আগের মতোই চলে
- `FlashSale` — name, startsAt, endsAt, type (PERCENT/FIXED), value, productIds[], status (SCHEDULED → STARTING → ACTIVE → ENDING → ENDED, বা CANCELLED — শর্তসহ আপডেটে একবারই চালু/বন্ধ), `snapshot` (চালুর আগের পণ্য ও ভ্যারিয়েন্টের সেল দাম — শেষ হলে সেটাই ফেরে), createdById
- `Product.flashSaleId` (সেল মুছলে null), `Product.flashEndsAt` — কার্ড/পণ্যের পাতার কাউন্টডাউন
- `Setting["announcements"]` — স্ক্রলিং অফার বার (enabled, speed, bg, fg, items[]); `Setting["offers"]` — কোড ছাড়া অফার (freeDeliveryMin, tiers[])

### migration — `20261231170000_image_search`
- `Product.imageVec` (`Float[]`, ডিফল্ট খালি) — প্রথম ছবির "ছাপ", ৩৮৪টা সংখ্যা (দৈর্ঘ্য ১)
- `Product.imageVecUrl` — কোন ছবি থেকে বানানো (ছবি বদলালে আবার বানাতে হয়), `Product.imageVecModel` — কোন মডেলে (`dinov2s-q8-v1`; মডেল বদলালে সব আবার)
- `Setting["imageSearch"]` — `{ enabled }` (না থাকলে চালু)
