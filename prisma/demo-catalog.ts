// ডেমো ক্যাটালগ — seed.ts ব্যবহার করে। নাম/ব্র্যান্ড সব কাল্পনিক; ছবি SVG থেকে তৈরি (কপিরাইট-মুক্ত)।

export type Shape =
  "panjabi" | "shirt" | "tshirt" | "saree" | "kurti" | "earbuds" | "watch" | "powerbank" | "bag";

export const COLORS: Record<string, string> = {
  White: "#e9e4da",
  Black: "#2b2a30",
  Maroon: "#7a1f2e",
  Navy: "#23345c",
  Olive: "#5e6b3a",
  Mustard: "#c9952b",
  "Sky Blue": "#7fb0d8",
  Grey: "#8a8d93",
  Pink: "#d9728f",
  Green: "#2f7a4f",
  Red: "#b8312f",
  Purple: "#6a3f8f",
  Beige: "#cdb79a",
  Blue: "#2f62b8",
};

export const BRANDS = [
  { name: "Deshi Weave", slug: "deshi-weave" },
  { name: "Nakshi Ghor", slug: "nakshi-ghor" },
  { name: "Rongdhonu", slug: "rongdhonu" },
  { name: "SoundPeak", slug: "soundpeak" },
  { name: "TimeLine", slug: "timeline" },
  { name: "ChargeUp", slug: "chargeup" },
];

export const CATEGORIES = [
  { name: "Men's Fashion", nameBn: "ছেলেদের পোশাক", slug: "mens-fashion", sortOrder: 1 },
  { name: "Women's Fashion", nameBn: "মেয়েদের পোশাক", slug: "womens-fashion", sortOrder: 2 },
  { name: "Electronics", nameBn: "ইলেকট্রনিক্স", slug: "electronics", sortOrder: 3 },
  { name: "Accessories", nameBn: "এক্সেসরিজ", slug: "accessories", sortOrder: 4 },
  { name: "Panjabi", nameBn: "পাঞ্জাবি", slug: "panjabi", parent: "mens-fashion", sortOrder: 1 },
  { name: "Shirt", nameBn: "শার্ট", slug: "shirt", parent: "mens-fashion", sortOrder: 2 },
  { name: "T-Shirt", nameBn: "টি-শার্ট", slug: "t-shirt", parent: "mens-fashion", sortOrder: 3 },
  { name: "Saree", nameBn: "শাড়ি", slug: "saree", parent: "womens-fashion", sortOrder: 1 },
  {
    name: "Three Piece",
    nameBn: "থ্রি-পিস",
    slug: "three-piece",
    parent: "womens-fashion",
    sortOrder: 2,
  },
  { name: "Kurti", nameBn: "কুর্তি", slug: "kurti", parent: "womens-fashion", sortOrder: 3 },
  { name: "Earbuds", nameBn: "ইয়ারবাড", slug: "earbuds", parent: "electronics", sortOrder: 1 },
  {
    name: "Smart Watch",
    nameBn: "স্মার্টওয়াচ",
    slug: "smart-watch",
    parent: "electronics",
    sortOrder: 2,
  },
  {
    name: "Power Bank",
    nameBn: "পাওয়ার ব্যাংক",
    slug: "power-bank",
    parent: "electronics",
    sortOrder: 3,
  },
  { name: "Bag", nameBn: "ব্যাগ", slug: "bag", parent: "accessories", sortOrder: 1 },
];

type Group = {
  category: string;
  shape: Shape;
  brand: string;
  sizes: string[];
  price: [number, number]; // সর্বনিম্ন–সর্বোচ্চ
  description: string;
  items: { name: string; nameBn: string; colors: string[] }[];
};

const APPAREL = ["S", "M", "L", "XL", "XXL"];

