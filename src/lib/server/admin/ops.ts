import "server-only";
import { recentEvents } from "../events";
import { recentErrors } from "../monitoring";
import { campaignId, accepting, unlocked, type Ctx } from "../context";
import { AppError } from "../errors";
import { purgeBox } from "../boxes";
import type { Queryable } from "../db";
import { normalizeEmail } from "../email";
import { tombstoneMemory } from "../memories";
import { flushDeletions } from "../uploads";
import { getSettings, SETTING_KEYS, type SettingKey, type Settings } from "../settings";
import { isValidSlug } from "../slug";
import { hmac, randomToken } from "../crypto";
import { normalizeSongUrl } from "@/lib/validation/memory";
import { audit, hasRole, isRole, reauth, type Admin, type Role } from "./auth";

/**
 * Yönetici işlemleri (Bölüm 11.1). Her fonksiyon rolü SUNUCUDA kontrol eder:
 * - viewer: yalnız toplu sayılar (dashboard).
 * - moderator: şikâyet kuyruğu, gerekçeli içerik görüntüleme, karantina/kaldırma, kutu askıya alma.
 * - super_admin: işletme anahtarları, kutu silme, yönetici/rol yönetimi, işlem geçmişi.
 * Hassas işlemler (silme, rol değişimi, yönetici kapatma) yeniden TOTP ister.
 * İçerik varsayılan gizlidir; görüntüleme gerekçeyle audit'e yazılır. Toplu içerik/kişisel veri dışa aktarımı yok.
 */

function need(a: Admin, role: Role) {
  if (!hasRole(a, role)) throw new AppError("forbidden");
}

function reasonOf(v: unknown, min = 5): string {
  if (typeof v !== "string") throw new AppError("invalid_input", { reason: "required" });
  const t = v.normalize("NFC").trim();
  if ([...t].length < min) throw new AppError("invalid_input", { reason: "required" });
  if ([...t].length > 500) throw new AppError("invalid_input", { reason: "tooLong" });
  return t;
}

const offsetOf = (cursor: unknown) => (typeof cursor === "string" && /^\d{1,6}$/.test(cursor) ? Number(cursor) : 0);
const PAGE = 30;

/* ---------------- Dashboard ---------------- */

export type Dashboard = {
  campaign: { key: string; unlockAt: string; deleteAt: string; accepting: boolean; unlocked: boolean };
  boxes: { total: number; active: number; suspended: number; public: number; closed: number };
  memories: { active: number; quarantined: number; deleted: number; message: number; song: number; audio: number; photo: number; edits: number; audioMinutes: number };
  daily: { day: string; boxes: number; memories: number }[];
  /** Son 14 gün olay toplamları (gizlilik dostu sayaçlar; kanal kırılımıyla). */
  events: { event: string; channel: string; count: number }[];
  reports: { open: number; reviewing: number; resolved: number; dismissed: number; system: number };
  email: { withEmail: number; verified: number; optIn: number; outbox: Record<string, number>; failedReasons: Record<string, number>; suppressed: number };
  system: {
    mediaFiles: number;
    mediaBytes: number;
    pendingUploads: number;
    deletionQueue: number;
    heartbeats: { job: string; lastRunAt: string; lastResult: string | null }[];
    /** Son 7 gün beklenmeyen sunucu hataları (rota kalıbı başına; kişisel veri yok). */
    errors: { route: string; kind: string; count: number; lastAt: string; lastDigest: string | null }[];
    admins: number;
  };
  settings: Settings;
};

