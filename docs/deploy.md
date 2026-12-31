# ডেপ্লয় গাইড — Namecheap cPanel + GitHub Actions

## সারসংক্ষেপ

```
git push (develop / main)
   → GitHub Actions: npm ci → build (standalone)
   → rsync (SSH) → cPanel সার্ভারের অ্যাপ ফোল্ডার
   → SSH: prisma migrate deploy → tmp/restart.txt (অ্যাপ রিস্টার্ট)
```

| ব্রাঞ্চ | GitHub Environment | সাইট |
| --- | --- | --- |
| `develop` | `demo` | demo.aminsdev.com |
| `main` | `production` | ক্লায়েন্টের ডোমেইন |

বিল্ড সার্ভারে নয়, GitHub-এ হয় — শেয়ার্ড হোস্টিংয়ে `next build` চালানোর মতো RAM থাকে না।

## ১. একবারের cPanel সেটআপ (প্রতিটি সাইটের জন্য)

### ১.১ ডাটাবেস
1. cPanel → **PostgreSQL Databases** → নতুন ডাটাবেস (যেমন `user_demoshop`)।
2. নতুন ইউজার + শক্ত পাসওয়ার্ড → ডাটাবেসে **ALL PRIVILEGES** দিয়ে যুক্ত করুন।
3. `DATABASE_URL`: `postgresql://<cpanel_user>_<dbuser>:<password>@localhost:5432/<cpanel_user>_<dbname>?schema=public`

> PostgreSQL মেনু না থাকলে প্ল্যানে নেই — Neon বা Supabase-এর URL ব্যবহার করুন (`?sslmode=require` যোগ করে)।

### ১.২ সাবডোমেইন ও SSL
1. cPanel → **Domains** → `demo.aminsdev.com` তৈরি।
2. cPanel → **SSL/TLS Status** → AutoSSL চালান (HTTPS)।

### ১.৩ Node.js অ্যাপ
cPanel → **Setup Node.js App** → **Create Application**:

| ফিল্ড | মান |
| --- | --- |
| Node.js version | 24 (ডেমো সার্ভারে 24.22.3; GitHub ওয়ার্কফ্লোও 24 — দুটো মিলতে হবে) |
| Application mode | Production |
| Application root | `demo-app` |
| Application URL | `demo.aminsdev.com` |
| Application startup file | `server.js` |

**Environment variables** (একই পেজে):

| নাম | মান |
| --- | --- |
| `DATABASE_URL` | ১.১ থেকে |
| `AUTH_SECRET` | `npx auth secret` দিয়ে তৈরি (প্রতিটি সাইটে আলাদা) |
| `NEXT_PUBLIC_SITE_URL` | `https://demo.aminsdev.com` |
| `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASS`, `SSLCZ_IS_LIVE` | `docs/sslcommerz.md` দেখুন |
| `SPG_BASE_URL`, `SPG_TOKEN`, `SPG_CREDIT_ACCOUNT_NO`, `SPG_IS_LIVE` | `docs/spg.md` দেখুন |
| `DEMO_MODE` | ডেমোতে `true`, ক্লায়েন্টে `false` |
| `HOSTNAME` | `0.0.0.0` |
| `UPLOAD_DIR` | খালি রাখুন (ডিফল্ট: অ্যাপ ফোল্ডারের `uploads/`) |

তৈরির পর পেজের উপরে virtualenv activate কমান্ড দেখাবে — সেখান থেকে পাথটি নোট করুন (deploy.yml-এ লাগে)।

### ১.৪ ইমেইল (SMTP) — Email OTP-র জন্য
1. cPanel → **Email Accounts** → একটা মেইলবক্স (যেমন `no-reply@yourshop.com`) + শক্ত পাসওয়ার্ড।
2. ওই মেইলবক্সের **Connect Devices** → Outgoing Server (যেমন `mail.yourshop.com`), SMTP Port `465`।
3. cPanel → **Email Deliverability** → SPF আর DKIM "Valid" না হলে **Repair** — না হলে কোড স্প্যামে যাবে।
4. সাইটের অ্যাডমিন → সেটিংস → ইন্টিগ্রেশন → **ইমেইল (SMTP)**: সার্ভার, পোর্ট ৪৬৫ (SSL চালু), ইউজারনেম = পুরো ইমেইল, পাসওয়ার্ড, "যে ইমেইল থেকে যাবে" = একই ইমেইল → সেভ → **কানেকশন পরীক্ষা** → **টেস্ট ইমেইল**।
5. Namecheap শেয়ার্ড হোস্টিংয়ে ঘণ্টায় ইমেইলের সীমা আছে (প্ল্যানভেদে ৫০–২০০/ডোমেইন) — OTP-র জন্য যথেষ্ট; বেশি লাগলে Brevo/Resend-এর SMTP দিন।

