# CLAUDE.md — প্রজেক্ট নির্দেশনা

@AGENTS.md

বাংলাদেশী অনলাইন শপের জন্য রিসেলযোগ্য (white-label) ইকমার্স সফটওয়্যার: স্টোরফ্রন্ট + অ্যাডমিন প্যানেল।
একই কোডবেস একাধিক ক্লায়েন্টের কাছে বিক্রি হবে; ক্লায়েন্টভেদে পার্থক্য শুধু **সেটিংস ও env** দিয়ে, কোড দিয়ে নয়।

## কাজ শুরুর আগে পড়ুন

| ফাইল | কখন |
| --- | --- |
| `docs/01-PRD.md` | ফিচারের উদ্দেশ্য ও সীমা বুঝতে |
| `docs/02-database.md` | স্কিমা বদলানোর আগে |
| `docs/03-routes.md` | নতুন পেজ, API বা Server Action যোগের আগে |
| `docs/04-tasks.md` | কোন টাস্ক চলছে/বাকি — কাজ শেষে টিক দিন |
| `docs/deploy.md` | ডেপ্লয় বা CI/CD বদলাতে |
| `docs/sslcommerz.md` | SSLCommerz পেমেন্ট নিয়ে কাজ করতে |
| `docs/spg.md` | সোনালী ব্যাংক পেমেন্ট গেটওয়ে (SPG) নিয়ে কাজ করতে |

## টেক স্ট্যাক (ভার্সন গুরুত্বপূর্ণ)

- **Next.js 16** (App Router, Turbopack, `cacheComponents: true`, `output: "standalone"`)
- **React 19**, **TypeScript 5** (strict)
- **Tailwind CSS 4** + **shadcn/ui** (style `base-nova`, **Base UI** ভিত্তিক — Radix নয়)
- **Prisma 7.10** + **PostgreSQL 16** (driver adapter `@prisma/adapter-pg`)
- **Auth.js v5** (`next-auth@5.0.0-beta`, JWT সেশন, Credentials provider)
- **Zod 4**, React Hook Form, Zustand
- হোস্টিং: **Namecheap cPanel** (Setup Node.js App), CI/CD: **GitHub Actions**

## কমান্ড

```bash
npm run dev          # ডেভ সার্ভার (localhost:3000)
npm run db:up        # Docker PostgreSQL (পোর্ট 5433)
npm run db:migrate   # স্কিমা বদলের পর migration
npm run db:seed      # ডেমো ডাটা
npm run typecheck    # next typegen + tsc
npm run lint
npm run build        # কাজ শেষে অবশ্যই পাস করতে হবে
```

## প্রথম টার্গেট ক্লায়েন্ট

এক-মালিকানা, **কর্মচারী ছাড়া একা চালানো** মেয়েদের পোশাক/শাড়ি/সাজসজ্জা/গহনার দোকান; ঢাকা থেকে কুরিয়ারে সারা দেশে; মালিক বেশিরভাগ সময় ফোন থেকে অ্যাডমিন চালান। তাই:
- প্রতিটি অ্যাডমিন পেজ **৩৬০px মোবাইলে** পরীক্ষা করুন; কম টাইপিং, বড় বাটন।
- হাতের কাজ কমানো (অটো SMS, কুরিয়ার webhook, বাল্ক অ্যাকশন) নতুন ফিচারের চেয়ে বেশি জরুরি।
- রোল/permission কোডে থাকবে (অন্য ক্লায়েন্টের জন্য), কিন্তু UI-তে স্টাফ-সংক্রান্ত জিনিস একা মালিকের কাছে লুকানো।

## বাধ্যতামূলক নিয়ম