export async function getDashboard(ctx: Ctx, admin: Admin): Promise<Dashboard> {
  need(admin, "viewer");
  const cid = await campaignId(ctx);
  const q = ctx.db;
  const [b] = await q.query<Dashboard["boxes"]>(
    `select count(*)::int as total,
            count(*) filter (where status = 'active')::int as active,
            count(*) filter (where status = 'suspended')::int as suspended,
            count(*) filter (where visibility = 'public')::int as public,
            count(*) filter (where not accepting_memories)::int as closed
       from boxes where campaign_id = $1`,
    [cid],
  );
  const [m] = await q.query<Omit<Dashboard["memories"], "audioMinutes"> & { audio_ms: number }>(
    `select count(*) filter (where m.status = 'active')::int as active,
            count(*) filter (where m.status = 'quarantined')::int as quarantined,
            count(*) filter (where m.status = 'deleted')::int as deleted,
            count(*) filter (where m.status = 'active' and m.message is not null)::int as message,
            count(*) filter (where m.status = 'active' and m.song_url is not null)::int as song,
            count(*) filter (where m.status = 'active' and m.audio_asset_id is not null)::int as audio,
            count(*) filter (where m.status = 'active' and m.photo_asset_id is not null)::int as photo,
            coalesce(sum(m.edit_count), 0)::int as edits,
            coalesce(sum(a.duration_ms) filter (where m.status = 'active'), 0)::int as audio_ms
       from memories m join boxes bx on bx.id = m.box_id
       left join media_assets a on a.id = m.audio_asset_id
      where bx.campaign_id = $1`,
    [cid],
  );
  const since = new Date(ctx.now.getTime() - 14 * 86400_000);
  const tz = ctx.campaign.timeZone;
  const daily = await q.query<{ day: string; boxes: number; memories: number }>(
    `with d as (
       select to_char(created_at at time zone $2, 'YYYY-MM-DD') as day, 1 as b, 0 as m from boxes where campaign_id = $1 and created_at >= $3
       union all
       select to_char(m.created_at at time zone $2, 'YYYY-MM-DD'), 0, 1 from memories m join boxes bx on bx.id = m.box_id
        where bx.campaign_id = $1 and m.created_at >= $3)
     select day, sum(b)::int as boxes, sum(m)::int as memories from d group by day order by day`,
    [cid, tz, since],
  );
  const [r] = await q.query<Dashboard["reports"]>(
    `select count(*) filter (where status = 'open')::int as open,
            count(*) filter (where status = 'reviewing')::int as reviewing,
            count(*) filter (where status = 'resolved')::int as resolved,
            count(*) filter (where status = 'dismissed')::int as dismissed,
            count(*) filter (where reporter_kind = 'system' and status in ('open', 'reviewing'))::int as system
       from reports`,
  );
  const [e] = await q.query<{ with_email: number; verified: number; opt_in: number }>(
    `select count(*)::int as with_email, count(verified_at)::int as verified,
            count(*) filter (where verified_at is not null and reminder_opt_in)::int as opt_in from box_emails`,
  );
  const failedReasons = Object.fromEntries(
    (
      await q.query<{ code: string; n: number }>(
        "select coalesce(last_error_code, 'bilinmiyor') as code, count(*)::int as n from email_outbox where status = 'failed' group by 1",
      )
    ).map((x) => [x.code, x.n]),
  );
  const outbox = Object.fromEntries(
    (await q.query<{ status: string; n: number }>("select status, count(*)::int as n from email_outbox group by status")).map((x) => [x.status, x.n]),
  );
  const [sup] = await q.query<{ n: number }>("select count(*)::int as n from email_suppressions");
  const [media] = await q.query<{ n: number; bytes: string }>("select count(*)::int as n, coalesce(sum(size_bytes), 0)::bigint as bytes from media_assets");
  const [pend] = await q.query<{ n: number }>("select count(*)::int as n from upload_intents where status = 'pending'");
  const [del] = await q.query<{ n: number }>("select count(*)::int as n from storage_deletions");
  const hb = await q.query<{ job: string; last_run_at: Date; last_result: string | null }>("select job, last_run_at, last_result from cron_heartbeats order by job");
  const [adm] = await q.query<{ n: number }>("select count(*)::int as n from admin_users where disabled_at is null");
  return {
    campaign: { key: ctx.campaign.key, unlockAt: ctx.campaign.unlockAt, deleteAt: ctx.campaign.deleteAt, accepting: accepting(ctx), unlocked: unlocked(ctx) },
    boxes: b,
    memories: { ...m, audioMinutes: Math.round(m.audio_ms / 6000) / 10 },
    daily,
    events: await eventTotals(ctx),
    reports: r,
    email: { withEmail: e.with_email, verified: e.verified, optIn: e.opt_in, outbox, failedReasons, suppressed: sup.n },
    system: {
      mediaFiles: media.n,
      mediaBytes: Number(media.bytes),
      pendingUploads: pend.n,
      deletionQueue: del.n,
      heartbeats: hb.map((x) => ({ job: x.job, lastRunAt: new Date(x.last_run_at).toISOString(), lastResult: x.last_result })),
      errors: await recentErrors(q, ctx.now),
      admins: adm.n,
    },
    settings: await getSettings(q),
  };
}

/* ---------------- Şikâyet ve moderasyon ---------------- */

export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";
const STATUSES: ReportStatus[] = ["open", "reviewing", "resolved", "dismissed"];

export type ReportRow = {
  id: string;
  status: ReportStatus;
  reporterKind: "owner" | "public" | "system";
  reason: string;
  details: string | null;
  priority: number;
  createdAt: string;
  assignedTo: string | null;
  decision: string | null;
  boxSlug: string;
  memoryStatus: string;
};

export async function listReports(ctx: Ctx, admin: Admin, status: unknown, cursor: unknown) {
  need(admin, "moderator");
  const st = STATUSES.includes(status as ReportStatus) ? (status as ReportStatus) : "open";
  const off = offsetOf(cursor);
  const rows = await ctx.db.query<{
    id: string; status: ReportStatus; reporter_kind: ReportRow["reporterKind"]; reason: string; details: string | null; priority: number;
    created_at: Date; assigned_email: string | null; decision: string | null; public_slug: string; memory_status: string;
  }>(
    `select r.id, r.status, r.reporter_kind, r.reason, r.details, r.priority, r.created_at, u.email as assigned_email, r.decision,
            b.public_slug, m.status as memory_status
       from reports r join boxes b on b.id = r.box_id join memories m on m.id = r.memory_id
       left join admin_users u on u.id = r.assigned_to
      where r.status = $1
      order by r.priority, r.created_at
      offset $2 limit ${PAGE + 1}`,
    [st, off],
  );
  return {
    status: st,
    reports: rows.slice(0, PAGE).map<ReportRow>((x) => ({
      id: x.id, status: x.status, reporterKind: x.reporter_kind, reason: x.reason, details: x.details, priority: x.priority,
      createdAt: new Date(x.created_at).toISOString(), assignedTo: x.assigned_email, decision: x.decision, boxSlug: x.public_slug, memoryStatus: x.memory_status,
    })),
    nextCursor: rows.length > PAGE ? String(off + PAGE) : null,
  };
}