SMTP সেট না করলে সব আগের মতো চলে: পাসওয়ার্ড রিসেট শুধু SMS-এ, ইমেইল বদল যাচাই ছাড়া।

### ১.৫ SSH
1. নিজের কম্পিউটারে key তৈরি: `ssh-keygen -t ed25519 -C "github-deploy" -f deploy_key` (পাসফ্রেজ খালি)।
2. cPanel → **SSH Access** → **Manage SSH Keys** → **Import Key** → `deploy_key.pub` → **Authorize**।
3. পরীক্ষা: `ssh -p 21098 -i deploy_key <cpanel_user>@<server_host>`
4. Namecheap-এ SSH বন্ধ থাকলে সাপোর্টে চালু করতে বলুন।

## ২. GitHub সেটআপ

Repo → **Settings → Environments** → `demo` ও `production` তৈরি করুন। প্রতিটিতে **Environment secrets**:

| Secret | উদাহরণ |
| --- | --- |
| `SSH_HOST` | `server123.web-hosting.com` |
| `SSH_PORT` | `21098` |
| `SSH_USER` | cPanel ইউজারনেম |
| `SSH_PRIVATE_KEY` | `deploy_key` ফাইলের পুরো লেখা |
| `APP_PATH` | `/home/<cpanel_user>/demo-app` |
| `DATABASE_URL` | ১.১ থেকে |
| `AUTH_SECRET` | ১.৩-এর মতো একই |
| `SITE_URL` | `https://demo.aminsdev.com` (বিল্ডের সময় `NEXT_PUBLIC_SITE_URL` হয়) |

`production` environment-এ **Required reviewers** চালু করুন — main-এ push হলেও আপনার অনুমোদন ছাড়া ডেপ্লয় হবে না।

Branch protection (**Settings → Branches**): `main` ও `develop`-এ PR বাধ্যতামূলক, `CI / check` পাস না হলে merge নয়।

## ৩. ডেপ্লয় করা

```bash
git checkout develop
git merge feature/T2.3-product-form
git push origin develop        # → demo.aminsdev.com
```

প্রোডাকশন: `develop` → `main` Pull Request → merge → অনুমোদন → ডেপ্লয়।
হাতে চালাতে: GitHub → **Actions → Deploy to cPanel → Run workflow**।

প্রথম ডেপ্লয়ের পর একবার seed (শুধু ডেমোতে) — দুই উপায়:

1. GitHub → **Actions → Deploy to cPanel → Run workflow** → ব্রাঞ্চ `develop`, **seed** টিক দিন → Run। (`main`-এ seed কখনো চলবে না)
2. অথবা SSH দিয়ে হাতে (ডিপ্লয়ের সাথে `seed.mjs` বান্ডেল হয়ে যায়):

```bash
ssh -p 21098 <user>@<host>
cd ~/demo-app && source ~/nodevenv/demo-app/24/bin/activate
DATABASE_URL="postgresql://..." UPLOAD_DIR="$HOME/demo-app/uploads" node seed.mjs
```

seed বারবার চালালেও ক্ষতি নেই — আগে থাকা জিনিস দ্বিতীয়বার বানায় না।

### ৩.১ ডেমো সাইট — রাতের রিসেট আর নিজের অ্যাকাউন্ট

