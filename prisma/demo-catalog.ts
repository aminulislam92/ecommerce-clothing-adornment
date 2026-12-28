// ডেমো ক্যাটালগ — মেয়েদের পোশাক, শাড়ি, সাজসজ্জা ও গহনার এক-মালিকানা বুটিক (ঢাকা থেকে সারা দেশে কুরিয়ার)।
// নাম/ব্র্যান্ড সব কাল্পনিক; ছবি SVG থেকে তৈরি (কপিরাইট-মুক্ত)। seed.ts এটি ব্যবহার করে।

export type Shape =
  | "fabric"
  | "kurti"
  | "saree"
  | "lipstick"
  | "bottle"
  | "compact"
  | "earrings"
  | "necklace"
  | "bangles";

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
  Peach: "#f0a98a",
  Teal: "#2a7f7f",
  Orange: "#d9692b",
  Lavender: "#a99bd1",
  // লিপস্টিক শেড
  "Ruby Red": "#9e1b2f",
  "Nude Pink": "#c98b84",
  Coral: "#e0644f",
  Berry: "#7d2449",
  Mauve: "#9c6b7d",
  // গহনার ফিনিশ
  Gold: "#c9a227",
  Silver: "#a9adb3",
  "Rose Gold": "#c98f7a",
  Oxidized: "#5a5650",
};

export const BRANDS = [
  { name: "Nakshi Ghor", slug: "nakshi-ghor" },
  { name: "Rongdhonu", slug: "rongdhonu" },
  { name: "Shapla Weave", slug: "shapla-weave" },
  { name: "Glow Mela", slug: "glow-mela" },
  { name: "Chandrika Jewels", slug: "chandrika-jewels" },
];

export const CATEGORIES = [
  { name: "Three Piece", nameBn: "থ্রি-পিস", slug: "three-piece", sortOrder: 1 },
  { name: "Saree", nameBn: "শাড়ি", slug: "saree", sortOrder: 2 },
  { name: "Beauty", nameBn: "সাজসজ্জা", slug: "beauty", sortOrder: 3 },
  { name: "Jewellery", nameBn: "গহনা", slug: "jewellery", sortOrder: 4 },
  {
    name: "Unstitched Three Piece",
    nameBn: "আনস্টিচড থ্রি-পিস",
    slug: "unstitched-three-piece",
    parent: "three-piece",
    sortOrder: 1,
  },
  {
    name: "Readymade Three Piece",
    nameBn: "রেডিমেড থ্রি-পিস",
    slug: "readymade-three-piece",
    parent: "three-piece",
    sortOrder: 2,
  },
  {
    name: "Cotton & Tant Saree",
    nameBn: "সুতি ও তাঁতের শাড়ি",
    slug: "cotton-saree",
    parent: "saree",
    sortOrder: 1,
  },
  {
    name: "Silk & Jamdani",
    nameBn: "সিল্ক ও জামদানি",
    slug: "silk-jamdani",
    parent: "saree",
    sortOrder: 2,
  },
  { name: "Makeup", nameBn: "মেকআপ", slug: "makeup", parent: "beauty", sortOrder: 1 },
  { name: "Skin Care", nameBn: "স্কিনকেয়ার", slug: "skin-care", parent: "beauty", sortOrder: 2 },
  { name: "Earrings", nameBn: "কানের দুল", slug: "earrings", parent: "jewellery", sortOrder: 1 },
  {
    name: "Necklace Set",
    nameBn: "গলার সেট",
    slug: "necklace-set",
    parent: "jewellery",
    sortOrder: 2,
  },
  { name: "Bangles", nameBn: "চুড়ি ও বালা", slug: "bangles", parent: "jewellery", sortOrder: 3 },
];

type Spec = { label: string; value: string };
type Group = {
  category: string;
  shape: Shape;
  brand: string;
  sizes: string[];
  colorVariants?: boolean; // false = কালার শুধু ছবির জন্য, ভ্যারিয়েন্ট সাইজ দিয়ে (যেমন স্কিনকেয়ার ৩০/৫০ ml)
  price: [number, number];
  description: string;
  specs: Spec[];
  items: { name: string; nameBn: string; colors: string[]; specs?: Spec[] }[];
};

