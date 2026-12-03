# Demo Shop — বাংলাদেশী ইকমার্স (Next.js)

রিসেলযোগ্য (white-label) অনলাইন শপ: স্টোরফ্রন্ট + অ্যাডমিন প্যানেল।

**স্ট্যাক:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · Prisma 7 · PostgreSQL · Auth.js v5 · Namecheap cPanel · GitHub Actions

## ডকুমেন্টেশন

| ফাইল | বিষয় |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | কোডিং নিয়ম ও প্রজেক্ট নির্দেশনা (Claude Code ও ডেভেলপারদের জন্য) |
| [docs/01-PRD.md](docs/01-PRD.md) | প্রোডাক্ট রিকোয়ারমেন্ট: সমস্যা, ব্যবহারকারী, ফিচার, স্কোপ |
| [docs/02-database.md](docs/02-database.md) | ডাটাবেস মডেল, সম্পর্ক, অর্ডার স্ট্যাটাস, নিয়ম |
| [docs/03-routes.md](docs/03-routes.md) | সব পেজ, API ও Server Action — প্রবেশাধিকারসহ |
| [docs/04-tasks.md](docs/04-tasks.md) | ফেজভিত্তিক টাস্ক ও রোডম্যাপ (চেকলিস্ট) |
| [docs/deploy.md](docs/deploy.md) | cPanel + GitHub Actions ডেপ্লয়, সমস্যা সমাধান, রোলব্যাক |
| [docs/sslcommerz.md](docs/sslcommerz.md) | SSLCommerz পেমেন্ট গেটওয়ে ইন্টিগ্রেশন |
| [docs/spg.md](docs/spg.md) | সোনালী ব্যাংক পেমেন্ট গেটওয়ে (SPG) ইন্টিগ্রেশন |

## লোকালি চালানো (Windows)

```bash
# ১. প্যাকেজ ইনস্টল (Prisma Client স্বয়ংক্রিয়ভাবে তৈরি হবে)
npm install

# ২. .env তৈরি (প্রথমবার) ও Docker-এ PostgreSQL চালু (পোর্ট 5433)
copy .env.example .env      # Docker-এর সাথে মিলানো; AUTH_SECRET: npx auth secret
npm run db:up

# ৩. ডাটাবেস টেবিল তৈরি + ডেমো ডাটা
npm run db:migrate
npm run db:seed

# ৪. চালু করুন → http://localhost:3000  (অ্যাডমিন: /admin)
npm run dev
```

ডেমো লগইন (পাসওয়ার্ড `demo1234`):

| রোল | ইমেইল | মোবাইল |
| --- | --- | --- |
| অ্যাডমিন | `admin@demo.com` | `01700000000` |
| স্টাফ | `staff@demo.com` | `01700000001` |

কাস্টমার নিজে `/register` থেকে অ্যাকাউন্ট খুলতে পারে।

## লগইন ও সুরক্ষা

- **Auth.js v5** (JWT সেশন), ইমেইল বা মোবাইল নম্বর + পাসওয়ার্ড দিয়ে লগইন
- `src/proxy.ts` — পেজ লোডের আগেই `/admin` ও `/account` আটকায়
- `src/lib/dal.ts` — সার্ভারে দ্বিতীয়বার যাচাই (`requireUser`, `requireStaff`, `requirePermission`); প্রতিটি অ্যাডমিন পেজ ও Server Action এগুলো ব্যবহার করবে
- `src/lib/permissions.ts` — কোন রোল কী করতে পারবে (STAFF / MANAGER / ADMIN)
- ১৫ মিনিটে ৫ বার ভুল পাসওয়ার্ডে লগইন সাময়িক বন্ধ

## স্ক্রিপ্ট

| কমান্ড | কাজ |
| --- | --- |
| `npm run dev` | ডেভেলপমেন্ট সার্ভার |
| `npm run build` | প্রোডাকশন বিল্ড (`.next/standalone`) |
| `npm run typecheck` | TypeScript চেক |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run db:up` / `db:down` | Docker-এ PostgreSQL চালু / বন্ধ |
| `npm run db:migrate` | স্কিমা বদলালে নতুন migration |
| `npm run db:seed` | ডেমো ডাটা |
| `npm run db:reset` | লোকাল ডাটাবেস মুছে নতুন করে migration + client + ডেমো ডাটা |
| `npm run db:studio` | ডাটাবেস GUI |

## ফোল্ডার স্ট্রাকচার

```
src/
  app/
    (shop)/          স্টোরফ্রন্ট: হোম, পণ্য, কার্ট, চেকআউট, অ্যাকাউন্ট
    (admin)/admin/   অ্যাডমিন: ড্যাশবোর্ড, পণ্য, অর্ডার, কাস্টমার, কুপন, সেটিংস
    api/             পেমেন্ট কলব্যাক (SSLCommerz), webhook
  components/ui/     shadcn কম্পোনেন্ট
  components/shop/   স্টোরফ্রন্ট কম্পোনেন্ট
  components/admin/  অ্যাডমিন কম্পোনেন্ট
  lib/               prisma.ts, format.ts (৳, ফোন যাচাই, অর্ডার নম্বর)
  actions/           Server Actions
  validations/       Zod স্কিমা
  generated/prisma/  Prisma Client (অটো-জেনারেটেড, git-এ যায় না)
prisma/              schema.prisma, migrations, seed.ts
.github/workflows/   ci.yml (PR চেক), deploy.yml (cPanel ডেপ্লয়)
docs/                ইউজার ম্যানুয়াল
```

## Git ব্রাঞ্চ

- `main` → প্রোডাকশন · `develop` → ডেমো সার্ভার (demo.aminsdev.com)
- নতুন কাজ: `feature/<নাম>` → Pull Request → `develop`

## ডেপ্লয় (cPanel)

`develop` বা `main`-এ push করলে GitHub Actions বিল্ড করে SSH/rsync দিয়ে সার্ভারে পাঠায়, migration চালায় ও অ্যাপ রিস্টার্ট করে।
একবারের সেটাপ: cPanel-এ PostgreSQL ডাটাবেস, **Setup Node.js App** (Startup file: `server.js`), SSH key, এবং GitHub Environment (`demo`, `production`)-এ secrets — বিস্তারিত `.github/workflows/deploy.yml`-এর উপরের কমেন্টে।
