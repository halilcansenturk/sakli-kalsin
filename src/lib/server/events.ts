import "server-only";
import type { Ctx } from "./context";
import type { Queryable } from "./db";
import { AppError } from "./errors";

/**
 * Gizlilik dostu ölçüm (Bölüm 10): yalnız gün + olay + kanal başına TOPLAM sayı.
 * Çerez, kimlik, IP, kutu/hatıra kimliği, URL, e-posta veya içerik saklanmaz; üçüncü taraf yok.
 * Bu yüzden ayrıca izin istenmez (gizlilik metninde açıklanır).
 */
export const EVENTS = ["box_created", "share_clicked", "memory_submitted", "create_from_success", "email_verified", "box_opened"] as const;
export type EventName = (typeof EVENTS)[number];
export const SHARE_CHANNELS = ["x", "whatsapp", "instagram", "native", "copy", "stat"] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Tarayıcının bildirebileceği olaylar; diğerleri yalnız sunucuda, gerçek işlem başarılınca sayılır. */
const CLIENT_EVENTS: Record<string, readonly string[]> = { share_clicked: SHARE_CHANNELS, create_from_success: [""] };

/** Türkiye takvim günü (kampanya saat dilimi). */
export function eventDay(ctx: Ctx): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ctx.campaign.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ctx.now);
}

export async function countEvent(ctx: Ctx, event: EventName, channel: ShareChannel | "" = "", q: Queryable = ctx.db) {
  await q.query(
    `insert into event_counts (day, event, channel, count) values ($1, $2, $3, 1)
     on conflict (day, event, channel) do update set count = event_counts.count + 1`,
    [eventDay(ctx), event, channel],
  );
}

/** İstemciden gelen olayı doğrular: yalnız izinli olay/kanal çiftleri; başka alan kabul edilmez. */
export function parseClientEvent(body: Record<string, unknown>): { event: EventName; channel: ShareChannel | "" } {
  const keys = Object.keys(body);
  const event = body.event;
  const channel = body.channel === undefined ? "" : body.channel;
  if (keys.some((k) => k !== "event" && k !== "channel")) throw new AppError("invalid_input", { event: "invalid" });
  if (typeof event !== "string" || typeof channel !== "string" || !CLIENT_EVENTS[event]?.includes(channel)) {
    throw new AppError("invalid_input", { event: "invalid" });
  }
  return { event: event as EventName, channel: channel as ShareChannel | "" };
}

export type EventRow = { day: string; event: EventName; channel: string; count: number };

export async function recentEvents(ctx: Ctx, days = 14): Promise<EventRow[]> {
  return ctx.db.query<EventRow>(
    `select to_char(day, 'YYYY-MM-DD') as day, event, channel, count from event_counts
      where day >= ($1::date - $2::int) order by day, event, channel`,
    [eventDay(ctx), days - 1],
  );
}