async function reportTarget(ctx: Ctx, reportId: unknown) {
  if (typeof reportId !== "string" || !/^[0-9a-f-]{36}$/i.test(reportId)) throw new AppError("not_found");
  const [r] = await ctx.db.query<{ id: string; memory_id: string; box_id: string; status: ReportStatus; memory_status: string }>(
    `select r.id, r.memory_id, r.box_id, r.status, m.status as memory_status
       from reports r join memories m on m.id = r.memory_id where r.id = $1`,
    [reportId],
  );
  if (!r) throw new AppError("not_found");
  return r;
}

export async function claimReport(ctx: Ctx, admin: Admin, reportId: unknown) {
  need(admin, "moderator");
  const r = await reportTarget(ctx, reportId);
  if (r.status !== "open" && r.status !== "reviewing") throw new AppError("invalid_input", { status: "closed" });
  await ctx.db.tx(async (q) => {
    await q.query("update reports set status = 'reviewing', assigned_to = $2 where id = $1", [r.id, admin.id]);
    await audit(q, ctx, admin.id, "report_claimed", { kind: "report", id: r.id });
  });
}

export type ReportedContent = {
  senderName: string | null;
  message: string | null;
  songUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  songNote: string | null;
  audioId: string | null;
  photoId: string | null;
  memoryStatus: string;
  otherReports: number;
};

/**
 * Şikâyet edilen içeriği görüntüleme: yalnız moderatör, yalnız gerekçeyle; her görüntüleme
 * audit'e yazılır. Silinmiş (tombstone) hatıranın içeriği zaten yoktur.
 */
export async function viewReportedContent(ctx: Ctx, admin: Admin, reportId: unknown, reason: unknown): Promise<ReportedContent> {
  need(admin, "moderator");
  const why = reasonOf(reason);
  const r = await reportTarget(ctx, reportId);
  const [m] = await ctx.db.query<{
    sender_name: string | null; message: string | null; song_url: string | null; song_title: string | null; artist_name: string | null;
    song_note: string | null; audio_asset_id: string | null; photo_asset_id: string | null; status: string; others: number;
  }>(
    `select m.sender_name, m.message, m.song_url, m.song_title, m.artist_name, m.song_note, m.audio_asset_id, m.photo_asset_id, m.status,
            (select count(*)::int from reports x where x.memory_id = m.id and x.id <> $2) as others
       from memories m where m.id = $1`,
    [r.memory_id, r.id],
  );
  await audit(ctx.db, ctx, admin.id, "content_view", { kind: "report", id: r.id }, why);
  return {
    senderName: m.sender_name, message: m.message, songUrl: m.song_url, songTitle: m.song_title, artistName: m.artist_name, songNote: m.song_note,
    audioId: m.audio_asset_id, photoId: m.photo_asset_id, memoryStatus: m.status, otherReports: m.others,
  };
}

/** Yönetici medya erişimi: dosya şikâyetli hatıraya ait olmalı ve bu yönetici son 2 saatte gerekçeyle görüntülemiş olmalı. */
export async function authorizeAdminMedia(ctx: Ctx, admin: Admin, reportId: unknown, assetId: unknown) {
  need(admin, "moderator");
  const r = await reportTarget(ctx, reportId);
  if (typeof assetId !== "string" || !/^[0-9a-f-]{36}$/i.test(assetId)) throw new AppError("not_found");
  const [row] = await ctx.db.query<{ path: string; mime: string; size: number }>(
    `select a.storage_path as path, a.mime_type as mime, a.size_bytes as size from media_assets a
       join memories m on (m.audio_asset_id = a.id or m.photo_asset_id = a.id)
      where a.id = $1 and m.id = $2`,
    [assetId, r.memory_id],
  );
  if (!row) throw new AppError("not_found");
  const [seen] = await ctx.db.query(
    "select 1 from admin_audit where admin_id = $1 and action = 'content_view' and target_id = $2 and created_at > $3 limit 1",
    [admin.id, r.id, new Date(ctx.now.getTime() - 2 * 3600_000)],
  );
  if (!seen) throw new AppError("forbidden");
  await audit(ctx.db, ctx, admin.id, "media_view", { kind: "report", id: r.id });
  return row;
}

export type Decision = "dismissed" | "quarantined" | "removed" | "restored";
const DECISIONS: Decision[] = ["dismissed", "quarantined", "removed", "restored"];

/**
 * Karar: hatıranın açık/incelemedeki tüm şikâyetleri birlikte kapanır.
 * - dismissed: içerik uygun; hatıra (izinliyse) herkese açık görünüme geri döner.
 * - quarantined: hatıra herkesten (sahip dahil) gizlenir; geri alınabilir.
 * - restored: karantinadaki hatıra geri gelir.
 * - removed: içerik ve dosyalar kalıcı silinir (tombstone).
 */
