import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { createBox, ownerBox } from "@/lib/server/boxes";
import { submitMemory } from "@/lib/server/memories";
import { BRIDGE_TTL_MS, bridgeIn, bridgeOut, isLegacyBox } from "@/lib/server/bridge";
import { BEFORE, ctxAt, freshDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
const at = (t: number | Date) => ctxAt(db, t);
const OLD = Date.parse("2026-12-05T12:00:00+03:00");
const T = BEFORE.getTime();
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof AppError ? e.code : String(e);
  }
};

describe("alan adı köprüsü", () => {
  it("eski adresteki geçerli oturumlar aynen taşınır; süresi dolan, değiştirilen ya da başka kutuya ait paket reddedilir", async () => {
    const box = await createBox(at(OLD), { displayName: "Eski", email: "" }, null);
    const other = await createBox(at(T), { displayName: "Yeni", email: "" }, null);
    const mem = await submitMemory(at(OLD), box.slug, undefined, { message: "merhaba" }, null);

    expect(await isLegacyBox(at(T), box.slug)).toBe(true);
    expect(await isLegacyBox(at(T), other.slug)).toBe(false);

    expect(await bridgeOut(at(T), box.slug, undefined, undefined)).toBeNull();
    expect(await bridgeOut(at(T), box.slug, "x".repeat(43), undefined)).toBeNull();
    // Başka kutunun oturumu bu kutu için taşınmaz.
    expect(await bridgeOut(at(T), box.slug, undefined, other.ownerSessionToken)).toBeNull();

    const blob = await bridgeOut(at(T), box.slug, mem.senderSessionToken, box.ownerSessionToken);
    expect(blob).toBeTruthy();
    expect(blob).not.toContain(mem.senderSessionToken);

    const r = await bridgeIn(at(T + 1000), box.slug, blob);
    expect(r.sender?.token).toBe(mem.senderSessionToken);
    expect(r.owner?.token).toBe(box.ownerSessionToken);
    expect(await ownerBox(at(T), box.slug, r.owner?.token)).not.toBeNull();

    expect(await code(bridgeIn(at(T + BRIDGE_TTL_MS + 1), box.slug, blob))).toBe("unauthorized");
    expect(await code(bridgeIn(at(T), other.slug, blob))).toBe("unauthorized");
    expect(await code(bridgeIn(at(T), box.slug, `${blob}x`))).toBe("unauthorized");
    expect(await code(bridgeIn(at(T), box.slug, "çöp"))).toBe("unauthorized");
  });
});