export const GROUPS: Group[] = [
  {
    category: "unstitched-three-piece",
    shape: "fabric",
    brand: "nakshi-ghor",
    sizes: [],
    price: [1150, 3400],
    description:
      "আনস্টিচড থ্রি-পিস — নিজের মাপে দর্জিকে দিয়ে বানিয়ে নিন। কামিজ, সালোয়ার ও ওড়না তিনটিই একসাথে।\n\nপ্রথম ধোয়া ঠান্ডা পানিতে আলাদা করে দিন; রোদে উল্টো করে শুকান।",
    specs: [
      { label: "ধরন", value: "আনস্টিচড (সেলাই করা নয়)" },
      { label: "কামিজের কাপড়", value: "২.৫ গজ" },
      { label: "সালোয়ার", value: "২.৫ গজ" },
      { label: "ওড়না", value: "২.৫ গজ" },
    ],
    items: [
      {
        name: "Cotton Printed Three Piece",
        nameBn: "সুতি প্রিন্টেড থ্রি-পিস",
        colors: ["Pink", "Sky Blue", "Mustard"],
        specs: [{ label: "কাপড়", value: "১০০% সুতি" }],
      },
      {
        name: "Embroidered Lawn Three Piece",
        nameBn: "এমব্রয়ডারি লন থ্রি-পিস",
        colors: ["Maroon", "Teal"],
        specs: [
          { label: "কাপড়", value: "লন" },
          { label: "কাজ", value: "গলা ও হাতায় মেশিন এমব্রয়ডারি" },
        ],
      },
      {
        name: "Georgette Party Three Piece",
        nameBn: "জর্জেট পার্টি থ্রি-পিস",
        colors: ["Purple", "Black"],
        specs: [
          { label: "কাপড়", value: "জর্জেট" },
          { label: "কাজ", value: "স্টোন ও সিকোয়েন্স" },
        ],
      },
      {
        name: "Batik Three Piece",
        nameBn: "বাটিক থ্রি-পিস",
        colors: ["Olive", "Orange"],
        specs: [{ label: "কাপড়", value: "সুতি, হাতে বাটিক" }],
      },
      {
        name: "Eid Special Three Piece",
        nameBn: "ঈদ স্পেশাল থ্রি-পিস",
        colors: ["Red", "Green"],
        specs: [
          { label: "কাপড়", value: "সিল্ক মিক্স" },
          { label: "কাজ", value: "জরি ও কারচুপি" },
        ],
      },
      {
        name: "Linen Block Print Three Piece",
        nameBn: "লিনেন ব্লক প্রিন্ট থ্রি-পিস",
        colors: ["Beige", "Lavender"],
        specs: [{ label: "কাপড়", value: "লিনেন" }],
      },
      {
        name: "Khadi Three Piece",
        nameBn: "খাদি থ্রি-পিস",
        colors: ["White", "Navy"],
        specs: [{ label: "কাপড়", value: "কুমিল্লার খাদি" }],
      },
    ],
  },
  {
    category: "readymade-three-piece",
    shape: "kurti",
    brand: "rongdhonu",
    sizes: ["M", "L", "XL", "XXL"],
    price: [1450, 4200],
    description:
      "রেডিমেড থ্রি-পিস — সেলাই করা, পরতে প্রস্তুত। মাপ নিয়ে সন্দেহ থাকলে অর্ডারের আগে মেসেজ দিন, সাইজ চার্ট পাঠিয়ে দেব।",
    specs: [
      { label: "ধরন", value: "রেডিমেড (সেলাই করা)" },
      { label: "সাইজ (বডি)", value: "M ৩৮″ · L ৪০″ · XL ৪২″ · XXL ৪৪″" },
      { label: "কামিজের ঝুল", value: "৪৪–৪৬ ইঞ্চি" },
    ],
    items: [
      {
        name: "Cotton Readymade Three Piece",
        nameBn: "সুতি রেডিমেড থ্রি-পিস",
        colors: ["Peach", "Sky Blue"],
        specs: [{ label: "কাপড়", value: "সুতি" }],
      },
      {
        name: "A-Line Gown Set",
        nameBn: "এ-লাইন গাউন সেট",
        colors: ["Maroon", "Navy"],
        specs: [{ label: "কাপড়", value: "জর্জেট, ভেতরে সুতির লাইনিং" }],
      },
      {
        name: "Anarkali Three Piece",
        nameBn: "আনারকলি থ্রি-পিস",
        colors: ["Pink", "Teal"],
        specs: [
          { label: "কাপড়", value: "শিফন" },
          { label: "কাজ", value: "হাতের কাজ" },
        ],
      },
      {
        name: "Daily Wear Three Piece",
        nameBn: "ডেইলি ওয়্যার থ্রি-পিস",
        colors: ["Mustard", "Green", "Grey"],
        specs: [{ label: "কাপড়", value: "ভিসকস কটন" }],
      },
      {
        name: "Office Kurti Set",
        nameBn: "অফিস কুর্তি সেট",
        colors: ["Navy", "Black"],
        specs: [{ label: "কাপড়", value: "রেয়ন" }],
      },
      {
        name: "Party Sharara Set",
        nameBn: "পার্টি শারারা সেট",
        colors: ["Purple", "Red"],
        specs: [
          { label: "কাপড়", value: "সিল্ক" },
          { label: "কাজ", value: "সিকোয়েন্স" },
        ],
      },
    ],
  },
  {
    category: "cotton-saree",
    shape: "saree",
    brand: "shapla-weave",
    sizes: [],
    price: [950, 2800],
    description:
      "তাঁতে বোনা শাড়ি, রোজকার পরা ও অফিসের জন্য আরামদায়ক।\n\nপ্রথমবার হালকা মাড় দিয়ে ধুয়ে নিন।",
    specs: [
      { label: "শাড়ির দৈর্ঘ্য", value: "১২ হাত (প্রায় ৫.৫ মিটার)" },
      { label: "ব্লাউজ পিস", value: "নেই (আলাদা কিনতে হবে)" },
    ],
    items: [
      {
        name: "Tangail Cotton Saree",
        nameBn: "টাঙ্গাইল সুতি শাড়ি",
        colors: ["Red", "Green"],
        specs: [
          { label: "কাপড়", value: "সুতি" },
          { label: "পাড়", value: "চওড়া জরির পাড়" },
        ],
      },
      {
        name: "Pabna Tant Saree",
        nameBn: "পাবনার তাঁতের শাড়ি",
        colors: ["Mustard", "Navy"],
        specs: [{ label: "কাপড়", value: "সুতি তাঁত" }],
      },
      {
        name: "Block Print Cotton Saree",
        nameBn: "ব্লক প্রিন্ট সুতি শাড়ি",
        colors: ["Beige", "Teal"],
        specs: [
          { label: "কাপড়", value: "সুতি" },
          { label: "কাজ", value: "হাতে ব্লক প্রিন্ট" },
        ],
      },
      {
        name: "Handloom Check Saree",
        nameBn: "হ্যান্ডলুম চেক শাড়ি",
        colors: ["Orange", "Pink"],
        specs: [{ label: "কাপড়", value: "হ্যান্ডলুম সুতি" }],
      },
      {
        name: "Office Wear Cotton Saree",
        nameBn: "অফিস ওয়্যার সুতি শাড়ি",
        colors: ["Grey", "Sky Blue"],
        specs: [{ label: "কাপড়", value: "সফট কটন" }],
      },
      {
        name: "Boishakhi Saree",
        nameBn: "বৈশাখী শাড়ি",
        colors: ["Red", "White"],
        specs: [
          { label: "কাপড়", value: "সুতি" },
          { label: "পাড়", value: "লাল পাড়" },
        ],
      },
    ],
  },
  {
    category: "silk-jamdani",
    shape: "saree",
    brand: "shapla-weave",
    sizes: [],
    price: [3800, 14500],
    description:
      "বিয়ে ও উৎসবের শাড়ি। প্রতিটি শাড়ি আলাদাভাবে প্যাক করে পাঠানো হয়।\n\nশুধু ড্রাই ওয়াশ করুন; ভাঁজ বদলে রাখুন।",
    specs: [
      { label: "শাড়ির দৈর্ঘ্য", value: "১২ হাত" },
      { label: "ব্লাউজ পিস", value: "আছে" },
      { label: "যত্ন", value: "শুধু ড্রাই ওয়াশ" },
    ],
    items: [
      {
        name: "Dhakai Jamdani Saree",
        nameBn: "ঢাকাই জামদানি শাড়ি",
        colors: ["Beige", "Navy"],
        specs: [{ label: "কাপড়", value: "হাফ সিল্ক জামদানি" }],
      },
      {
        name: "Rajshahi Silk Saree",
        nameBn: "রাজশাহী সিল্ক শাড়ি",
        colors: ["Maroon", "Purple"],
        specs: [{ label: "কাপড়", value: "খাঁটি রেশম" }],
      },
      {
        name: "Katan Wedding Saree",
        nameBn: "কাতান বিয়ের শাড়ি",
        colors: ["Red"],
        specs: [
          { label: "কাপড়", value: "কাতান" },
          { label: "কাজ", value: "জরির বুটি" },
        ],
      },
      {
        name: "Monipuri Silk Saree",
        nameBn: "মণিপুরি সিল্ক শাড়ি",
        colors: ["Teal", "Pink"],
        specs: [{ label: "কাপড়", value: "মণিপুরি সিল্ক" }],
      },
      {
        name: "Half Silk Party Saree",
        nameBn: "হাফ সিল্ক পার্টি শাড়ি",
        colors: ["Green", "Black"],
        specs: [{ label: "কাপড়", value: "হাফ সিল্ক" }],
      },
      {
        name: "Muslin Saree",
        nameBn: "মসলিন শাড়ি",
        colors: ["White", "Lavender"],
        specs: [{ label: "কাপড়", value: "মসলিন ব্লেন্ড" }],
      },
    ],
  },
  {
    category: "makeup",
    shape: "lipstick",
    brand: "glow-mela",
    sizes: [],
    price: [320, 1450],
    description:
      "দীর্ঘক্ষণ টিকে থাকা ফর্মুলা। শেড বাছাইয়ে সাহায্য লাগলে ছবি পাঠিয়ে মেসেজ দিন।\n\nসিল খোলা পণ্য ফেরতযোগ্য নয়।",
    specs: [
      { label: "উৎপাদনকারী দেশ", value: "ভারত" },
      { label: "মেয়াদ", value: "উৎপাদন থেকে ৩৬ মাস (প্যাকেটে তারিখ দেওয়া)" },
    ],
    items: [
      {
        name: "Matte Liquid Lipstick",
        nameBn: "ম্যাট লিকুইড লিপস্টিক",
        colors: ["Ruby Red", "Nude Pink", "Berry", "Coral"],
        specs: [
          { label: "পরিমাণ", value: "৬ ml" },
          { label: "ফিনিশ", value: "ম্যাট" },
        ],
      },
      {
        name: "Creamy Bullet Lipstick",
        nameBn: "ক্রিমি বুলেট লিপস্টিক",
        colors: ["Mauve", "Ruby Red", "Coral"],
        specs: [
          { label: "পরিমাণ", value: "৪.২ g" },
          { label: "ফিনিশ", value: "স্যাটিন" },
        ],
      },
      {
        name: "Kajal Eyeliner",
        nameBn: "কাজল আইলাইনার",
        colors: ["Black"],
        specs: [
          { label: "পরিমাণ", value: "০.৩৫ g" },
          { label: "স্থায়িত্ব", value: "১২ ঘণ্টা, স্মাজ-প্রুফ" },
        ],
      },
      {
        name: "Lip & Cheek Tint",
        nameBn: "লিপ অ্যান্ড চিক টিন্ট",
        colors: ["Coral", "Berry"],
        specs: [{ label: "পরিমাণ", value: "১০ ml" }],
      },
      {
        name: "Nail Polish Set",
        nameBn: "নেইলপলিশ সেট",
        colors: ["Red", "Pink", "Purple"],
        specs: [{ label: "পরিমাণ", value: "৩টি × ৮ ml" }],
      },
    ],
  },
  {
    category: "makeup",
    shape: "compact",
    brand: "glow-mela",
    sizes: [],
    price: [450, 1650],
    description: "হালকা ও প্রাকৃতিক কভারেজ। শেড না মিললে অর্ডারের আগে ত্বকের ছবি পাঠিয়ে পরামর্শ নিন।",
    specs: [
      { label: "উৎপাদনকারী দেশ", value: "দক্ষিণ কোরিয়া" },
      { label: "মেয়াদ", value: "উৎপাদন থেকে ৩০ মাস" },
    ],
    items: [
      {
        name: "Compact Powder",
        nameBn: "কমপ্যাক্ট পাউডার",
        colors: ["Beige", "Peach"],
        specs: [
          { label: "পরিমাণ", value: "৯ g" },
          { label: "ত্বকের ধরন", value: "সব ধরনের ত্বক" },
        ],
      },
      {
        name: "Blush Palette",
        nameBn: "ব্লাশ প্যালেট",
        colors: ["Pink", "Coral"],
        specs: [{ label: "শেড", value: "৪টি" }],
      },
      {
        name: "Eyeshadow Palette",
        nameBn: "আইশ্যাডো প্যালেট",
        colors: ["Mauve", "Gold"],
        specs: [{ label: "শেড", value: "১২টি (ম্যাট ও শিমার)" }],
      },
    ],
  },
  {
    category: "skin-care",
    shape: "bottle",
    brand: "glow-mela",
    sizes: ["30 ml", "50 ml"],
    colorVariants: false,
    price: [480, 1850],
    description:
      "প্রতিদিনের ত্বকের যত্নে। প্রথমবার ব্যবহারের আগে হাতে অল্প লাগিয়ে প্যাচ টেস্ট করে নিন।\n\nসিল খোলা পণ্য ফেরতযোগ্য নয়।",
    specs: [
      { label: "উৎপাদনকারী দেশ", value: "দক্ষিণ কোরিয়া" },
      { label: "মেয়াদ", value: "খোলার পর ১২ মাস" },
    ],
    items: [
      {
        name: "Vitamin C Serum",
        nameBn: "ভিটামিন সি সিরাম",
        colors: ["Orange"],
        specs: [{ label: "ত্বকের ধরন", value: "সব ধরনের ত্বক" }],
      },
      {
        name: "Niacinamide Serum",
        nameBn: "নিয়াসিনামাইড সিরাম",
        colors: ["White"],
        specs: [{ label: "ত্বকের ধরন", value: "তৈলাক্ত ও ব্রণপ্রবণ" }],
      },
      {
        name: "Aloe Gel Moisturizer",
        nameBn: "অ্যালোভেরা জেল ময়েশ্চারাইজার",
        colors: ["Green"],
        specs: [{ label: "ত্বকের ধরন", value: "শুষ্ক ও সংবেদনশীল" }],
      },
      {
        name: "Sunscreen SPF 50",
        nameBn: "সানস্ক্রিন SPF ৫০",
        colors: ["Sky Blue"],
        specs: [{ label: "সুরক্ষা", value: "SPF 50 PA++++" }],
      },
      {
        name: "Rose Water Toner",
        nameBn: "রোজ ওয়াটার টোনার",
        colors: ["Pink"],
        specs: [{ label: "ত্বকের ধরন", value: "সব ধরনের ত্বক" }],
      },
      {
        name: "Gentle Face Wash",
        nameBn: "জেন্টল ফেস ওয়াশ",
        colors: ["Teal"],
        specs: [{ label: "ত্বকের ধরন", value: "সংবেদনশীল ত্বক" }],
      },
    ],
  },
  {
    category: "earrings",
    shape: "earrings",
    brand: "chandrika-jewels",
    sizes: [],
    price: [220, 950],
    description:
      "হালকা ওজনের, সারাদিন পরে আরাম। পানি ও পারফিউম থেকে দূরে রাখুন, ব্যবহারের পর বক্সে রাখুন।",
    specs: [
      { label: "ম্যাটেরিয়াল", value: "ব্রাস (পিতল)" },
      { label: "ত্বকের জন্য", value: "নিকেল-মুক্ত" },
    ],
    items: [
      {
        name: "Jhumka Earrings",
        nameBn: "ঝুমকা কানের দুল",
        colors: ["Gold", "Oxidized"],
        specs: [
          { label: "প্লেটিং", value: "গোল্ড/অক্সিডাইজড" },
          { label: "ওজন", value: "প্রতি জোড়া ১৮ g" },
        ],
      },
      {
        name: "Pearl Drop Earrings",
        nameBn: "পার্ল ড্রপ কানের দুল",
        colors: ["Gold", "Silver"],
        specs: [{ label: "পাথর", value: "কৃত্রিম মুক্তা" }],
      },
      {
        name: "Chandbali Earrings",
        nameBn: "চাঁদবালি কানের দুল",
        colors: ["Gold"],
        specs: [{ label: "পাথর", value: "কুন্দন ও মুক্তা" }],
      },
      {
        name: "Daily Stud Set",
        nameBn: "ডেইলি স্টাড সেট (৬ জোড়া)",
        colors: ["Silver", "Rose Gold"],
        specs: [{ label: "ম্যাটেরিয়াল", value: "স্টেইনলেস স্টিল" }],
      },
      {
        name: "Terracotta Earrings",
        nameBn: "টেরাকোটা কানের দুল",
        colors: ["Orange", "Maroon"],
        specs: [{ label: "ম্যাটেরিয়াল", value: "হাতে তৈরি টেরাকোটা" }],
      },
    ],
  },
  {
    category: "necklace-set",
    shape: "necklace",
    brand: "chandrika-jewels",
    sizes: [],
    price: [750, 3600],
    description: "গলার হার ও কানের দুল একসাথে সেট। উপহারের বক্সসহ পাঠানো হয়।",
    specs: [
      { label: "সেটে আছে", value: "গলার হার + এক জোড়া কানের দুল" },
      { label: "ম্যাটেরিয়াল", value: "ব্রাস (পিতল)" },
    ],
    items: [
      {
        name: "Kundan Bridal Set",
        nameBn: "কুন্দন ব্রাইডাল সেট",
        colors: ["Gold"],
        specs: [{ label: "প্লেটিং", value: "২২ ক্যারেট গোল্ড প্লেটেড" }],
      },
      {
        name: "Pearl Choker Set",
        nameBn: "পার্ল চোকার সেট",
        colors: ["Gold", "Silver"],
        specs: [{ label: "পাথর", value: "কৃত্রিম মুক্তা" }],
      },
      {
        name: "Oxidized Tribal Set",
        nameBn: "অক্সিডাইজড ট্রাইবাল সেট",
        colors: ["Oxidized"],
        specs: [{ label: "প্লেটিং", value: "অক্সিডাইজড সিলভার" }],
      },
      {
        name: "Minimal Pendant Set",
        nameBn: "মিনিমাল পেনডেন্ট সেট",
        colors: ["Rose Gold", "Silver"],
        specs: [{ label: "ম্যাটেরিয়াল", value: "স্টেইনলেস স্টিল" }],
      },
      {
        name: "Stone Party Set",
        nameBn: "স্টোন পার্টি সেট",
        colors: ["Gold"],
        specs: [{ label: "পাথর", value: "AD স্টোন" }],
      },
    ],
  },
  {
    category: "bangles",
    shape: "bangles",
    brand: "chandrika-jewels",
    sizes: ["2.4", "2.6", "2.8"],
    price: [320, 1600],
    description:
      "চুড়ির সাইজ ইঞ্চিতে (২.৪ ছোট, ২.৬ মাঝারি, ২.৮ বড়)। নিজের মাপ না জানলে একটি পুরোনো চুড়ির ভেতরের ব্যাস মেপে নিন।",
    specs: [
      { label: "সংখ্যা", value: "সেটে ৪টি (২ হাতের জন্য)" },
      { label: "ম্যাটেরিয়াল", value: "ব্রাস (পিতল)" },
    ],
    items: [
      {
        name: "Gold Plated Bangles",
        nameBn: "গোল্ড প্লেটেড চুড়ি",
        colors: ["Gold"],
        specs: [{ label: "প্লেটিং", value: "গোল্ড প্লেটেড" }],
      },
      {
        name: "Stone Work Bala",
        nameBn: "স্টোনের কাজ করা বালা",
        colors: ["Gold", "Rose Gold"],
        specs: [{ label: "সংখ্যা", value: "সেটে ২টি বালা" }],
      },
      {
        name: "Glass Churi Set",
        nameBn: "কাঁচের চুড়ি সেট",
        colors: ["Red", "Green", "Purple"],
        specs: [
          { label: "ম্যাটেরিয়াল", value: "কাঁচ" },
          { label: "সংখ্যা", value: "সেটে ২৪টি" },
        ],
      },
      {
        name: "Oxidized Kada",
        nameBn: "অক্সিডাইজড কড়া",
        colors: ["Oxidized"],
        specs: [{ label: "সংখ্যা", value: "সেটে ২টি" }],
      },
    ],
  },
];