- `DEMO_MODE=true` থাকলে: উপরে ডেমো ফিতা, সার্চে আসে না, SMS/ইমেইল/কুরিয়ারে আসলে কিছু যায় না, admin@demo.com দিয়ে সেটিংস সেভ হয় না।
- প্রতি রাত ৩টার পরে (ঢাকা) ক্রন (প্রতি ১৫ মিনিটের সেই একই cPanel ক্রন) ডাটা আগের মতো করে দেয় — আলাদা ক্রন লাগে না। `seed.mjs` ডিপ্লয়ের সাথেই আসে।
- রিসেটে থাকে: দোকানের সেটিংস, ইন্টিগ্রেশনের চাবি, ক্রনের চাবি, আর **@demo.com নয় এমন** স্টাফ/অ্যাডমিন অ্যাকাউন্ট। তাই ডেমোর সেটিংস বদলাতে নিজের একটা অ্যাডমিন অ্যাকাউন্ট বানান (cPanel → Terminal):

```bash
cd ~/demo-app && source ~/nodevenv/demo-app/24/bin/activate
DATABASE_URL="postgresql://..." ADMIN_NAME="আমিনুল" ADMIN_PHONE=01XXXXXXXXX ADMIN_EMAIL="you@example.com" ADMIN_PASSWORD='শক্ত-পাসওয়ার্ড' node create-admin.mjs
```

  (ইমেইল দিলে @demo.com নয় এমন দিন; না দিলেও চলে। এই অ্যাকাউন্টের পাসওয়ার্ড কাউকে দেবেন না — ডেমোর পাবলিক লগইন admin@demo.com।)
- এখনই রিসেট চাইলে ব্রাউজারে: `https://demo.aminsdev.com/api/cron?key=<চাবি>&demoReset=now` (চাবি: অ্যাডমিন → সেটিংস → মার্কেটিং)।

## ৪. যাচাই চেকলিস্ট

- [ ] Actions-এ সব ধাপ সবুজ
- [ ] সাইট খোলে, HTTPS লক দেখায়
- [ ] `/login` → অ্যাডমিন লগইন → `/admin`
- [ ] একটি টেস্ট অর্ডার (COD)
- [ ] cPanel → Setup Node.js App-এ অ্যাপ "Started"
- [ ] `https://দোকান/robots.txt` আর `/sitemap.xml` খোলে (ক্লায়েন্টে; ডেমোতে robots-এ সব বন্ধ)
- [ ] PageSpeed Insights (pagespeed.web.dev)-এ হোম আর একটা পণ্যের পাতা — মোবাইল

### ৪.০ ফোনে পুশ নোটিফিকেশন

- আলাদা কিছু সেট করতে হয় না — প্রথমবার দরকার হলে VAPID চাবি নিজে বানিয়ে সেটিংসে (এনক্রিপ্ট করে) রাখে। চাইলে env-এ `VAPID_PUBLIC_KEY` আর `VAPID_PRIVATE_KEY`।
- সাইট https-এ হতে হবে (cPanel-এর SSL থাকলেই হয়)। `NEXT_PUBLIC_SITE_URL` https দিয়ে দিন।
- কাস্টমার নিজে অ্যাকাউন্ট → নোটিফিকেশন → "ফোনে নোটিফিকেশন — চালু করুন" চাপেন। Android/কম্পিউটারের Chrome-এ সাথে সাথে চলে; iPhone-এ আগে Safari → Share → Add to Home Screen, তারপর হোম স্ক্রিন থেকে খুলে চালু।
- চাবি বদলালে (বা সেটিংস থেকে মুছলে) আগের সব কাস্টমারকে আবার চালু করতে হবে — তাই চাবি বদলাবেন না।

### ৪.০.১ ছবি দিয়ে খোঁজা

