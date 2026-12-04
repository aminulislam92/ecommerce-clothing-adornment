// দোকানের তথ্য পেজ — প্রতিটি দোকানে একই কাঠামো, লেখা মালিক বদলাতে পারেন।
// লেখার নিয়ম: খালি লাইন = নতুন অনুচ্ছেদ, "## " = শিরোনাম, "- " = তালিকা।
// {shop}, {phone}, {inside}, {sub}, {outside} সেটিংস থেকে বসে — চার্জ বদলালে পেজও বদলায়।

export const PAGE_SLUGS = ["about", "delivery", "return", "privacy", "terms"] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];

export const DEFAULT_PAGES: Record<PageSlug, { title: string; body: string }> = {
  about: {
    title: "আমাদের সম্পর্কে",
    body: `{shop} একটি অনলাইন দোকান। আমরা বাছাই করা পণ্য সারা বাংলাদেশে কুরিয়ারে পৌঁছে দিই।

প্রতিটি অর্ডারের পর আমরা ফোন করে কনফার্ম করি, তারপর যত্ন করে প্যাক করে পাঠাই।

## যোগাযোগ
- ফোন: {phone}
- ওয়েবসাইট থেকে অর্ডার, অথবা ফোন/মেসেজে অর্ডার`,
  },
  delivery: {
    title: "ডেলিভারি নীতি",
    body: `## ডেলিভারি চার্জ
- ঢাকা সিটির ভেতরে: ৳{inside}
- ঢাকার আশেপাশে (সাভার, কেরানীগঞ্জ, গাজীপুর, নারায়ণগঞ্জ): ৳{sub}
- ঢাকার বাইরে: ৳{outside}

## কত দিনে পাবেন
- ঢাকার ভেতরে সাধারণত ১–২ দিন
- ঢাকার বাইরে সাধারণত ২–৪ দিন

অর্ডার কনফার্মের পর পণ্য কুরিয়ারে দেওয়া হয়। শুক্রবার ও সরকারি ছুটিতে কুরিয়ার বন্ধ থাকলে একটু দেরি হতে পারে।

## পেমেন্ট
সারা দেশে ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে কুরিয়ারকে টাকা দিন।`,
  },
  return: {
    title: "রিটার্ন ও রিফান্ড নীতি",
    body: `ডেলিভারির সময় কুরিয়ারের সামনেই পণ্য দেখে নিন। কোনো সমস্যা থাকলে তখনই আমাদের ফোন করুন: {phone}

## কখন রিটার্ন নেওয়া হয়
- ভুল পণ্য, ভুল সাইজ বা ভুল রং পাঠানো হলে
- পণ্য ছেঁড়া, ভাঙা বা ত্রুটিপূর্ণ হলে

## কখন রিটার্ন নেওয়া হয় না
- ব্যবহার করা বা ধোয়া পণ্য
- কসমেটিকস ও স্কিনকেয়ার পণ্য খোলা হলে
- ছবির সাথে রঙের সামান্য পার্থক্য (স্ক্রিনভেদে রং একটু আলাদা দেখাতে পারে)

আমাদের ভুলে রিটার্ন হলে নতুন পণ্য বা পুরো টাকা ফেরত দেওয়া হবে, ডেলিভারি চার্জসহ।`,
  },
  privacy: {
    title: "গোপনীয়তা নীতি",
    body: `অর্ডার পৌঁছে দেওয়ার জন্য আমরা আপনার নাম, মোবাইল নম্বর ও ঠিকানা রাখি।

- এই তথ্য শুধু অর্ডার কনফার্ম, ডেলিভারি ও প্রয়োজনে যোগাযোগের জন্য ব্যবহার হয়
- ডেলিভারির জন্য কুরিয়ার কোম্পানিকে নাম, নম্বর ও ঠিকানা দেওয়া হয়
- আপনার তথ্য কারো কাছে বিক্রি করা হয় না

তথ্য মুছে ফেলতে চাইলে {phone} নম্বরে যোগাযোগ করুন।`,
  },
  terms: {
    title: "শর্তাবলি",
    body: `{shop} থেকে অর্ডার করলে নিচের শর্তগুলো প্রযোজ্য।

- পণ্যের দাম ও স্টক যেকোনো সময় বদলাতে পারে; অর্ডারের সময়ের দামই চূড়ান্ত
- ফোনে কনফার্ম না হলে বা তথ্য ভুল হলে অর্ডার বাতিল হতে পারে
- বারবার অর্ডার করে পার্সেল না নিলে পরবর্তী অর্ডার নেওয়া বন্ধ করা হতে পারে
- রিটার্ন ও ডেলিভারি সংক্রান্ত বিষয়ে আমাদের রিটার্ন ও ডেলিভারি নীতি প্রযোজ্য`,
  },
};

export function isPageSlug(s: string): s is PageSlug {
  return (PAGE_SLUGS as readonly string[]).includes(s);
}

type Block =
  { type: "h"; text: string } | { type: "p"; text: string } | { type: "ul"; items: string[] };

/** সরল লেখাকে ব্লকে ভাগ — HTML নয়, তাই লেখায় কোড ঢোকানোর সুযোগ নেই */
export function parsePageBody(body: string, vars: Record<string, string>): Block[] {
  const filled = body.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
  const blocks: Block[] = [];
  for (const chunk of filled.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    let para: string[] = [];
    let list: string[] = [];
    const flush = () => {
      if (para.length) blocks.push({ type: "p", text: para.join(" ") });
      if (list.length) blocks.push({ type: "ul", items: list });
      para = [];
      list = [];
    };
    for (const raw of chunk.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("## ")) {
        flush();
        blocks.push({ type: "h", text: line.slice(3) });
      } else if (/^[-•]\s+/.test(line)) {
        if (para.length) flush();
        list.push(line.replace(/^[-•]\s+/, ""));
      } else {
        if (list.length) flush();
        para.push(line);
      }
    }
    flush();
  }
  return blocks;
}