### Next.js 16
- `middleware.ts` নেই — **`src/proxy.ts`** ব্যবহার হয় (Node runtime)।
- `cacheComponents` চালু: `cookies()`, `headers()`, `auth()`, `searchParams`, `new Date()` বা DB-র লাইভ ডাটা পড়া কম্পোনেন্ট **`<Suspense>`-এর ভেতরে** রাখতে হবে, নইলে build ফেইল করবে। লেআউটে top-level `await` করবেন না — ভেতরের কম্পোনেন্টে নামিয়ে দিন।
- ক্যাশযোগ্য ডাটা: `"use cache"` + `cacheLife()` / `cacheTag()`; ডাটা বদলালে `revalidateTag()` / `updateTag()`।
- পেজ/লেআউট props: গ্লোবাল টাইপ `PageProps<"/route">`, `LayoutProps<"/route">`।
- সন্দেহ হলে `node_modules/next/dist/docs/` পড়ুন — ট্রেনিং ডাটার Next.js থেকে আলাদা।

### Prisma 7
- Client import: `import { prisma } from "@/lib/prisma"` (কখনো নতুন `PrismaClient` বানাবেন না, seed ছাড়া)।
- টাইপ/enum import: `@/generated/prisma/client` বা `@/generated/prisma/enums`।
- কনফিগ ফাইল `prisma7.config.ts`; `schema.prisma`-তে `url` নেই।
- Prisma 7-এ `migrate reset` নিজে generate বা seed চালায় না — `npm run db:reset` ব্যবহার করুন। `npm run dev`-এর আগে `predev` নিজেই `prisma generate` চালায়।
- স্কিমা বদলালে: `npm run db:migrate -- --name <কী-বদলালেন>` এবং `docs/02-database.md` আপডেট।

### নিরাপত্তা (সবচেয়ে গুরুত্বপূর্ণ)
- `proxy.ts` শুধু প্রথম স্তর। **প্রতিটি অ্যাডমিন পেজ ও প্রতিটি Server Action-এর শুরুতে** `src/lib/dal.ts`-এর ফাংশন ডাকতে হবে:
  - `requireUser()` — লগইন লাগবে
  - `requireStaff()` — অ্যাডমিন প্যানেল
  - `requirePermission("products:edit")` — নির্দিষ্ট কাজ
- নতুন অনুমতি লাগলে `src/lib/permissions.ts`-এ যোগ করুন, রোল হার্ডকোড করবেন না।
- সব ইনপুট Zod দিয়ে সার্ভারে যাচাই (`src/validations/`)। ক্লায়েন্টের ভ্যালিডেশন শুধু UX-এর জন্য।
- অর্ডারের দাম/মোট **সবসময় সার্ভারে DB থেকে আবার হিসাব**; ক্লায়েন্টের পাঠানো দাম বিশ্বাস করবেন না।
- পেমেন্ট "PAID" হবে শুধু গেটওয়ের সার্ভার-সাইড যাচাই API-র পর (SSLCommerz: Validation API — `docs/sslcommerz.md`; SPG: TransactionVerificationWithToken / IPNCheck — `docs/spg.md`)।
- redirect URL ইউজার থেকে এলে `safeCallbackUrl()` ব্যবহার করুন।
- ফাইল আপলোড শুধু `src/lib/uploads.ts` দিয়ে (ম্যাজিক বাইট যাচাই, ২ MB সীমা, WebP)। ছবি `public/`-এ নয়, `uploads/`-এ; সার্ভ হয় `/uploads/...` রুট দিয়ে।
- `.env` কখনো commit নয়; নতুন env যোগ করলে `.env.example`-এ খালি মানসহ যোগ করুন।

### টাকা ও ডাটা
- দাম Prisma `Decimal` (`@db.Decimal(10, 2)`) — JS `number`-এ যোগ-বিয়োগ করে DB-তে রাখবেন না।
- দেখানোর জন্য `formatBDT()` (`src/lib/format.ts`) — "৳1,250"।
- ফোন যাচাই `BD_PHONE_REGEX` (`01[3-9]XXXXXXXX`)।
- অর্ডারে পণ্যের নাম/দাম **স্ন্যাপশট** হিসেবে `OrderItem`-এ রাখা হয়।

