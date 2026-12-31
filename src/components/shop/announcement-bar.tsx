import { connection } from "next/server";
import { liveAnnouncements } from "@/lib/offers";
import { AnnouncementTicker } from "@/components/shop/announcement-ticker";

const nowMs = () => Date.now();

// দোকানের একদম উপরে স্ক্রলিং অফার — তারিখ মিলিয়ে (সার্ভারে) শুধু আজকের মেসেজ
export async function AnnouncementBar() {
  await connection();
  const s = await liveAnnouncements();
  if (!s) return null;
  const now = nowMs();
  const items = s.items.filter(
    (i) =>
      (!i.startsAt || Date.parse(i.startsAt) <= now) && (!i.endsAt || Date.parse(i.endsAt) > now),
  );
  if (!items.length) return null;
  return (
    <AnnouncementTicker
      items={items.map((i) => ({ id: i.id, text: i.text, href: i.href, code: i.code }))}
      speed={s.speed}
      bg={s.bg}
      fg={s.fg}
    />
  );
}