export const GROUPS: Group[] = [
  {
    category: "panjabi",
    shape: "panjabi",
    brand: "deshi-weave",
    sizes: ["M", "L", "XL", "XXL"],
    price: [1200, 3200],
    description:
      "আরামদায়ক কাপড়ে তৈরি পাঞ্জাবি। ঈদ, বিয়ে বা জুম্মার জন্য মানানসই।\n\nকাপড় ধোয়ার আগে উল্টো করে নিন, হালকা গরম ইস্ত্রি করুন।",
    items: [
      { name: "Cotton Panjabi", nameBn: "সুতি পাঞ্জাবি", colors: ["White", "Sky Blue"] },
      { name: "Eid Premium Panjabi", nameBn: "ঈদ প্রিমিয়াম পাঞ্জাবি", colors: ["Maroon", "Navy"] },
      { name: "Embroidered Panjabi", nameBn: "এমব্রয়ডারি পাঞ্জাবি", colors: ["Beige", "Black"] },
      { name: "Linen Panjabi", nameBn: "লিনেন পাঞ্জাবি", colors: ["Olive", "Grey"] },
      { name: "Silk Blend Panjabi", nameBn: "সিল্ক ব্লেন্ড পাঞ্জাবি", colors: ["Mustard"] },
      { name: "Short Kabli Panjabi", nameBn: "শর্ট কাবলি পাঞ্জাবি", colors: ["Navy", "White"] },
    ],
  },
  {
    category: "shirt",
    shape: "shirt",
    brand: "deshi-weave",
    sizes: APPAREL,
    price: [850, 1900],
    description: "অফিস ও আড্ডা দুটোতেই চলে এমন ফুল স্লিভ শার্ট। স্লিম ফিট।",
    items: [
      { name: "Oxford Formal Shirt", nameBn: "অক্সফোর্ড ফরমাল শার্ট", colors: ["White", "Sky Blue"] },
      { name: "Check Casual Shirt", nameBn: "চেক ক্যাজুয়াল শার্ট", colors: ["Red", "Navy"] },
      { name: "Denim Shirt", nameBn: "ডেনিম শার্ট", colors: ["Blue"] },
      {
        name: "Linen Half Sleeve Shirt",
        nameBn: "লিনেন হাফ স্লিভ শার্ট",
        colors: ["Beige", "Olive"],
      },
      { name: "Printed Party Shirt", nameBn: "প্রিন্টেড পার্টি শার্ট", colors: ["Black", "Maroon"] },
      { name: "Stripe Office Shirt", nameBn: "স্ট্রাইপ অফিস শার্ট", colors: ["Grey"] },
    ],
  },
  {
    category: "t-shirt",
    shape: "tshirt",
    brand: "rongdhonu",
    sizes: APPAREL,
    price: [350, 750],
    description: "১০০% কটন, ১৮০ GSM। গরমে আরামদায়ক, বারবার ধোয়াতেও রং ঠিক থাকে।",
    items: [
      {
        name: "Basic Round Neck Tee",
        nameBn: "বেসিক রাউন্ড নেক টি-শার্ট",
        colors: ["Black", "White", "Navy"],
      },
      { name: "Polo T-Shirt", nameBn: "পোলো টি-শার্ট", colors: ["Green", "Maroon"] },
      {
        name: "Bangla Typography Tee",
        nameBn: "বাংলা টাইপোগ্রাফি টি-শার্ট",
        colors: ["Black", "Mustard"],
      },
      { name: "Drop Shoulder Tee", nameBn: "ড্রপ শোল্ডার টি-শার্ট", colors: ["Grey", "Beige"] },
      { name: "Sports Dry-Fit Tee", nameBn: "স্পোর্টস ড্রাই-ফিট টি-শার্ট", colors: ["Blue", "Red"] },
      { name: "Henley Tee", nameBn: "হেনলি টি-শার্ট", colors: ["Olive"] },
    ],
  },
  {
    category: "saree",
    shape: "saree",
    brand: "nakshi-ghor",
    sizes: [],
    price: [1500, 8500],
    description:
      "১২ হাত শাড়ি, ব্লাউজ পিস সহ। হাতে বোনা পাড়।\n\nপ্রথমবার ড্রাই ওয়াশ করার পরামর্শ দেওয়া হচ্ছে।",
    items: [
      { name: "Tangail Cotton Saree", nameBn: "টাঙ্গাইল সুতি শাড়ি", colors: ["Red", "Green"] },
      { name: "Jamdani Saree", nameBn: "জামদানি শাড়ি", colors: ["Beige", "Navy"] },
      { name: "Rajshahi Silk Saree", nameBn: "রাজশাহী সিল্ক শাড়ি", colors: ["Maroon", "Purple"] },
      { name: "Katan Wedding Saree", nameBn: "কাতান বিয়ের শাড়ি", colors: ["Red"] },
      { name: "Block Print Saree", nameBn: "ব্লক প্রিন্ট শাড়ি", colors: ["Mustard", "Sky Blue"] },
      { name: "Half Silk Saree", nameBn: "হাফ সিল্ক শাড়ি", colors: ["Pink", "Green"] },
    ],
  },
  {
    category: "three-piece",
    shape: "kurti",
    brand: "nakshi-ghor",
    sizes: ["M", "L", "XL"],
    price: [1400, 4200],
    description: "আনস্টিচড/রেডিমেড থ্রি-পিস — কামিজ, সালোয়ার ও ওড়না। নরম কাপড়, পাকা রং।",
    items: [
      { name: "Cotton Three Piece", nameBn: "সুতি থ্রি-পিস", colors: ["Pink", "Sky Blue"] },
      { name: "Embroidered Three Piece", nameBn: "এমব্রয়ডারি থ্রি-পিস", colors: ["Maroon", "Navy"] },
      {
        name: "Georgette Party Three Piece",
        nameBn: "জর্জেট পার্টি থ্রি-পিস",
        colors: ["Purple", "Black"],
      },
      {
        name: "Lawn Printed Three Piece",
        nameBn: "লন প্রিন্টেড থ্রি-পিস",
        colors: ["Green", "Mustard"],
      },
      { name: "Eid Special Three Piece", nameBn: "ঈদ স্পেশাল থ্রি-পিস", colors: ["Red"] },
      { name: "Batik Three Piece", nameBn: "বাটিক থ্রি-পিস", colors: ["Olive", "Beige"] },
    ],
  },
  {
    category: "kurti",
    shape: "kurti",
    brand: "rongdhonu",
    sizes: ["S", "M", "L", "XL"],
    price: [650, 1800],
    description: "রোজকার পরার জন্য হালকা ও আরামদায়ক কুর্তি। জিন্স বা সালোয়ার দুটোর সাথেই মানায়।",
    items: [
      { name: "Printed Cotton Kurti", nameBn: "প্রিন্টেড সুতি কুর্তি", colors: ["Sky Blue", "Pink"] },
      { name: "A-Line Kurti", nameBn: "এ-লাইন কুর্তি", colors: ["Mustard", "Green"] },
      { name: "Long Straight Kurti", nameBn: "লং স্ট্রেট কুর্তি", colors: ["Black", "Maroon"] },
      { name: "Hand Embroidery Kurti", nameBn: "হাতের কাজের কুর্তি", colors: ["White", "Beige"] },
      { name: "Linen Kurti", nameBn: "লিনেন কুর্তি", colors: ["Olive"] },
      { name: "Office Wear Kurti", nameBn: "অফিস ওয়্যার কুর্তি", colors: ["Navy", "Grey"] },
    ],
  },
  {
    category: "earbuds",
    shape: "earbuds",
    brand: "soundpeak",
    sizes: [],
    price: [990, 4500],
    description: "ব্লুটুথ ৫.৩, টাচ কন্ট্রোল, চার্জিং কেস সহ মোট ২৪ ঘণ্টা ব্যাকআপ। ৬ মাসের ওয়ারেন্টি।",
    items: [
      { name: "SoundPeak Buds Lite", nameBn: "সাউন্ডপিক বাডস লাইট", colors: ["Black", "White"] },
      { name: "SoundPeak Buds Pro ANC", nameBn: "সাউন্ডপিক বাডস প্রো এএনসি", colors: ["Black"] },
      { name: "SoundPeak Bass Buds", nameBn: "সাউন্ডপিক বেস বাডস", colors: ["Blue", "Black"] },
      { name: "SoundPeak Gaming Buds", nameBn: "সাউন্ডপিক গেমিং বাডস", colors: ["Red"] },
      { name: "SoundPeak Open Ear", nameBn: "সাউন্ডপিক ওপেন ইয়ার", colors: ["Grey", "White"] },
      { name: "SoundPeak Neckband", nameBn: "সাউন্ডপিক নেকব্যান্ড", colors: ["Black", "Green"] },
    ],
  },
  {
    category: "smart-watch",
    shape: "watch",
    brand: "timeline",
    sizes: [],
    price: [1800, 6500],
    description: "হার্ট রেট, ঘুম ও হাঁটার হিসাব, ফোনের নোটিফিকেশন। IP67 পানিরোধী। ৬ মাসের ওয়ারেন্টি।",
    items: [
      { name: "TimeLine Fit 2", nameBn: "টাইমলাইন ফিট ২", colors: ["Black", "Pink"] },
      { name: "TimeLine Pro AMOLED", nameBn: "টাইমলাইন প্রো অ্যামোলেড", colors: ["Black", "Grey"] },
      { name: "TimeLine Calling Watch", nameBn: "টাইমলাইন কলিং ওয়াচ", colors: ["Navy"] },
      { name: "TimeLine Kids Watch", nameBn: "টাইমলাইন কিডস ওয়াচ", colors: ["Blue", "Pink"] },
      {
        name: "TimeLine Round Classic",
        nameBn: "টাইমলাইন রাউন্ড ক্লাসিক",
        colors: ["Beige", "Black"],
      },
      { name: "TimeLine Sport GPS", nameBn: "টাইমলাইন স্পোর্ট জিপিএস", colors: ["Green", "Black"] },
    ],
  },
  {
    category: "power-bank",
    shape: "powerbank",
    brand: "chargeup",
    sizes: [],
    price: [1100, 3800],
    description: "২০ ওয়াট ফাস্ট চার্জিং, টাইপ-সি ইনপুট/আউটপুট, ওভারচার্জ সুরক্ষা। ১ বছরের ওয়ারেন্টি।",
    items: [
      {
        name: "ChargeUp 10000mAh Slim",
        nameBn: "চার্জআপ ১০০০০ এমএএইচ স্লিম",
        colors: ["Black", "White"],
      },
      { name: "ChargeUp 20000mAh", nameBn: "চার্জআপ ২০০০০ এমএএইচ", colors: ["Black"] },
      {
        name: "ChargeUp Magnetic Wireless",
        nameBn: "চার্জআপ ম্যাগনেটিক ওয়্যারলেস",
        colors: ["Grey", "Purple"],
      },
      { name: "ChargeUp 30000mAh Travel", nameBn: "চার্জআপ ৩০০০০ এমএএইচ ট্রাভেল", colors: ["Navy"] },
      { name: "ChargeUp Mini 5000", nameBn: "চার্জআপ মিনি ৫০০০", colors: ["Pink", "Sky Blue"] },
      { name: "ChargeUp Laptop 65W", nameBn: "চার্জআপ ল্যাপটপ ৬৫ ওয়াট", colors: ["Black"] },
    ],
  },
  {
    category: "bag",
    shape: "bag",
    brand: "rongdhonu",
    sizes: [],
    price: [650, 2600],
    description: "মজবুত কাপড় ও চামড়ার ফিনিশিং। ভেতরে আলাদা পকেট, চেইন কোয়ালিটি ভালো।",
    items: [
      { name: "Jute Tote Bag", nameBn: "পাটের টোট ব্যাগ", colors: ["Beige", "Green"] },
      { name: "Office Laptop Bag", nameBn: "অফিস ল্যাপটপ ব্যাগ", colors: ["Black", "Navy"] },
      { name: "Ladies Hand Bag", nameBn: "লেডিস হ্যান্ড ব্যাগ", colors: ["Maroon", "Beige"] },
      { name: "Travel Backpack", nameBn: "ট্রাভেল ব্যাকপ্যাক", colors: ["Grey", "Olive"] },
    ],
  },
];