export async function decideReport(ctx: Ctx, admin: Admin, reportId: unknown, decision: unknown, reason: unknown) {
  need(admin, "moderator");
  if (!DECISIONS.includes(decision as Decision)) throw new AppError("invalid_input", { decision: "invalid" });
  const d = decision as Decision;
  const why = reasonOf(reason);
  const r = await reportTarget(ctx, reportId);
  let paths: string[] = [];
  await ctx.db.tx(async (q) => {
    const [m] = await q.query<{ status: string }>("select status from memories where id = $1 for update", [r.memory_id]);
    if (m.status === "deleted") throw new AppError("invalid_input", { decision: "alreadyDeleted" });
    if (d === "restored" && m.status !== "quarantined") throw new AppError("invalid_input", { decision: "notQuarantined" });
    if (d === "quarantined") await q.query("update memories set status = 'quarantined' where id = $1", [r.memory_id]);
    if (d === "restored") await q.query("update memories set status = 'active' where id = $1", [r.memory_id]);
    if (d === "removed") {
      paths = (await tombstoneMemory(ctx, q, r.memory_id)) ?? [];
    }
    // dismissed/restored: içerik uygun bulundu → şikâyetler "dismissed" (herkese açık görünüm geri gelir).
    const closeAs = d === "dismissed" || d === "restored" ? "dismissed" : "resolved";
    const scope = d === "restored" ? "status in ('open', 'reviewing', 'resolved')" : "status in ('open', 'reviewing')";
    await q.query(
      `update reports set status = $2, resolved_at = coalesce(resolved_at, $3), decision = $4, decision_reason = $5, decided_by = $6
        where memory_id = $1 and (${scope} or id = $7)`,
      [r.memory_id, closeAs, ctx.now, d, why, admin.id, r.id],
    );
    await audit(q, ctx, admin.id, `report_${d}`, { kind: "report", id: r.id }, why);
  });
  if (paths.length) await flushDeletions(ctx, paths);
}

/* ---------------- Kutu yönetimi ---------------- */

export type AdminBox = {
  slug: string;
  displayName: string;
  status: "active" | "suspended";
  visibility: "private" | "public";
  accepting: boolean;
  createdAt: string;
  memories: number;
  openReports: number;
  hasEmail: boolean;
  emailVerified: boolean;
};

/** Kutu listesinin ortak sorgusu; `where` yalnız bu dosyadaki sabit metinlerden gelir, değerler parametredir. */
async function queryBoxes(q: Queryable, where: string, params: unknown[], off: number) {
  const rows = await q.query<{
    public_slug: string; display_name: string; status: AdminBox["status"]; visibility: AdminBox["visibility"]; accepting_memories: boolean;
    created_at: Date; memories: number; open_reports: number; has_email: boolean; email_verified: boolean;
  }>(
    `select b.public_slug, b.display_name, b.status, b.visibility, b.accepting_memories, b.created_at,
            (select count(*)::int from memories m where m.box_id = b.id and m.status = 'active') as memories,
            (select count(*)::int from reports r where r.box_id = b.id and r.status in ('open', 'reviewing')) as open_reports,
            e.box_id is not null as has_email, e.verified_at is not null as email_verified
       from boxes b left join box_emails e on e.box_id = b.id
      where ${where}
      order by b.created_at desc
      offset $${params.length + 1} limit ${PAGE + 1}`,
    [...params, off],
  );
  return {
    boxes: rows.slice(0, PAGE).map<AdminBox>((x) => ({
      slug: x.public_slug, displayName: x.display_name, status: x.status, visibility: x.visibility, accepting: x.accepting_memories,
      createdAt: new Date(x.created_at).toISOString(), memories: x.memories, openReports: x.open_reports,
      hasEmail: x.has_email, emailVerified: x.email_verified,
    })),
    nextCursor: rows.length > PAGE ? String(off + PAGE) : null,
  };
}

export async function listBoxes(ctx: Ctx, admin: Admin, opts: { q?: unknown; status?: unknown; cursor?: unknown }) {
  need(admin, "moderator");
  const term = typeof opts.q === "string" ? opts.q.trim().slice(0, 60) : "";
  const status = opts.status === "suspended" || opts.status === "active" ? opts.status : null;
  return queryBoxes(
    ctx.db,
    `($1 = '' or b.public_slug = $1 or b.display_name ilike '%' || replace(replace($1, '%', '\\%'), '_', '\\_') || '%')
        and ($2::text is null or b.status = $2)`,
    [term, status],
    offsetOf(opts.cursor),
  );
}

/**
 * Tam e-posta adresiyle kutu arama (erişimini kaybeden sahibe destek): yalnız super_admin, parça eşleşmesi yok.
 * Her arama denetime yazılır; adresin kendisi ne denetime ne yanıta girer. Doğrulanmamış adres sahipliği kanıtlamaz,
 * bu yüzden sonuçta `emailVerified` döner.
 */
export async function findBoxesByEmail(ctx: Ctx, admin: Admin, email: unknown, cursor?: unknown) {
  need(admin, "super_admin");
  const address = normalizeEmail(email);
  if (!address) throw new AppError("invalid_input", { email: "invalid" });
  return ctx.db.tx(async (q) => {
    const r = await queryBoxes(q, "e.email = $1", [address], offsetOf(cursor));
    await audit(q, ctx, admin.id, "box_email_search", null, null, { count: r.boxes.length });
    return r;
  });
}

