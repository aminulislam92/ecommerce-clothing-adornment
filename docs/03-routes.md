# 03 — রুট ও এন্ডপয়েন্ট ম্যাপ

**প্রবেশাধিকার:** 🌐 সবার জন্য · 👤 লগইন লাগবে · 🛠️ স্টাফ (STAFF/MANAGER/ADMIN) · 🔑 নির্দিষ্ট permission
**অবস্থা:** ✅ তৈরি · ⏳ বাকি — ফেজ নম্বর `docs/04-tasks.md` অনুযায়ী

## স্টোরফ্রন্ট — `src/app/(shop)/`

| রুট | পেজ | প্রবেশ | ফেজ | অবস্থা |
| --- | --- | --- | --- | --- |
| `/` | হোমপেজ | 🌐 | ২ | ✅ |
| `/products` | পণ্য তালিকা + ফিল্টার (`?brand=&size=&color=&min=&max=&stock=1&sort=&page=`) | 🌐 | ২ | ✅ |
| `/category/[slug]` | ক্যাটাগরির পণ্য (সাব-ক্যাটাগরিসহ), একই ফিল্টার | 🌐 | ২ | ✅ |
| `/product/[slug]` | পণ্যের বিস্তারিত — ছবিতে মাউস রাখলে জুম (সেটিংস: পাশে/ভেতরে/বন্ধ), চাপলে পুরো স্ক্রিনে (সোয়াইপ, পিঞ্চ, ব্যাকে বন্ধ) | 🌐 | ২ | ✅ |
| `/search?q=` | সার্চ ফলাফল (একই ফিল্টার) | 🌐 | ২ | ✅ |
| `/cart` | কার্ট | 🌐 | ৩ | ✅ |
| `/checkout` | চেকআউট (গেস্টও পারবে) | 🌐 | ৩ | ✅ |
| `/order/success/[orderNumber]` | অর্ডার সম্পন্ন | 🌐 | ৩ | ✅ |
| `/track-order` | অর্ডার ট্র্যাক (অর্ডার নম্বর + ফোন) | 🌐 | ৩ | ✅ |
| `/account` | প্রোফাইল | 👤 | ১ | ✅ |
| `/account/orders` | অর্ডার হিস্টোরি | 👤 | ৩ | ✅ (`/account`-এর ভেতরে) |
| `/account/orders/[orderNumber]` | অর্ডারের বিস্তারিত | 👤 | ৩ | ✅ |
| `/account/addresses` | ঠিকানা বই | 👤 | ৩ | ⏳ |
| `/account/wishlist` | উইশলিস্ট | 👤 | ৩ | ⏳ |
| `/page/[slug]` | About, Privacy, Return Policy, Terms | 🌐 | ৪ | ✅ |

## অথেনটিকেশন — `src/app/(auth)/`

| রুট | পেজ | প্রবেশ | অবস্থা |
| --- | --- | --- | --- |
| `/login?callbackUrl=` | লগইন (ইমেইল বা মোবাইল) | 🌐 (লগইন থাকলে → `/account` বা `/admin`) | ✅ |
| `/register` | কাস্টমার রেজিস্ট্রেশন | 🌐 | ✅ |
| `/forgot-password` | পাসওয়ার্ড রিসেট (OTP/ইমেইল) | 🌐 | ⏳ ফেজ ৪ |

## অ্যাডমিন — `src/app/(admin)/admin/`