- আলাদা কিছু সেট করতে হয় না। বিল্ডের সময় (`npm run build`-এর আগে `scripts/prepare-image-search.mjs`) মডেল (~২৪ MB, sha256 মিলিয়ে) আর ব্রাউজারের ইঞ্জিন `public/`-এ আসে; GitHub Actions থেকে HuggingFace-এ যেতে পারতে হয়।
- ডেপ্লয়ের পরে অ্যাডমিন → সেটিংস → "ছবি দিয়ে খোঁজা" খুলুন: "যেখানে চলছে: সার্ভারে" দেখালে ভালো। তারপর **"বাকি Nটির ছাপ তৈরি করুন"** একবার চাপুন — এরপর নতুন পণ্যে নিজে থেকে হয়।
- সার্ভারে চলতে প্রায় ১৭০ MB বাড়তি RAM লাগে, শুধু কেউ ছবি দিয়ে খুঁজলে (১০ মিনিট কেউ না খুঁজলে ছেড়ে দেয়)। "কাস্টমারের ফোনে" দেখালে সার্ভারের লাইব্রেরি চলেনি — তবু ফিচার চলে, কাস্টমারের প্রথমবার ~৪০ MB নামে।
- cPanel-এ Resource Usage-এ মেমোরির সমস্যা দেখলে বা অ্যাপ হঠাৎ বন্ধ হলে: Node.js অ্যাপের Environment variables-এ `IMAGE_SEARCH_SERVER` = `off` দিয়ে Restart — তখন সব সময় ফোনে চলে।

### ৪.১ Google Search Console (প্রতিটা ক্লায়েন্টের দোকানে একবার)

1. search.google.com/search-console → **Add property** → **URL prefix** → `https://দোকান.com`
2. **HTML tag** বেছে নিন → পুরো `<meta ...>` কপি
3. দোকানের অ্যাডমিন → সেটিংস → মার্কেটিং → **গুগল সার্চ** → "Google যাচাইয়ের কোড"-এ পেস্ট → সেভ
4. Search Console-এ **Verify**
5. বাঁ মেনু **Sitemaps** → `sitemap.xml` লিখে **Submit**
6. চাইলে Bing Webmaster Tools-এ "Import from Google Search Console" — অথবা Bing-এর কোড একই জায়গায়

GA4: মার্কেটিং সেটিংসে Measurement ID (G-…) আর API secret — কেনা হলে সার্ভার থেকেও যায়।

## ৫. সমস্যা ও সমাধান

| লক্ষণ | কারণ ও সমাধান |
| --- | --- |
| "This page couldn't load" + লগে `P1010 User was denied access` | ডাটাবেস ইউজারকে ডাটাবেসে যুক্ত করা হয়নি (PostgreSQL Databases → Add User to Database) বা `DATABASE_URL`-এ নাম ভুল |
| ছবি দেখায় না, `/uploads/...` 500, লগে `Cannot find module .../app/uploads/[...path]/route.js` | rsync-এর `--exclude` পাথ শুরুতে `/` ছাড়া দিলে যেকোনো গভীরতার `uploads` ফোল্ডার বাদ পড়ে — `--exclude="/uploads/"` লিখুন |
| 503 / "Incomplete response" | অ্যাপ চালু হয়নি — cPanel-এ **Restart**; `~/demo-app/stderr.log` দেখুন |
| `Cannot find module 'next'` | rsync অসম্পূর্ণ — `.next/standalone/node_modules` আছে কিনা দেখুন, আবার ডেপ্লয় |
| CSS/ছবি লোড হয় না | `.next/static` ও `public` কপি হয়নি — deploy.yml-এর "Package" ধাপ দেখুন |
| `P1000 Authentication failed` | `DATABASE_URL`-এ ইউজার/ডাটাবেসের নামে cPanel প্রিফিক্স বাদ পড়েছে |
| `UntrustedHost` (Auth.js) | `trustHost: true` আছে কিনা (`src/auth.ts`) |
| লগইনের পর আবার লগইন পেজ | `AUTH_SECRET` সার্ভার ও GitHub-এ আলাদা — একই করুন |
| SSH ধাপে timeout | পোর্ট 21098, key Authorize করা হয়েছে কিনা |
| ছবি দিয়ে খোঁজার পরে অ্যাপ বন্ধ / Resource Usage-এ মেমোরি ভরা | `IMAGE_SEARCH_SERVER=off` দিয়ে Restart (ফোনে চলবে) — ৪.০.১ দেখুন |
| সার্চ বক্সে ক্যামেরা বোতাম নেই | সেটিংসে বন্ধ, বা বিল্ডে মডেল নামানো যায়নি (deploy লগে "ছবি দিয়ে খোঁজার ফাইল তৈরি হয়নি") |
| মেমোরি শেষ হয়ে অ্যাপ বন্ধ | cPanel → Resource Usage দেখুন; ট্রাফিক বেশি হলে VPS |