// ───────── ছবি (SVG) ─────────

function shapeSvg(shape: Shape, fill: string): string {
  const stroke = "rgba(0,0,0,0.18)";
  const s = `fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"`;
  const gold = "#c9a227";
  switch (shape) {
    case "fabric": // ভাঁজ করা তিন টুকরো কাপড়
      return `<rect x="85" y="300" width="230" height="70" rx="10" fill="${fill}" opacity="0.55" stroke="${stroke}" stroke-width="3"/>
        <rect x="95" y="230" width="210" height="70" rx="10" fill="${fill}" opacity="0.8" stroke="${stroke}" stroke-width="3"/>
        <rect x="105" y="160" width="190" height="70" rx="10" ${s}/>
        ${[135, 175, 215, 255].map((x) => `<circle cx="${x}" cy="195" r="7" fill="rgba(255,255,255,0.55)"/>`).join("")}
        <path d="M105 215 L295 215" stroke="rgba(255,255,255,0.5)" stroke-width="5"/>
        <path d="M85 385 L315 385" stroke="rgba(0,0,0,0.08)" stroke-width="6"/>`;
    case "lipstick":
      return `<rect x="160" y="250" width="80" height="170" rx="10" fill="#1e1b24" stroke="${stroke}" stroke-width="3"/>
        <rect x="168" y="215" width="64" height="40" rx="6" fill="${gold}"/>
        <path d="M176 215 L176 120 Q176 95 224 80 L224 215 Z" ${s}/>`;
    case "bottle":
      return `<rect x="135" y="170" width="130" height="250" rx="26" ${s}/>
        <rect x="170" y="110" width="60" height="62" rx="8" fill="#e9e4da" stroke="${stroke}" stroke-width="3"/>
        <rect x="190" y="70" width="20" height="42" rx="6" fill="#2b2a30"/>
        <rect x="155" y="250" width="90" height="90" rx="10" fill="rgba(255,255,255,0.75)"/>
        <path d="M172 285 L228 285 M172 305 L214 305" stroke="${fill}" stroke-width="6" stroke-linecap="round"/>`;
    case "compact":
      return `<circle cx="200" cy="265" r="120" fill="#2b2a30" stroke="${stroke}" stroke-width="3"/>
        <circle cx="200" cy="265" r="98" ${s}/>
        <circle cx="200" cy="265" r="98" fill="url(#shine)" opacity="0.5"/>
        <defs><radialGradient id="shine" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
    case "earrings": {
      const drop = (
        cx: number,
      ) => `<circle cx="${cx}" cy="120" r="12" fill="none" stroke="${fill}" stroke-width="6"/>
        <path d="M${cx - 55} 250 Q${cx} 150 ${cx + 55} 250 Z" ${s}/>
        ${[-40, -20, 0, 20, 40].map((d) => `<circle cx="${cx + d}" cy="${262 + Math.abs(d) * -0.2}" r="7" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`).join("")}
        <path d="M${cx} 132 L${cx} 170" stroke="${fill}" stroke-width="5"/>`;
      return drop(135) + drop(265);
    }
    case "necklace":
      return `<path d="M95 120 Q200 360 305 120" fill="none" stroke="${fill}" stroke-width="10" stroke-linecap="round"/>
        ${Array.from({ length: 9 }, (_, i) => {
          const t = (i + 1) / 10;
          const x = (1 - t) * (1 - t) * 95 + 2 * (1 - t) * t * 200 + t * t * 305;
          const y = (1 - t) * (1 - t) * 120 + 2 * (1 - t) * t * 360 + t * t * 120;
          return `<circle cx="${x.toFixed(1)}" cy="${(y + 8).toFixed(1)}" r="${i === 4 ? 26 : 11}" ${s}/>`;
        }).join("")}
        <circle cx="200" cy="252" r="12" fill="#b8312f"/>`;
    case "bangles":
      return [0, 1, 2, 3]
        .map(
          (
            i,
          ) => `<ellipse cx="200" cy="${170 + i * 55}" rx="125" ry="42" fill="none" stroke="${fill}" stroke-width="16"/>
          <ellipse cx="200" cy="${170 + i * 55}" rx="125" ry="42" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="3" stroke-dasharray="4 10"/>`,
        )
        .join("");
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
  }
}

export function productSvg(shape: Shape, colorHex: string, label: string): string {
  // হালকা পটভূমি (রঙের ৮৮% সাদা মিশিয়ে), নিচে ছোট লেবেল।
  // ১৬০০×২০০০ — পণ্যের পাতায় মাউস রাখলে ৩ গুণ পর্যন্ত পরিষ্কার জুম
  const bg = mixWithWhite(colorHex, 0.86);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2000" viewBox="0 0 400 500">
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
