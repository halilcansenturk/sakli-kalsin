import { z } from "zod";

/** Hata kodları sözlük anahtarlarıyla eşleşir (create.errors.*). */
export const createBoxSchema = z.object({
  displayName: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, { message: "nameRequired" })
        .refine((v) => [...v].length <= 40, { message: "nameTooLong" }),
    ),
  email: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.union([z.literal(""), z.email({ message: "emailInvalid" }).max(254, { message: "emailInvalid" })]))
    .transform((v) => (v === "" ? null : v.toLowerCase())),
});

export type CreateBoxInput = z.input<typeof createBoxSchema>;
export type CreateBoxData = z.output<typeof createBoxSchema>;
export type CreateBoxErrorCode = "nameRequired" | "nameTooLong" | "emailInvalid";

export function validateCreateBox(input: CreateBoxInput):
  | { ok: true; data: CreateBoxData }
  | { ok: false; errors: Partial<Record<"displayName" | "email", CreateBoxErrorCode>> } {
  const result = createBoxSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const errors: Partial<Record<"displayName" | "email", CreateBoxErrorCode>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === "displayName" || field === "email") && !errors[field]) {
      const code = issue.message as CreateBoxErrorCode;
      errors[field] = code === "nameRequired" || code === "nameTooLong" || code === "emailInvalid"
        ? code
        : field === "email" ? "emailInvalid" : "nameRequired";
    }
  }
  return { ok: false, errors };
}
