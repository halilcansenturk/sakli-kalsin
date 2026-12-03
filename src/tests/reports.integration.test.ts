// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, deleteBox, deleteMemoryAsOwner } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { reportMemoryAsOwner } from "@/lib/server/reports";
import { BEFORE, UNLOCK, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
});

const before = () => ctxAt(db, BEFORE.getTime());
const after = () => ctxAt(db, UNLOCK + 60_000);
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return `${e.code}${e.details ? ":" + Object.values(e.details).join(",") : ""}`;
    throw e;
  }
};

async function boxWithMemory(name: string) {
  const b = await createBox(before(), { displayName: name, email: "" }, null);
  const m = await submitMemory(before(), b.slug, undefined, { message: "Merhaba" }, null);
  return { b, memoryId: m.memoryId };
}

const reportCount = async (memoryId: string) =>
  (await db.query<{ n: number }>("select count(*)::int as n from reports where memory_id = $1", [memoryId]))[0].n;

describe("hatıra şikâyeti (sahip)", () => {
  it("açılıştan önce şikâyet edilemez (sahip içeriği henüz görmez)", async () => {
    const { b, memoryId } = await boxWithMemory("Kilitli");
    expect(await code(reportMemoryAsOwner(before(), b.slug, b.ownerSessionToken, { memoryId, reason: "spam" }))).toBe("locked");
    expect(await reportCount(memoryId)).toBe(0);
  });

  it("açılıştan sonra kaydedilir; içerik kopyalanmaz; tekrar istek yeni kayıt açmaz", async () => {
    const { b, memoryId } = await boxWithMemory("Açık");
    const r1 = await reportMemoryAsOwner(after(), b.slug, b.ownerSessionToken, { memoryId, reason: "harassment", details: "  Rahatsız edici  " });
    expect(r1.created).toBe(true);
    const r2 = await reportMemoryAsOwner(after(), b.slug, b.ownerSessionToken, { memoryId, reason: "spam" });
    expect(r2.created).toBe(false);
    const rows = await db.query<Record<string, unknown>>("select * from reports where memory_id = $1", [memoryId]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reason: "harassment", details: "Rahatsız edici", status: "open", reporter_kind: "owner" });
    expect(Object.values(rows[0])).not.toContain("Merhaba");
  });

  it("sahip olmayan veya başka kutunun hatırası reddedilir", async () => {
    const a = await boxWithMemory("A");
    const other = await boxWithMemory("B");
    expect(await code(reportMemoryAsOwner(after(), a.b.slug, undefined, { memoryId: a.memoryId, reason: "spam" }))).toBe("unauthorized");
    expect(await code(reportMemoryAsOwner(after(), a.b.slug, other.b.ownerSessionToken, { memoryId: a.memoryId, reason: "spam" }))).toBe("unauthorized");
    expect(await code(reportMemoryAsOwner(after(), a.b.slug, a.b.ownerSessionToken, { memoryId: other.memoryId, reason: "spam" }))).toBe("not_found");
    expect(await reportCount(other.memoryId)).toBe(0);
  });

  it("geçersiz neden, çok uzun açıklama ve bozuk kimlik reddedilir", async () => {
    const { b, memoryId } = await boxWithMemory("Doğrulama");
    const tok = b.ownerSessionToken;
    expect(await code(reportMemoryAsOwner(after(), b.slug, tok, { memoryId, reason: "boring" }))).toBe("invalid_input:invalid");
    expect(await code(reportMemoryAsOwner(after(), b.slug, tok, { memoryId, reason: "other", details: "x".repeat(501) }))).toBe("invalid_input:tooLong");
    expect(await code(reportMemoryAsOwner(after(), b.slug, tok, { memoryId, reason: "other", details: 5 }))).toBe("invalid_input:invalid");
    expect(await code(reportMemoryAsOwner(after(), b.slug, tok, { memoryId: "../x", reason: "other" }))).toBe("not_found");
  });

  it("silinmiş hatıra şikâyet edilemez; şikâyetten sonra silmek mümkün", async () => {
    const { b, memoryId } = await boxWithMemory("Silme");
    expect(await code(reportMemoryAsOwner(after(), b.slug, b.ownerSessionToken, { memoryId, reason: "threat" }))).toBe("ok");
    await deleteMemoryAsOwner(after(), b.slug, b.ownerSessionToken, memoryId);
    expect(await reportCount(memoryId)).toBe(1); // şikâyet kaydı kalır, içerik silinmiştir
    const { b: b2, memoryId: m2 } = await boxWithMemory("Silme2");
    await deleteMemoryAsOwner(after(), b2.slug, b2.ownerSessionToken, m2);
    expect(await code(reportMemoryAsOwner(after(), b2.slug, b2.ownerSessionToken, { memoryId: m2, reason: "spam" }))).toBe("not_found");
  });

  it("kutu silinince şikâyetleri de silinir", async () => {
    const { b, memoryId } = await boxWithMemory("Kutu sil");
    await reportMemoryAsOwner(after(), b.slug, b.ownerSessionToken, { memoryId, reason: "other" });
    await deleteBox(after(), b.slug, b.ownerSessionToken, b.slug);
    expect(await reportCount(memoryId)).toBe(0);
  });
});
