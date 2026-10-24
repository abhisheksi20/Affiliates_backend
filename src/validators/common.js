import { z } from "zod";

export function sanitizeText(value) {
  let cleaned = "";
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code <= 31 || (code >= 127 && code <= 159)) continue;
    cleaned += char;
  }
  return cleaned.trim();
}

export function textSchema(min, max) {
  return z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(min).max(max));
}

export function optionalTextSchema(max) {
  return z.string().transform(sanitizeText).pipe(z.string().max(max)).optional();
}

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid identifier");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: optionalTextSchema(40),
});

export const emailSchema = z
  .string()
  .transform((value) => sanitizeText(value).toLowerCase())
  .pipe(z.string().email().max(254));

export const referralCodeSchema = z
  .string()
  .transform((value) => sanitizeText(value).toUpperCase())
  .pipe(
    z
      .string()
      .regex(/^[A-Z0-9]{4,16}$/, "Invalid referral code"),
  );
