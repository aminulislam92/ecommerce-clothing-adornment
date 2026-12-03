// বাংলাদেশের ৮ বিভাগ ও ৬৪ জেলা। উপজেলা/থানা কাস্টমার নিজে লেখেন (কুরিয়ার এরিয়া পরে কুরিয়ার API থেকে)।
// ডেলিভারি জোন: ঢাকা জেলা → কাস্টমার বাছাই করেন (সিটি / আশেপাশে), গাজীপুর ও নারায়ণগঞ্জ → আশেপাশে, বাকি সব → বাইরে।

export type District = { name: string; nameBn: string; division: string };

export const DIVISIONS: Record<string, string> = {
  Dhaka: "ঢাকা",
  Chattogram: "চট্টগ্রাম",
  Rajshahi: "রাজশাহী",
  Khulna: "খুলনা",
  Barishal: "বরিশাল",
  Sylhet: "সিলেট",
  Rangpur: "রংপুর",
  Mymensingh: "ময়মনসিংহ",
};

export const DISTRICTS: District[] = [
  // ঢাকা বিভাগ (১৩)
  { name: "Dhaka", nameBn: "ঢাকা", division: "Dhaka" },
  { name: "Gazipur", nameBn: "গাজীপুর", division: "Dhaka" },
  { name: "Narayanganj", nameBn: "নারায়ণগঞ্জ", division: "Dhaka" },
  { name: "Narsingdi", nameBn: "নরসিংদী", division: "Dhaka" },
  { name: "Manikganj", nameBn: "মানিকগঞ্জ", division: "Dhaka" },
  { name: "Munshiganj", nameBn: "মুন্সীগঞ্জ", division: "Dhaka" },
  { name: "Tangail", nameBn: "টাঙ্গাইল", division: "Dhaka" },
  { name: "Kishoreganj", nameBn: "কিশোরগঞ্জ", division: "Dhaka" },
  { name: "Faridpur", nameBn: "ফরিদপুর", division: "Dhaka" },
  { name: "Gopalganj", nameBn: "গোপালগঞ্জ", division: "Dhaka" },
  { name: "Madaripur", nameBn: "মাদারীপুর", division: "Dhaka" },
  { name: "Rajbari", nameBn: "রাজবাড়ী", division: "Dhaka" },
  { name: "Shariatpur", nameBn: "শরীয়তপুর", division: "Dhaka" },
  // চট্টগ্রাম বিভাগ (১১)
  { name: "Chattogram", nameBn: "চট্টগ্রাম", division: "Chattogram" },
  { name: "Cox's Bazar", nameBn: "কক্সবাজার", division: "Chattogram" },
  { name: "Cumilla", nameBn: "কুমিল্লা", division: "Chattogram" },
  { name: "Brahmanbaria", nameBn: "ব্রাহ্মণবাড়িয়া", division: "Chattogram" },
  { name: "Chandpur", nameBn: "চাঁদপুর", division: "Chattogram" },
  { name: "Feni", nameBn: "ফেনী", division: "Chattogram" },
  { name: "Noakhali", nameBn: "নোয়াখালী", division: "Chattogram" },
  { name: "Lakshmipur", nameBn: "লক্ষ্মীপুর", division: "Chattogram" },
  { name: "Khagrachhari", nameBn: "খাগড়াছড়ি", division: "Chattogram" },
  { name: "Rangamati", nameBn: "রাঙ্গামাটি", division: "Chattogram" },
  { name: "Bandarban", nameBn: "বান্দরবান", division: "Chattogram" },
  // রাজশাহী বিভাগ (৮)
  { name: "Rajshahi", nameBn: "রাজশাহী", division: "Rajshahi" },
  { name: "Bogura", nameBn: "বগুড়া", division: "Rajshahi" },
  { name: "Pabna", nameBn: "পাবনা", division: "Rajshahi" },
  { name: "Sirajganj", nameBn: "সিরাজগঞ্জ", division: "Rajshahi" },
  { name: "Natore", nameBn: "নাটোর", division: "Rajshahi" },
  { name: "Naogaon", nameBn: "নওগাঁ", division: "Rajshahi" },
  { name: "Chapainawabganj", nameBn: "চাঁপাইনবাবগঞ্জ", division: "Rajshahi" },
  { name: "Joypurhat", nameBn: "জয়পুরহাট", division: "Rajshahi" },
  // খুলনা বিভাগ (১০)
  { name: "Khulna", nameBn: "খুলনা", division: "Khulna" },
  { name: "Jashore", nameBn: "যশোর", division: "Khulna" },
  { name: "Satkhira", nameBn: "সাতক্ষীরা", division: "Khulna" },
  { name: "Bagerhat", nameBn: "বাগেরহাট", division: "Khulna" },
  { name: "Kushtia", nameBn: "কুষ্টিয়া", division: "Khulna" },
  { name: "Jhenaidah", nameBn: "ঝিনাইদহ", division: "Khulna" },
  { name: "Magura", nameBn: "মাগুরা", division: "Khulna" },
  { name: "Narail", nameBn: "নড়াইল", division: "Khulna" },
  { name: "Chuadanga", nameBn: "চুয়াডাঙ্গা", division: "Khulna" },
  { name: "Meherpur", nameBn: "মেহেরপুর", division: "Khulna" },
  // বরিশাল বিভাগ (৬)
  { name: "Barishal", nameBn: "বরিশাল", division: "Barishal" },
  { name: "Bhola", nameBn: "ভোলা", division: "Barishal" },
  { name: "Patuakhali", nameBn: "পটুয়াখালী", division: "Barishal" },
  { name: "Pirojpur", nameBn: "পিরোজপুর", division: "Barishal" },
  { name: "Jhalokathi", nameBn: "ঝালকাঠি", division: "Barishal" },
  { name: "Barguna", nameBn: "বরগুনা", division: "Barishal" },
  // সিলেট বিভাগ (৪)
  { name: "Sylhet", nameBn: "সিলেট", division: "Sylhet" },
  { name: "Moulvibazar", nameBn: "মৌলভীবাজার", division: "Sylhet" },
  { name: "Habiganj", nameBn: "হবিগঞ্জ", division: "Sylhet" },
  { name: "Sunamganj", nameBn: "সুনামগঞ্জ", division: "Sylhet" },
  // রংপুর বিভাগ (৮)
  { name: "Rangpur", nameBn: "রংপুর", division: "Rangpur" },
  { name: "Dinajpur", nameBn: "দিনাজপুর", division: "Rangpur" },
  { name: "Kurigram", nameBn: "কুড়িগ্রাম", division: "Rangpur" },
  { name: "Gaibandha", nameBn: "গাইবান্ধা", division: "Rangpur" },
  { name: "Nilphamari", nameBn: "নীলফামারী", division: "Rangpur" },
  { name: "Lalmonirhat", nameBn: "লালমনিরহাট", division: "Rangpur" },
  { name: "Thakurgaon", nameBn: "ঠাকুরগাঁও", division: "Rangpur" },
  { name: "Panchagarh", nameBn: "পঞ্চগড়", division: "Rangpur" },
  // ময়মনসিংহ বিভাগ (৪)
  { name: "Mymensingh", nameBn: "ময়মনসিংহ", division: "Mymensingh" },
  { name: "Jamalpur", nameBn: "জামালপুর", division: "Mymensingh" },
  { name: "Sherpur", nameBn: "শেরপুর", division: "Mymensingh" },
  { name: "Netrokona", nameBn: "নেত্রকোণা", division: "Mymensingh" },
];

export const SUB_DHAKA_DISTRICTS = ["Gazipur", "Narayanganj"];

export function findDistrict(name: string) {
  return DISTRICTS.find((d) => d.name === name) ?? null;
}

/** জেলা + (ঢাকা হলে) কাস্টমারের বাছাই থেকে ডেলিভারি জোন */
export function zoneFor(district: string, dhakaArea?: "city" | "outskirts") {
  if (district === "Dhaka") return dhakaArea === "outskirts" ? "SUB_DHAKA" : "INSIDE_DHAKA";
  if (SUB_DHAKA_DISTRICTS.includes(district)) return "SUB_DHAKA";
  return "OUTSIDE_DHAKA";
}