| রুট | পেজ | permission | ফেজ | অবস্থা |
| --- | --- | --- | --- | --- |
| `/admin` | ড্যাশবোর্ড | `dashboard:view` | ৪ | ✅ |
| `/admin/no-access` | অনুমতি নেই | 🛠️ | ১ | ✅ |
| `/admin/products` | পণ্য তালিকা (`?q=&category=&status=&page=`) | `products:view` | ২ | ✅ |
| `/admin/products/new` | নতুন পণ্য | `products:edit` | ২ | ✅ |
| `/admin/products/[id]` | পণ্য এডিট | `products:edit` | ২ | ✅ |
| `/admin/categories` | ক্যাটাগরি | `products:edit` | ২ | ✅ |
| `/admin/brands` | ব্র্যান্ড | `products:edit` | ২ | ✅ |
| `/admin/orders` | অর্ডার তালিকা (`?status=&q=`) | `orders:view` | ৩ | ✅ |
| `/admin/orders/[id]` | অর্ডারের বিস্তারিত + স্ট্যাটাস | `orders:update` | ৩ | ✅ |
| `/admin/orders/[id]/invoice` | প্রিন্টযোগ্য ইনভয়েস | `orders:view` | ৪ | ✅ |
| `/admin/orders/[id]/edit` | অর্ডার এডিট (কুরিয়ারের আগে) | `orders:update` | ৪ | ✅ |
| `/admin/customers/[phone]` | কাস্টমারের অর্ডার, ব্লক | `customers:view` | ৪ | ✅ |
| `/admin/pages` | পেজ ও নীতি এডিট | `settings:manage` | ৪ | ✅ |
| `/admin/orders/new` | ম্যানুয়াল অর্ডার (ফেসবুক/ফোন) | `orders:update` | ৪ | ✅ |
| `/admin/returns?t=` | কুরিয়ার ফেরত রিসিভ (ফেরত চার্জসহ), কাস্টমারের ফেরত/বদল (`t=customer`), কারণের হিসাব (`t=report`) | `orders:view` | ৪/৮ | ✅ |
| `/admin/returns/new?order=`, `/admin/returns/[id]` | ডেলিভারির পরে ফেরত/বদল তৈরি; হাতে পাওয়া (ভালো/নষ্ট), টাকা ফেরত, বদলের অর্ডার, বাতিল | `orders:update` | ৮ | ✅ |
| `/admin/settings/integrations` | কুরিয়ার (Steadfast, Pathao) ও SMS-এর চাবি, webhook URL, সংযোগ পরীক্ষা | `settings:manage` | ৪ | ✅ |
| `/admin/inbox` | ওমনিচ্যানেল ইনবক্স + AI | `orders:update` | ৭ | ⏳ |
| `/admin/orders/incomplete` | Incomplete (অ্যাবান্ডনড) চেকআউট | `orders:view` | ৪ | ✅ |
| `/admin/labels?ids=…` / `?status=CONFIRMED` (আগের পরিকল্পনা: `/admin/orders/[id]/label`) | কুরিয়ার লেবেল প্রিন্ট | `orders:view` | ৪ | ✅ |
| `/admin/complaints` | কমপ্লেইন | `orders:update` | ৬ | ⏳ |
| `/admin/expenses` | খরচ | `reports:view` | ৬ | ⏳ |
| `/admin/reports/team` | টিম পারফরম্যান্স ও ইউজার অ্যাক্টিভিটি | `reports:view` | ৬ | ⏳ |
| `/admin/finance` | বিজনেস সামারি ও ফাইন্যান্সিয়াল হেলথ (P&L, ক্যাশ-ব্যাংক, পাওনা-দেনা) | `reports:view` | ৮ | ⏳ |
| `/admin/purchases`, `/admin/suppliers` | ক্রয় ও সাপ্লায়ার | `products:edit` | ৮ | ⏳ |
| `/admin/pos` | POS | `orders:update` | ৮ | ⏳ |
| `/admin/hrm/*` | কর্মী, অ্যাটেনডেন্স, পে-রোল | নতুন `hrm:manage` | ৮ | ⏳ |
| `/attendance` | কর্মীর মোবাইল চেক-ইন/আউট (সেলফি + GPS) | 👤 স্টাফ | ৮ | ⏳ |
| `/admin/customers` | কাস্টমার তালিকা | `customers:view` | ৪ | ✅ |
| `/admin/coupons` | কুপন | `coupons:manage` | ৪ | ✅ |
| `/admin/users` | ইউজার তালিকা — ফিল্টার, খোঁজ, নতুন ইউজার (`/admin/staff` এখানে রিডাইরেক্ট) | `users:view` | ৪+ | ✅ |
| `/admin/users/[id]` | ইউজারের বিস্তারিত ও নিয়ন্ত্রণ, ইতিহাস | `users:view` (বদল: `users:manage`) | ৪+ | ✅ |
| `/admin/profile` | নিজের প্রোফাইল, মোবাইল, পাসওয়ার্ড | সব স্টাফ | ৪+ | ✅ |
| `/account/profile` | কাস্টমারের প্রোফাইল, মোবাইল, পাসওয়ার্ড | লগইন | ৪+ | ✅ |
| `/account/addresses`, `/account/wishlist` | ঠিকানা বই, পছন্দের তালিকা | লগইন | ৩ | ✅ |
| `/admin/settings` | সাইট সেটিংস | `settings:manage` | ৪ | ✅ |
| `/admin/reports?tab=sales\|products\|stock\|courier&range=7\|30\|90\|365&by=category\|brand` | রিপোর্ট: বিক্রি, পণ্য (সফলতা %), স্টক, কুরিয়ার/COD | `reports:view` | ৪ | ✅ |

