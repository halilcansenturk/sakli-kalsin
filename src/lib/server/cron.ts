import "server-only";
import type { NextRequest } from "next/server";
import { safeEqual } from "./crypto";
import { AppError } from "./errors";

/**
 * Zamanlayıcı uçları yalnız `Authorization: Bearer <CRON_SECRET>` ile çalışır
 * (Vercel Cron bu başlığı CRON_SECRET tanımlıysa kendisi ekler). Sır yoksa uç kapalıdır.
 */
export function assertCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) throw new AppError("not_found");
  const got = req.headers.get("authorization") ?? "";
  if (!safeEqual(got, `Bearer ${secret}`)) throw new AppError("unauthorized");
}