// ───────── ছবি (SVG) ─────────

function shapeSvg(shape: Shape, fill: string): string {
  const stroke = "rgba(0,0,0,0.18)";
  const s = `fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"`;
  switch (shape) {
    case "tshirt":
      return `<path ${s} d="M130 110 L175 88 Q200 112 225 88 L270 110 L322 168 L288 196 L268 176 L268 420 L132 420 L132 176 L112 196 L78 168 Z"/>`;
    case "shirt":
      return `<path ${s} d="M135 105 L178 85 L200 120 L222 85 L265 105 L300 250 L272 258 L262 175 L262 425 L138 425 L138 175 L128 258 L100 250 Z"/>
        <path d="M200 120 L200 425" stroke="${stroke}" stroke-width="3"/>
        ${[160, 210, 260, 310, 360].map((y) => `<circle cx="210" cy="${y}" r="4" fill="rgba(255,255,255,0.7)"/>`).join("")}
        <path d="M178 85 L190 118 L200 120 L210 118 L222 85" fill="none" stroke="rgba(255,255,255,0.6)" stroke-width="4"/>`;
    case "panjabi":
      return `<path ${s} d="M145 90 L183 74 Q200 92 217 74 L255 90 L298 265 L270 274 L255 165 L263 455 L137 455 L145 165 L130 274 L102 265 Z"/>
        <path d="M200 92 L200 200" stroke="rgba(255,255,255,0.55)" stroke-width="5"/>
        <path d="M137 430 L263 430" stroke="rgba(255,255,255,0.35)" stroke-width="10"/>`;
    case "kurti":
      return `<path ${s} d="M155 85 Q200 115 245 85 L262 160 L300 455 L100 455 L138 160 Z"/>
        <path d="M108 400 L292 400" stroke="rgba(255,255,255,0.45)" stroke-width="14"/>
        <path d="M170 95 Q200 140 230 95" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="4"/>`;
    case "saree":
      return `<path ${s} d="M110 80 L290 80 L290 460 L110 460 Z"/>
        <path d="M110 395 L290 395" stroke="rgba(255,255,255,0.55)" stroke-width="26"/>
        <path d="M110 365 L290 365" stroke="rgba(255,255,255,0.35)" stroke-width="6"/>
        ${[140, 190, 240].map((x) => `<circle cx="${x}" cy="200" r="9" fill="rgba(255,255,255,0.35)"/>`).join("")}
        ${[165, 215, 265].map((x) => `<circle cx="${x}" cy="270" r="9" fill="rgba(255,255,255,0.35)"/>`).join("")}`;
    case "earbuds":
      return `<rect x="120" y="250" width="160" height="120" rx="58" ${s}/>
        <path d="M120 300 L280 300" stroke="rgba(0,0,0,0.2)" stroke-width="3"/>
        <circle cx="160" cy="165" r="34" ${s}/><rect x="150" y="190" width="20" height="62" rx="10" ${s}/>
        <circle cx="240" cy="165" r="34" ${s}/><rect x="230" y="190" width="20" height="62" rx="10" ${s}/>`;
    case "watch":
      return `<rect x="165" y="60" width="70" height="380" rx="24" ${s}/>
        <rect x="128" y="160" width="144" height="180" rx="40" fill="#1e1b24" stroke="${stroke}" stroke-width="3"/>
        <rect x="142" y="174" width="116" height="152" rx="30" fill="${fill}" opacity="0.55"/>
        <path d="M200 250 L200 210 M200 250 L228 262" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`;
    case "powerbank":
      return `<rect x="125" y="95" width="150" height="320" rx="26" ${s}/>
        ${[0, 1, 2, 3].map((i) => `<circle cx="${170 + i * 20}" cy="370" r="5" fill="rgba(255,255,255,${i < 3 ? 0.9 : 0.3})"/>`).join("")}
        <path d="M205 180 L180 245 L203 245 L193 300 L225 225 L201 225 Z" fill="rgba(255,255,255,0.8)"/>`;
    case "bag":
      return `<path d="M160 190 Q160 110 200 110 Q240 110 240 190" fill="none" stroke="${fill}" stroke-width="14"/>
        <path ${s} d="M110 190 L290 190 L310 440 L90 440 Z"/>
        <path d="M100 260 L300 260" stroke="rgba(255,255,255,0.35)" stroke-width="5"/>`;
  }
}

export function productSvg(shape: Shape, colorHex: string, label: string): string {
  // হালকা পটভূমি (রঙের ৮৮% সাদা মিশিয়ে), নিচে ছোট লেবেল
  const bg = mixWithWhite(colorHex, 0.86);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 400 500">
  <rect width="400" height="500" fill="${bg}"/>
  <ellipse cx="200" cy="470" rx="130" ry="10" fill="rgba(0,0,0,0.06)"/>
  ${shapeSvg(shape, colorHex)}
  <title>${escapeXml(label)}</title>
</svg>`;
}

function mixWithWhite(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount) + 255 * amount);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function escapeXml(s: string) {
  return s.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!,
  );
}

// নির্ধারিত (deterministic) এলোমেলো সংখ্যা — প্রতিবার seed একই ফল দেয়
export function rng(seedText: string) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