async function boxIdBySlug(ctx: Ctx, slug: unknown) {
  if (!isValidSlug(slug)) throw new AppError("not_found");
  const [b] = await ctx.db.query<{ id: string }>("select id from boxes where public_slug = $1", [slug]);
  if (!b) throw new AppError("not_found");
  return b.id;
}

/** Askıya alma: kutu herkese kapanır (gönderim, görüntüleme, medya); sahip verisi silinmez. */
export async function setBoxStatus(ctx: Ctx, admin: Admin, slug: unknown, status: unknown, reason: unknown) {
  need(admin, "moderator");
  if (status !== "active" && status !== "suspended") throw new AppError("invalid_input", { status: "invalid" });
  const why = reasonOf(reason);
  const id = await boxIdBySlug(ctx, slug);
  await ctx.db.tx(async (q) => {
    await q.query("update boxes set status = $2 where id = $1", [id, status]);
    await audit(q, ctx, admin.id, status === "suspended" ? "box_suspended" : "box_reactivated", { kind: "box", id: slug as string }, why);
  });
}

export async function setBoxAccepting(ctx: Ctx, admin: Admin, slug: unknown, value: unknown, reason: unknown) {
  need(admin, "moderator");
  if (typeof value !== "boolean") throw new AppError("invalid_input", { accepting: "invalid" });
  const why = reasonOf(reason);
  const id = await boxIdBySlug(ctx, slug);
  await ctx.db.tx(async (q) => {
    await q.query("update boxes set accepting_memories = $2 where id = $1", [id, value]);
    await audit(q, ctx, admin.id, value ? "box_submissions_opened" : "box_submissions_closed", { kind: "box", id: slug as string }, why);
  });
}

/** Kutuyu kalıcı silme: yalnız super_admin, gerekçe + yeniden TOTP. */
export async function adminDeleteBox(ctx: Ctx, admin: Admin, slug: unknown, reason: unknown, code: unknown) {
  need(admin, "super_admin");
  const why = reasonOf(reason);
  const id = await boxIdBySlug(ctx, slug);
  const paths = await ctx.db.tx(async (q) => {
    await reauth(ctx, q, admin, code);
    const p = await purgeBox(q, id);
    await audit(q, ctx, admin.id, "box_deleted", { kind: "box", id: slug as string }, why);
    return p;
  });
  await flushDeletions(ctx, paths);
}

/**
 * Gizli bağlantısını kaybeden sahibe yeni gizli bağlantı: yalnız super_admin, gerekçe + yeniden TOTP.
 * Kutunun tek sahip kimliği yenilenir; eski gizli bağlantı anında geçersiz olur. Açık sahip oturumları
 * (sahibin kendi cihazı) bozulmaz. Token yalnız bu yanıtta döner, hiçbir yerde saklanmaz.
 */
export async function adminReissueOwnerLink(ctx: Ctx, admin: Admin, slug: unknown, reason: unknown, code: unknown) {
  need(admin, "super_admin");
  const why = reasonOf(reason);
  const id = await boxIdBySlug(ctx, slug);
  const token = randomToken();
  await ctx.db.tx(async (q) => {
    await reauth(ctx, q, admin, code);
    await q.query(
      `insert into box_owner_credentials (box_id, token_hash, created_at) values ($1, $2, $3)
       on conflict (box_id) do update set token_hash = excluded.token_hash, created_at = excluded.created_at, revoked_at = null`,
      [id, hmac(ctx.secrets.ownerTokenPepper, token), ctx.now],
    );
    await audit(q, ctx, admin.id, "owner_link_reissued", { kind: "box", id: slug as string }, why);
  });
  return { ownerToken: token };
}

/** Ad karşılaştırması: büyük/küçük harf, Türkçe İ/ı, aksan ve fazla boşluk fark etmez. */
export function foldName(v: string): string {
  return v
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}

/** Yakın yazım: bir iki harf farkı, ad + soyad ya da baştan kısaltma ("Teslim" ~ "Teslime Yılmaz"). */
export function nameIsClose(want: string, got: string): boolean {
  if (!want || !got) return false;
  const near = (a: string, b: string) => {
    if (a === b) return true;
    const short = Math.min(a.length, b.length);
    if (short >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
    return levenshtein(a, b) <= (Math.max(a.length, b.length) >= 6 ? 2 : 1);
  };
  if (near(want, got)) return true;
  const gotWords = got.split(" ");
  const wantWords = want.split(" ");
  return wantWords.some((w) => w.length >= 3 && gotWords.some((g) => near(w, g)));
}

/** "YYYY-AA-GG" → o günün Türkiye saatiyle başı ve sonu. */
function dayRange(v: unknown): [Date, Date] | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const from = new Date(`${v}T00:00:00+03:00`);
  if (Number.isNaN(from.getTime())) return null;
  return [from, new Date(from.getTime() + 86400_000)];
}

