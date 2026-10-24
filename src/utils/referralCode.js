import crypto from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generateReferralCode(length = 8) {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let index = 0; index < length; index += 1) {
    code += ALPHABET[bytes[index] % ALPHABET.length];
  }
  return code;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createExternalOrderId(prefix = "demo") {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}