## ৬. রোলব্যাক

1. GitHub → Actions → আগের সফল **Deploy** রান → **Re-run all jobs**।
2. অথবা: `git revert <commit>` → push।
3. migration ফেরানো যায় না — খারাপ migration ঠিক করতে নতুন migration লিখুন। ঝুঁকিপূর্ণ migration-এর আগে ব্যাকআপ নিন।

## ৭. ব্যাকআপ

- cPanel → **Backup** → দৈনিক স্বয়ংক্রিয় ব্যাকআপ চালু।
- সাপ্তাহিক: `pg_dump -Fc "$DATABASE_URL" > backup-$(date +%F).dump` → নিজের কম্পিউটারে ডাউনলোড।
- `uploads/` (অ্যাপ ফোল্ডারে, পণ্যের ছবি) deploy.yml-এ rsync `--delete` থেকে বাদ দেওয়া আছে, কিন্তু cPanel ব্যাকআপে এটি অবশ্যই রাখুন। এটি `public/`-এ নয় — প্রোডাকশনে বিল্ডের পরে `public/`-এ যোগ হওয়া ফাইল সার্ভ হয় না; ছবি সার্ভ করে `/uploads/[...path]` রুট।

## ৮. নতুন ক্লায়েন্ট অনবোর্ডিং

1. ক্লায়েন্টের ডোমেইন/হোস্টিং-এ ধাপ ১ (ডাটাবেস, SSL, Node.js App, SSH)।
2. GitHub-এ নতুন Environment (যেমন `client-rahim-fashion`) + secrets।
3. deploy.yml-এ সেই environment-এর জন্য job/ব্রাঞ্চ যোগ।
4. প্রথম ডেপ্লয় → অ্যাডমিন অ্যাকাউন্ট তৈরি → সেটিংসে লোগো, রং, ডেলিভারি চার্জ।
5. পেমেন্ট গেটওয়ের লাইভ কী পেলে env-এ দিন — SSLCommerz: `SSLCZ_IS_LIVE=true`, SPG: `SPG_IS_LIVE=true`।
6. ট্রেনিং সেশন + ইউজার ম্যানুয়াল হস্তান্তর।

## প্রথম ক্লায়েন্ট: anayanest.com (environment `anayanest`)

- [ ] cPanel: SSL (AutoSSL) চালু
- [ ] cPanel: PostgreSQL ডাটাবেস + ইউজার, ইউজারকে ডাটাবেসে ALL PRIVILEGES
- [ ] cPanel: SSH Access → ডিপ্লয়ের public key Import ও Authorize
- [ ] cPanel: Setup Node.js App (Node 24, startup `server.js`, env vars — `DEMO_MODE` নয়)
- [ ] GitHub: `anayanest` environment + ৮টি secret + Required reviewers (main-only)
- [ ] `develop` → `main` Pull Request → merge → অনুমোদন → ডিপ্লয় সবুজ
- [ ] cPanel Terminal: `create-admin.mjs` দিয়ে মালিকের অ্যাডমিন অ্যাকাউন্ট
- [ ] অ্যাডমিন → সেটিংস: দোকানের নাম, লোগো, ফোন, ডেলিভারি চার্জ, পেজগুলো; তারপর পণ্য যোগ
- [ ] cPanel ব্যাকআপে ডাটাবেস ও `uploads/` রাখা

### প্রথম অ্যাডমিন (ডেমো ডাটা ছাড়া)

প্রোডাকশনে seed চলে না। ডিপ্লয়ের পরে cPanel → Terminal:

```bash
cd ~/anaya-app
source ~/nodevenv/anaya-app/24/bin/activate
ADMIN_NAME="মালিকের নাম" ADMIN_PHONE=01XXXXXXXXX ADMIN_PASSWORD='শক্ত-পাসওয়ার্ড' node create-admin.mjs
```

`DATABASE_URL` cPanel Node.js App-এর env থেকে আসে না (Terminal আলাদা) — তাই কমান্ডের শুরুতে `DATABASE_URL="..."` যোগ করুন। একই নম্বরে আবার চালালে পাসওয়ার্ড রিসেট হয়।