/** Şarkı bağlantısının kimliği: Spotify parça kimliği ya da YouTube video kimliği (YouTube ile YouTube Music aynı sayılır). */
export function songKey(raw: string): string | null {
  const n = normalizeSongUrl(raw);
  if (!n) return null;
  if (n.source === "spotify") return `sp:${n.url.split("/track/")[1]}`;
  return `yt:${new URL(n.url).searchParams.get("v")}`;
}

const MEMORY_KINDS = ["message", "song", "audio", "photo"] as const;
type MemoryKind = (typeof MEMORY_KINDS)[number];

export type EditLinkCriteria = { senderName?: unknown; writtenOn?: unknown; keyword?: unknown; kind?: unknown };

/**
 * Düzenleme bağlantısını kaybeden göndericiye yeni bağlantı: yalnız super_admin, gerekçe + yeniden TOTP.
 * Hatıra; göndericinin hatırladığı ad (birebir ya da yakın yazım), yazdığı gün, içerikte geçen bir kelime
 * veya şarkı ve türü (mektup/şarkı/ses/fotoğraf) ile bulunur. Yöneticiye hiçbir ad, içerik ya da saat
 * gösterilmez; yalnız "bulundu / bulunamadı / birden çok" döner. Her deneme bir authenticator kodu harcar ve
 * denetime yazılır, böylece panelden art arda deneyip içerik tahmin edilemez. Ölçütler tek bir hatıraya
 * inmezse işlem yapılmaz. Eski düzenleme bağlantısı geçersiz olur.
 */
export async function adminReissueEditLink(
  ctx: Ctx,
  admin: Admin,
  slug: unknown,
  criteria: EditLinkCriteria,
  reason: unknown,
  code: unknown,
): Promise<{ editToken: string; match: "exact" | "close" | "criteria" }> {
  need(admin, "super_admin");
  const why = reasonOf(reason);
  const filled = (v: unknown) => v !== undefined && v !== null && v !== "";
  const want = typeof criteria.senderName === "string" ? foldName(criteria.senderName) : "";
  const day = filled(criteria.writtenOn) ? dayRange(criteria.writtenOn) : null;
  if (filled(criteria.writtenOn) && !day) throw new AppError("invalid_input", { writtenOn: "invalid" });
  // Kelime alanına yapıştırılan şarkı bağlantısı (?si=… ekleriyle) şarkı kimliğine çevrilip birebir karşılaştırılır.
  const songWanted = typeof criteria.keyword === "string" ? songKey(criteria.keyword) : null;
  const keyword = !songWanted && typeof criteria.keyword === "string" ? foldName(criteria.keyword) : "";
  if (filled(criteria.keyword) && !songWanted && [...keyword].length < 3) throw new AppError("invalid_input", { keyword: "tooShort" });
  const kind = filled(criteria.kind) ? (criteria.kind as MemoryKind) : null;
  if (kind && !MEMORY_KINDS.includes(kind)) throw new AppError("invalid_input", { kind: "invalid" });
  if (!want && !day && !keyword && !songWanted && !kind) throw new AppError("invalid_input", { senderName: "required" });
  const id = await boxIdBySlug(ctx, slug);

  // Kod, eşleşme sonucundan ÖNCE ve ayrı işlemde harcanır: sonuç ne olursa olsun geri alınmaz.
  await ctx.db.tx((q) => reauth(ctx, q, admin, code));

  let rows = await ctx.db.query<{
    id: string; sender_name: string | null; created_at: Date; message: string | null; song_url: string | null;
    song_title: string | null; artist_name: string | null; song_note: string | null;
    audio_asset_id: string | null; photo_asset_id: string | null;
  }>(
    `select id, sender_name, created_at, message, song_url, song_title, artist_name, song_note, audio_asset_id, photo_asset_id
       from memories where box_id = $1 and status <> 'deleted'`,
    [id],
  );
  if (day) rows = rows.filter((r) => new Date(r.created_at) >= day[0] && new Date(r.created_at) < day[1]);
  if (kind) {
    rows = rows.filter((r) =>
      kind === "message" ? !!r.message : kind === "song" ? !!r.song_url : kind === "audio" ? !!r.audio_asset_id : !!r.photo_asset_id,
    );
  }
  if (songWanted) rows = rows.filter((r) => !!r.song_url && songKey(r.song_url) === songWanted);
  if (keyword) {
    rows = rows.filter((r) =>
      [r.message, r.song_title, r.artist_name, r.song_note, r.song_url].some((f) => f && foldName(f).includes(keyword)),
    );
  }

  const fail = async (field: string, value: string): Promise<never> => {
    await audit(ctx.db, ctx, admin.id, "edit_link_not_found", { kind: "box", id: slug as string }, why);
    throw new AppError("invalid_input", { [field]: value });
  };

  let pick: string | null = null;
  let match: "exact" | "close" | "criteria" = "criteria";
  const others = !!(day || keyword || songWanted || kind);
  if (want) {
    const exact = rows.filter((r) => r.sender_name && foldName(r.sender_name) === want);
    const close = exact.length ? exact : rows.filter((r) => r.sender_name && nameIsClose(want, foldName(r.sender_name)));
    if (close.length > 1) return fail("senderName", "ambiguous");
    if (close.length === 1) {
      pick = close[0].id;
      match = exact.length ? "exact" : "close";
    } else if (!others) {
      return fail("senderName", "noMatch");
    } else {
      // Ad tutmadı: diğer ölçütler yalnız adsız bırakılanlar arasında aranır; başka adla yazılmış hatıra verilmez.
      rows = rows.filter((r) => !r.sender_name);
    }
  }
  if (!pick) {
    if (rows.length === 0) return fail("match", "none");
    if (rows.length > 1) return fail("match", "many");
    pick = rows[0].id;
  }

  const token = randomToken();
  await ctx.db.tx(async (q) => {
    await q.query(
      `insert into sender_credentials (memory_id, token_hash, created_at) values ($1, $2, $3)
       on conflict (memory_id) do update set token_hash = excluded.token_hash, created_at = excluded.created_at, revoked_at = null`,
      [pick, hmac(ctx.secrets.senderTokenPepper, token), ctx.now],
    );
    await audit(q, ctx, admin.id, "edit_link_reissued", { kind: "memory", id: pick as string }, why);
  });
  return { editToken: token, match };
}