## API রুট — `src/app/api/`

শুধু বাইরের সার্ভিসের কলব্যাক। নিজের ফর্মের জন্য API না বানিয়ে Server Action ব্যবহার করুন।

| মেথড | রুট | কাজ | ফেজ | অবস্থা |
| --- | --- | --- | --- | --- |
| GET/POST | `/api/auth/[...nextauth]` | Auth.js | ১ | ✅ |
| POST | `/api/payment/sslcommerz/success` | পেমেন্ট সফল হলে ব্রাউজার রিডাইরেক্ট | ৩ | ⏳ |
| POST | `/api/payment/sslcommerz/fail` | পেমেন্ট ব্যর্থ | ৩ | ⏳ |
| POST | `/api/payment/sslcommerz/cancel` | কাস্টমার বাতিল করেছে | ৩ | ⏳ |
| POST | `/api/payment/sslcommerz/ipn` | SSLCommerz সার্ভার-টু-সার্ভার নোটিফিকেশন | ৩ | ⏳ |
| POST | `/api/payment/spg/return` | SPG থেকে ব্রাউজার ফেরত (`Mode`, `Token`) | ৩ | ⏳ |
| POST | `/api/payment/spg/ipn` | SPG সার্ভার-টু-সার্ভার নোটিফিকেশন | ৩ | ⏳ |
| POST | `/api/upload` | ছবি আপলোড (`products:edit`) → `{ url }` | ২ | ✅ |
| GET | `/uploads/[...path]?w=` | আপলোড করা ছবি সার্ভ (১ বছর ক্যাশ); `w` = 240/480/800/1200 দিলে ছোট মাপ (`.cache`-এ রাখা) | ২ | ✅ |
| GET | `/api/search?q=` | সার্চ সাজেশন (৬টি) | ২ | ✅ |
| POST | `/api/webhooks/courier/steadfast` | Steadfast স্ট্যাটাস আপডেট — `Authorization: Bearer <টোকেন>` | ৪ | ✅ |
| POST | `/api/webhooks/courier/pathao` | Pathao আপডেট — `X-PATHAO-Signature` যাচাই, 202 + integration secret হেডার | ৪ | ✅ |
| POST | `/api/image-search` | ছবি দিয়ে খোঁজা — multipart `image` (≤ ৫০০ KB) বা JSON `{ vecs }` (ব্রাউজারে বানানো ছাপ); সার্ভারে না চললে `{ fallback: true }`; ১০ মিনিটে ৩০ বার; বন্ধ থাকলে 404 | সবাই | ✅ |
| GET/POST | `/api/webhooks/meta` | Facebook/Instagram/WhatsApp মেসেজ ও কমেন্ট | ৭ | ⏳ |
| GET | `/sitemap.xml`, `/robots.txt` | SEO (`app/sitemap.ts`, `app/robots.ts`) — ডোমেইন অনুরোধ থেকে; ডেমোতে সব বন্ধ | ৫ | ✅ |