### কোড স্টাইল
- UI-র সব লেখা **বাংলায়**; কোড, ভেরিয়েবল, কমিট মেসেজ ইংরেজিতে। কোড কমেন্ট বাংলায় চলবে।
- ডাটা লেখা: **Server Actions** (`src/actions/<domain>.ts`, `"use server"`)। API route শুধু বাইরের কলব্যাকের জন্য (পেমেন্ট, webhook)।
- ফর্ম: সাধারণ ফর্মে `useActionState` + Server Action (`src/actions/auth.ts`); জটিল ফর্মে React Hook Form → Server Action, ফল `ActionResult` (`src/lib/action-result.ts`, উদাহরণ `product-form.tsx`)।
- অ্যাডমিন তালিকা: পেজ sync, ভেতরে `<Suspense>` → async কম্পোনেন্ট যেটি `requirePermission` ও `searchParams` await করে (`admin/products/page.tsx`)।
- ক্যাটালগ বদলালে `updateTag("catalog")` — স্টোরফ্রন্টের `"use cache"` ডাটা এই ট্যাগে (`src/lib/catalog.ts`)। সাইট সেটিংস বদলালে `updateTag("settings")`।
- স্টোরফ্রন্ট পেজে DB ডাটা: `<Suspense>` → async কম্পোনেন্ট → প্রথমে `await connection()` → তারপর `src/lib/catalog.ts`-এর ক্যাশড ফাংশন। এতে বিল্ডের সময় DB লাগে না (CI-তে DB নেই), কিন্তু রানটাইমে ক্যাশ হয়।
- পণ্যের দাম বা স্টক বদলের সব জায়গায় `Product.minPrice` ও `Product.totalStock` আপডেট করতে হবে (`saveProduct` দেখুন)।
- স্টোরফ্রন্ট ডিজাইন টোকেন: `--brand` (সেটিংস থেকে), `--sale`, `--paper`, `--shelf`; শিরোনামে `font-display` (Baloo Da 2)। কাস্টম CSS `@layer components`-এ।
- shadcn Button-এ লিংক: `<Button nativeButton={false} render={<Link href="..." />}>`।
- নতুন shadcn কম্পোনেন্ট: `npx shadcn@latest add <name>` — `src/components/ui/` হাতে বদলাবেন না।
- ফাইলের নাম kebab-case, কম্পোনেন্ট PascalCase।

## ফোল্ডার ম্যাপ

```
src/
  app/(shop)/          স্টোরফ্রন্ট
  app/(auth)/          লগইন, রেজিস্টার
  app/(admin)/admin/   অ্যাডমিন প্যানেল (layout-এ requireStaff)
  app/api/             auth, পেমেন্ট কলব্যাক
  actions/             Server Actions
  components/ui|shop|admin|auth/
  lib/                 prisma, dal, permissions, format, rate-limit, safe-redirect
  validations/         Zod স্কিমা
  auth.ts  proxy.ts
prisma/                schema, migrations, seed
docs/                  PRD, ডাটাবেস, রুট, টাস্ক, ডেপ্লয়, পেমেন্ট (SSLCommerz, SPG)
```

## কাজের ধারা

1. `docs/04-tasks.md` থেকে টাস্ক নিন (যেমন `T2.3`)।
2. ব্রাঞ্চ: `feature/T2.3-product-form` (base: `develop`)।
3. কাজ → `npm run typecheck && npm run lint && npm run build`।
4. টাস্কে টিক দিন; রুট বা স্কিমা বদলালে সংশ্লিষ্ট ডক আপডেট করুন।
5. কমিট: `feat(products): add product form (T2.3)` — Conventional Commits।

## ডেমো অ্যাকাউন্ট (seed)

অ্যাডমিন `admin@demo.com` / `01700000000`, স্টাফ `staff@demo.com` / `01700000001` — পাসওয়ার্ড `demo1234`।