/** Toplu silme için tek seferde en fazla kutu sayısı. */
export const BULK_DELETE_MAX = 50;

/**
 * Toplu kalıcı silme: aynı kurallar (super_admin, gerekçe, yeniden TOTP), tek kod ve tek işlem.
 * Kod bir kez tüketildiği için kutular tek tek değil, aynı işlem içinde silinir; biri bulunamazsa hiçbiri silinmez.
 */
export async function adminDeleteBoxes(ctx: Ctx, admin: Admin, slugs: unknown, reason: unknown, code: unknown) {
  need(admin, "super_admin");
  const why = reasonOf(reason);
  if (!Array.isArray(slugs) || slugs.length === 0) throw new AppError("invalid_input", { slugs: "required" });
  const unique = [...new Set(slugs)];
  if (unique.length > BULK_DELETE_MAX) throw new AppError("invalid_input", { slugs: "too_many" });
  if (!unique.every(isValidSlug)) throw new AppError("not_found");
  const rows = await ctx.db.query<{ id: string; public_slug: string }>(
    "select id, public_slug from boxes where public_slug = any($1::text[])", [unique],
  );
  if (rows.length !== unique.length) throw new AppError("not_found");
  const paths = await ctx.db.tx(async (q) => {
    await reauth(ctx, q, admin, code);
    const all: string[] = [];
    for (const r of rows) {
      all.push(...(await purgeBox(q, r.id)));
      await audit(q, ctx, admin.id, "box_deleted", { kind: "box", id: r.public_slug }, why);
    }
    return all;
  });
  await flushDeletions(ctx, paths);
  return { deleted: rows.length };
}

/**
 * Başarısız e-postaları yeniden kuyruğa alır (ör. yanlış API anahtarı düzeltildikten sonra). Yalnız super_admin,
 * gerekçe zorunlu. Gönderim sırasında e-posta adresi değişmiş ya da kutu silinmişse iş her zamanki gibi iptal olur.
 */
export async function adminRetryFailedEmails(ctx: Ctx, admin: Admin, reason: unknown): Promise<{ requeued: number }> {
  need(admin, "super_admin");
  const why = reasonOf(reason);
  return ctx.db.tx(async (q) => {
    const rows = await q.query(
      `update email_outbox set status = 'pending', attempts = 0, next_attempt_at = $1, lease_until = null, last_error_code = null
        where status = 'failed' returning id`,
      [ctx.now],
    );
    await audit(q, ctx, admin.id, "email_retry_failed", null, why, { count: rows.length });
    return { requeued: rows.length };
  });
}

/* ---------------- İşletme anahtarları ---------------- */

