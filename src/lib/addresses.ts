import { prisma } from "@/lib/prisma";
import { findDistrict } from "@/data/bd-districts";

/** একজন কাস্টমার সর্বোচ্চ এতগুলো ঠিকানা রাখতে পারবেন */
export const MAX_ADDRESSES = 10;

export type SavedAddress = {
  id: string;
  name: string;
  phone: string;
  district: string;
  districtBn: string;
  dhakaArea: "city" | "outskirts" | null;
  area: string;
  address: string;
  isDefault: boolean;
};

/** ডিফল্টটা আগে, তারপর নতুনগুলো */
export async function listAddresses(userId: string): Promise<SavedAddress[]> {
  const rows = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    take: MAX_ADDRESSES,
  });
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    phone: a.phone,
    district: a.district,
    districtBn: findDistrict(a.district)?.nameBn ?? a.district,
    dhakaArea: a.dhakaArea === "city" || a.dhakaArea === "outskirts" ? a.dhakaArea : null,
    area: a.upazila,
    address: a.fullAddress,
    isDefault: a.isDefault,
  }));
}