`/api/cron?key=…` — ধাপ `flashSales`: সময় হওয়া ফ্ল্যাশ সেল চালু/বন্ধ (পছন্দের তালিকার "দাম কমেছে" নোটিফিকেশনের আগে)। ডেমোতে রাত ৩টার পরে দিনে একবার ডেমো রিসেট; `&demoReset=now` দিলে এখনই (শুধু `DEMO_MODE=true`)।

দোকান: `/account/notifications` — কাস্টমারের নোটিফিকেশন, অফার চালু/বন্ধ, ফোনে পুশ চালু; `/sw.js` — service worker (শুধু পুশ, কোনো ক্যাশ নয়); `/manifest.webmanifest` — ওয়েব অ্যাপ ম্যানিফেস্ট।

পেমেন্ট রুটের বিস্তারিত: SSLCommerz — `docs/sslcommerz.md`, সোনালী SPG — `docs/spg.md`।

## Server Actions — `src/actions/`

| ফাইল | অ্যাকশন | প্রবেশ | অবস্থা |
| --- | --- | --- | --- |
| `auth.ts` | `loginAction`, `registerAction`, `logoutAction` | 🌐 | ✅ |
| `cart.ts` | `addToCart`, `updateCartItem`, `removeCartItem` | 🌐 | ✅ |
| `checkout.ts` | `placeOrder` (দাম সার্ভারে হিসাব, স্টক কমানো ট্রানজ্যাকশনে), `previewCoupon` | 🌐 | ✅ |
| `account.ts` | `updateProfile`, `saveAddress`, `toggleWishlist` | 👤 | ⏳ |
| `admin/products.ts` | `saveProduct`, `setProductFlag`, `deleteProduct` (অর্ডার থাকলে নিষ্ক্রিয়) | `products:edit` | ✅ |
| `admin/categories.ts` | `saveCategory`, `deleteCategory`, `saveBrand`, `deleteBrand` | `products:edit` | ✅ |
| `admin/orders.ts` | `updateOrderStatus`, `addOrderNote`, `receiveReturn` | `orders:update` | ✅ |
| `admin/courier.ts` | `bookCourier`, `bookCourierBulk`, `bulkConfirm`, `refreshCourier`, `checkCourierFraud` | `orders:update` | ✅ |
| `admin/payments.ts` | `addPayment` (`orders:update`), `removePayment` (`settings:manage`) | — | ✅ |
| `admin/integrations.ts` | `saveIntegrationSettings`, `testIntegration`, `sendTestSms` | `settings:manage` | ✅ |
| `admin/incomplete.ts` | অসম্পূর্ণ চেকআউট মোছা | `orders:update` | ✅ |
| `password-reset.ts` | `requestResetCode`, `resetWithCode` | 🌐 | ✅ |
| `admin/customers.ts` | `blockPhone`, `unblockPhone` | `customers:view` | ✅ |
| `admin/order-edit.ts` | `updateOrder` | `orders:update` | ✅ |
| `admin/manual-order.ts` | `createManualOrder`, `lookupCustomer`, `searchOrderProducts` | `orders:update` | ✅ |
| `admin/pages.ts` | `savePage`, `resetPage` | `settings:manage` | ✅ |
| `admin/coupons.ts` | `saveCoupon`, `setCouponActive`, `deleteCoupon` | `coupons:manage` | ✅ |
| `admin/users.ts` | `createUser`, `updateUserInfo`, `changeUserRole`, `resetUserPassword`, `setUserActive`, `logoutEverywhere`, `anonymizeUser` | `users:view` / `users:manage` | ✅ |
| `profile.ts` | `updateProfile`, `changePassword`, `requestPhoneChange`, `confirmPhoneChange` | লগইন | ✅ |
| `account.ts` | `saveAddress`, `deleteAddress`, `setDefaultAddress`, `toggleWishlist` | লগইন | ✅ |
| `admin/settings.ts` | `saveSettings` | `settings:manage` | ✅ |
| `admin/attributes.ts` | `saveAttribute`, `deleteAttribute`, `addAttributeValue`, `updateAttributeValue`, `deleteAttributeValue`, `reorderAttributeValues` | `products:edit` | ✅ |
| `admin/stock.ts` | `saveStockSheet` (কেনা দাম + গোনা স্টক — পার্থক্যটা বসে, খাতায় "গণনা") `products:edit`; `adjustStock` (নষ্ট/হারানো/সমন্বয়), `searchStockVariants` `inventory:manage` | — | ✅ |
| `admin/purchases.ts` | `saveSupplier`, `setSupplierActive`, `searchPurchaseVariants`, `savePurchase`, `receivePurchase`, `closePurchase`, `cancelPurchase`, `addSupplierPayment`, `deleteSupplierPayment` | `purchases:manage` | ✅ |
| `admin/returns.ts` | `createReturn`, `receiveCustomerReturn`, `recordRefund`, `closeReturn`, `cancelReturn` (+ `orders.ts` `receiveReturn` এ কুরিয়ারের ফেরত চার্জ; `manual-order.ts` এ `exchangeFor`) | `orders:update` | ✅ |
| `admin/expenses.ts` | `saveExpense`, `deleteExpense` (নিয়মিতের মাসেরটা শুধু বাদ), `saveRecurring`, `setRecurringActive` | `expenses:manage` | ✅ |
| `profile.ts` (ইমেইল) | `updateProfile` (SMTP থাকলে নতুন ইমেইলে কোড), `requestEmailVerify`, `confirmEmailCode` | লগইন করা | ✅ |
| `admin/integrations.ts` (ইমেইল) | `testIntegration("email")`, `sendTestEmail` | `settings:manage` | ✅ |
| `admin/alerts.ts` | `alertCount`, `openAlerts` (খুললে পড়া), `saveAlertSettingsAction` | স্টাফ / `settings:manage` | ✅ |
| `notifications.ts` (কাস্টমার) | `myNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `setOffersOptOut`, `pushPublicKey`, `savePushSubscription` (শুধু চেনা পুশ সার্ভিস), `removePushSubscription` | লগইন করা কাস্টমার | ✅ |
| `admin/notifications.ts` | `countAudience`, `sendBroadcast` (মিনিটে একবার), `saveCustomerNotifySettingsAction` | `notifications:send` / `settings:manage` | ✅ |
| `admin/image-search.ts` | `setImageSearchAction` (ডেমো অ্যাকাউন্টে নয়), `embedPendingBatch` (সার্ভারে ৮টা করে), `pendingForBrowser`, `saveBrowserVectors` (ছবি তখনো একই কিনা মিলিয়ে) | `settings:manage` | ✅ |
| `admin/offers.ts` | `saveAnnouncementsAction`, `saveAutoOffersAction` (ডেমো অ্যাকাউন্টে সেভ হয় না), `createFlashSale` (একই পণ্য একই সময়ে দুটো সেলে নয়), `cancelFlashSaleAction` | `coupons:manage` | ✅ |
| `checkout.ts` (কুপন) | `previewCoupon(code, phone)`, `checkoutCoupons(phone)` — "আপনার জন্য কুপন"; `placeOrder` দাম/ছাড় সার্ভারে আবার হিসাব (`quoteCheckout`) | সবাই | ✅ |
| `admin/couriers.ts` | `createSettlement` (শর্তসহ আপডেট — দুবার নয়; কম এলে নোটিফিকেশন), `deleteSettlement` | `couriers:manage` | ✅ |
| `admin/marketing.ts` | `saveMarketingSettings`, `sendTestMarketingEvent` | `settings:manage` | ✅ |
| `admin/incomplete.ts` | `updateIncomplete`, `deleteIncomplete` | `orders:update` | ✅ |
| `marketing-events.ts` | `trackServerEvent` (ViewContent/AddToCart/InitiateCheckout; দাম ডাটাবেস থেকে, IP-তে ১০ মিনিটে ১২০) | পাবলিক | ✅ |

প্রতিটি অ্যাডমিন অ্যাকশনের প্রথম লাইন: `await requirePermission("...")`।

## পণ্যের অ্যাট্রিবিউট

| রুট | কাজ |
|---|---|
| `/admin/attributes` | অ্যাট্রিবিউট (সাইজ, কালার, কাপড়…) ও তাদের মান — রঙ/ছবির সোয়াচ, ক্রম; ব্যবহৃত মান মোছা যায় না, নাম বদলালে ভ্যারিয়েন্টের লেখা নিজে হালনাগাদ |

## স্টক

| রুট | কাজ |
|---|---|
| `/admin/products/stock?f=nocost\|low\|out&q=` | সব ভ্যারিয়েন্টের কেনা দাম ও স্টক একসাথে, মার্জিন, স্টকের মোট কেনা মূল্য |
| `/admin/products/[id]` | নিচে স্টকের খাতা (শেষ ৩০ লাইন) |
| দোকানের ফিল্টার | `?size=M&color=Red&<অ্যাট্রিবিউট-স্লাগ>=মান` — সব মান একই ভ্যারিয়েন্টে মিলতে হয়; আসল স্লাগ ছাড়া বাকি প্যারামিটার (fbclid, utm) উপেক্ষা |

## ক্রয় ও সাপ্লায়ার

| রুট | কাজ |
|---|---|
| `/admin/stock?r=&q=` | স্টক সমন্বয় (নষ্ট, হারানো, অন্য — কারণসহ) আর পুরো দোকানের স্টকের খাতা |
| `/admin/purchases?s=` | ক্রয়ের তালিকা (চলমান/খসড়া/সব এসেছে/বাতিল), সাপ্লায়ারদের মোট বাকি |
| `/admin/purchases/new?supplier=` | নতুন ক্রয় — পণ্য খোঁজা, পরিমাণ, কেনা দাম, ভাড়া, ছাড় |
| `/admin/purchases/[id]` | এডিট (মাল আসার আগে), মাল বুঝে নেওয়া (আংশিকও), বাকিটা না এলে বন্ধ, বাতিল, সাপ্লায়ারকে টাকা |
| `/admin/purchases/[id]/print` | ক্রয়ের কাগজ (A4) |
| `/admin/suppliers`, `/admin/suppliers/[id]` | সাপ্লায়ার — মোট কেনা, দেওয়া, বাকি/অগ্রিম; ক্রয় ও পরিশোধের তালিকা |
| `/admin/expenses?month=&edit=` | খরচ — মাস ধরে তালিকা, খাত অনুযায়ী মোট, নতুন/বদল/মুছা, রসিদের ছবি; নিয়মিত খরচ (`expenses:manage`) |
| `/admin/reports?tab=profit&month=&by=` | লাভ-ক্ষতি — আগের মাসের সাথে তুলনা, পণ্য/ক্যাটাগরি অনুযায়ী লাভ ও মার্জিন (`reports:profit`) |
| `/admin/reports/profit-csv?month=` | লাভ-ক্ষতির CSV (Excel-এ বাংলা খোলে) |
| `/admin/reports?tab=stock&view=` | স্টক: সারাংশ (কেনা ও বিক্রি দামে), কম স্টক ও কত আনবেন, শেষ, ৬০ দিন বিক্রি নেই |
| `/forgot-password` | মোবাইল নম্বর বা ইমেইল দিয়ে কোড (SMS বা ইমেইলে), তারপর নতুন পাসওয়ার্ড |
| `/admin/settings/image-search` | ছবি দিয়ে খোঁজা — চালু/বন্ধ, কোথায় চলছে, ছবির ছাপ তৈরি (`settings:manage`) |
| `/admin/offers` | অফার ও ফ্ল্যাশ সেল — স্ক্রলিং অফার বার, কোড ছাড়া অফার (ফ্রি ডেলিভারি/ছাড়ের ধাপ), ফ্ল্যাশ সেল তৈরি/বাতিল (`coupons:manage`) |
| `/admin/coupons` | কুপন — নতুন নিয়ম (শুরু, সর্বোচ্চ ছাড়, ফ্রি ডেলিভারি, একজন কতবার, প্রথম অর্ডার, ক্যাটাগরি/পণ্য, দোকানে দেখানো) আর প্রতিটার হিসাব |
| `/admin/notifications` | কাস্টমার নোটিফিকেশন — অফার পাঠানো (সবাই/যারা কিনেছেন/পণ্য পছন্দে রেখেছেন, সাথে SMS), আগে পাঠানোর তালিকা, নিজে থেকে কোনগুলো যাবে (`notifications:send`) |
| `/admin/couriers?courier=&view=` | কুরিয়ারের হিসাব — প্রতি কুরিয়ারের কার্ড (পথে / পাওনা / ফেরত আসছে / ফেরত এসেছে), তালিকা (view = transit, due, returning, returned), Steadfast ব্যালান্স (`couriers:manage`) |
| `/admin/couriers/settle?courier=` | কুরিয়ারের টাকা বুঝে নেওয়া — অর্ডার বাছাই, চার্জ, পাওয়া টাকা, পার্থক্য |
| `/admin/couriers/settlements`, `/admin/couriers/settlements/[id]` | টাকা বুঝে নেওয়ার খাতা ও বিস্তারিত (বাতিল করা যায়) |
| `/admin/couriers/export?courier=&view=` | তালিকার CSV (অনুমতি ছাড়া 403) |
| `/admin/alerts?kind=` | সব নোটিফিকেশন (শেষ ১০০), ধরন অনুযায়ী; খুললে পড়া হয় (স্টাফ) |
| `/admin/settings/alerts` | নোটিফিকেশন সেটিংস — মালিকের SMS, রাতের সারাংশ, কখন জানাবে (`settings:manage`) |
| `/admin/orders/new?exchange=` | বদলের অর্ডার — আগের অর্ডারের কাস্টমার/ঠিকানা বসানো, সেভ হলে বদলের সাথে যুক্ত |

## মার্কেটিং রুট

| রুট | কাজ |
|---|---|
| `/admin/settings/marketing` | পিক্সেল, CAPI, GA4, TikTok, সোশ্যাল লিংক, ফিড, রিকভারি SMS, ক্রন কমান্ড |
| `/admin/reports?tab=ads` | উৎস/ক্যাম্পেইন অনুযায়ী অর্ডার, বিক্রি, ডেলিভারি, ফেরত |
| `/admin/orders/incomplete?f=open\|converted\|lost` | অসম্পূর্ণ অর্ডার — ফলো-আপ, নোট, উদ্ধার |
| `/cart/restore/[token]` | রিকভারি SMS-এর লিংক — পণ্য কার্টে ফিরিয়ে চেকআউটে |
| `/api/cron?key=…` | cPanel ক্রন (প্রতি ১৫ মিনিট): অনলাইন পেমেন্টের মেয়াদ, ফেলে রাখা কার্ট, রিকভারি SMS, পুরনো খসড়া/লগ মোছা; চাবি `Setting.cron` বা `CRON_SECRET` |
| `/feeds/facebook.xml` | Meta/Google ক্যাটালগ ফিড — প্রতি ভ্যারিয়েন্ট একটা আইটেম |

## `src/proxy.ts`-এর matcher

`/admin/:path*`, `/account/:path*`, `/login`, `/register` — নতুন সুরক্ষিত সেকশন যোগ হলে এখানে ও টেবিলে দুই জায়গাতেই যোগ করুন।