export async function setSetting(ctx: Ctx, admin: Admin, key: unknown, value: unknown, reason: unknown) {
  need(admin, "super_admin");
  if (!SETTING_KEYS.includes(key as SettingKey)) throw new AppError("invalid_input", { key: "invalid" });
  if (typeof value !== "boolean") throw new AppError("invalid_input", { value: "invalid" });
  const why = reasonOf(reason);
  await ctx.db.tx(async (q) => {
    await q.query(
      `insert into site_settings (key, value, updated_at, updated_by) values ($1, $2, $3, $4)
       on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      [key, value, ctx.now, admin.id],
    );
    await audit(q, ctx, admin.id, value ? "setting_on" : "setting_off", { kind: "setting", id: key as string }, why);
  });
  return getSettings(ctx.db);
}

/* ---------------- Yöneticiler ve işlem geçmişi ---------------- */

export async function listAdmins(ctx: Ctx, admin: Admin) {
  need(admin, "super_admin");
  const admins = await ctx.db.query<{ id: string; email: string; role: Role; disabled_at: Date | null; last_login_at: Date | null; created_at: Date }>(
    "select id, email, role, disabled_at, last_login_at, created_at from admin_users order by created_at",
  );
  const invites = await ctx.db.query<{ id: string; email: string; role: Role; expires_at: Date }>(
    "select id, email, role, expires_at from admin_invites where used_at is null and expires_at > $1 order by created_at desc",
    [ctx.now],
  );
  return {
    admins: admins.map((a) => ({
      id: a.id, email: a.email, role: a.role, disabled: !!a.disabled_at,
      lastLoginAt: a.last_login_at ? new Date(a.last_login_at).toISOString() : null, self: a.id === admin.id,
    })),
    invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: new Date(i.expires_at).toISOString() })),
  };
}

async function activeSuperAdmins(q: Ctx["db"] | Parameters<Parameters<Ctx["db"]["tx"]>[0]>[0]) {
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from admin_users where role = 'super_admin' and disabled_at is null");
  return r.n;
}

export async function setAdminRole(ctx: Ctx, admin: Admin, targetId: unknown, role: unknown, code: unknown) {
  need(admin, "super_admin");
  if (!isRole(role)) throw new AppError("invalid_input", { role: "invalid" });
  if (typeof targetId !== "string" || !/^[0-9a-f-]{36}$/i.test(targetId)) throw new AppError("not_found");
  await ctx.db.tx(async (q) => {
    await reauth(ctx, q, admin, code);
    await q.query("lock table admin_users in share row exclusive mode");
    const [t] = await q.query<{ role: Role }>("select role from admin_users where id = $1", [targetId]);
    if (!t) throw new AppError("not_found");
    if (t.role === "super_admin" && role !== "super_admin" && (await activeSuperAdmins(q)) <= 1) {
      throw new AppError("invalid_input", { role: "lastSuperAdmin" });
    }
    await q.query("update admin_users set role = $2 where id = $1", [targetId, role]);
    // Rol değişince açık oturumlar kapanır; yeni yetki yeni girişle başlar.
    await q.query("update admin_sessions set revoked_at = $2 where admin_id = $1 and revoked_at is null", [targetId, ctx.now]);
    await audit(q, ctx, admin.id, "admin_role_changed", { kind: "admin", id: targetId }, null, { from: t.role, to: role });
  });
}

export async function setAdminDisabled(ctx: Ctx, admin: Admin, targetId: unknown, disabled: unknown, code: unknown) {
  need(admin, "super_admin");
  if (typeof disabled !== "boolean") throw new AppError("invalid_input", { disabled: "invalid" });
  if (typeof targetId !== "string" || !/^[0-9a-f-]{36}$/i.test(targetId)) throw new AppError("not_found");
  if (targetId === admin.id && disabled) throw new AppError("invalid_input", { disabled: "self" });
  await ctx.db.tx(async (q) => {
    await reauth(ctx, q, admin, code);
    await q.query("lock table admin_users in share row exclusive mode");
    const [t] = await q.query<{ role: Role; disabled_at: Date | null }>("select role, disabled_at from admin_users where id = $1", [targetId]);
    if (!t) throw new AppError("not_found");
    if (disabled && t.role === "super_admin" && !t.disabled_at && (await activeSuperAdmins(q)) <= 1) {
      throw new AppError("invalid_input", { disabled: "lastSuperAdmin" });
    }
    await q.query("update admin_users set disabled_at = $2 where id = $1", [targetId, disabled ? ctx.now : null]);
    if (disabled) await q.query("update admin_sessions set revoked_at = $2 where admin_id = $1 and revoked_at is null", [targetId, ctx.now]);
    await audit(q, ctx, admin.id, disabled ? "admin_disabled" : "admin_enabled", { kind: "admin", id: targetId });
  });
}

export async function revokeInvite(ctx: Ctx, admin: Admin, inviteId: unknown) {
  need(admin, "super_admin");
  if (typeof inviteId !== "string" || !/^[0-9a-f-]{36}$/i.test(inviteId)) throw new AppError("not_found");
  await ctx.db.tx(async (q) => {
    const r = await q.query("update admin_invites set expires_at = $2 where id = $1 and used_at is null returning id", [inviteId, ctx.now]);
    if (!r.length) throw new AppError("not_found");
    await audit(q, ctx, admin.id, "invite_revoked", { kind: "invite", id: inviteId });
  });
}

export async function listAudit(ctx: Ctx, admin: Admin, cursor: unknown) {
  need(admin, "super_admin");
  const off = offsetOf(cursor);
  const rows = await ctx.db.query<{
    id: string; email: string | null; action: string; target_kind: string | null; target_id: string | null; reason: string | null;
    meta: unknown; created_at: Date;
  }>(
    `select a.id::text, u.email, a.action, a.target_kind, a.target_id, a.reason, a.meta, a.created_at
       from admin_audit a left join admin_users u on u.id = a.admin_id
      order by a.id desc offset $1 limit ${PAGE * 2 + 1}`,
    [off],
  );
  return {
    entries: rows.slice(0, PAGE * 2).map((x) => ({
      id: x.id, admin: x.email, action: x.action, target: x.target_kind ? `${x.target_kind}:${x.target_id}` : null,
      reason: x.reason, meta: x.meta, createdAt: new Date(x.created_at).toISOString(),
    })),
    nextCursor: rows.length > PAGE * 2 ? String(off + PAGE * 2) : null,
  };
}

async function eventTotals(ctx: Ctx) {
  const m = new Map<string, { event: string; channel: string; count: number }>();
  for (const r of await recentEvents(ctx, 14)) {
    const k = `${r.event}|${r.channel}`;
    const cur = m.get(k) ?? { event: r.event, channel: r.channel, count: 0 };
    cur.count += r.count;
    m.set(k, cur);
  }
  return [...m.values()];
}
