import { createHash, randomBytes, randomInt } from "node:crypto";

/** 256-bit random token, URL safe. Only its hash is ever stored. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// No 0/O/1/I/L, so a code can be read aloud or typed from a printout.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Certificate verification code, e.g. SKH-7F3K-Q9MD-2XRA (about 59 bits of randomness). */
export function newCertificateCode(): string {
  const group = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `SKH-${group()}-${group()}-${group()}`;
}

export const CERTIFICATE_CODE_PATTERN = /^SKH-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

/** A random, unguessable object-key segment. */
export function newKeyId(): string {
  return randomBytes(12).toString("base64url");
}
