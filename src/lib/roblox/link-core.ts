import { randomBytes } from "node:crypto";

/** A link code lives 30 minutes. */
export const LINK_CODE_TTL_MS = 30 * 60 * 1000;

// No 0/O/1/I/L: the code is typed or pasted by a person.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newLinkCode(bytes: Buffer = randomBytes(8)): string {
  let s = "";
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `ONARU-${s}`;
}

const norm = (s: string) => s.toUpperCase().replace(/[\s​-‍﻿]/g, "");

/** True when the Roblox profile "About" text contains the code (case and spacing tolerant). */
export function descriptionHasCode(description: string, code: string): boolean {
  return code.length > 0 && norm(description).includes(norm(code));
}

export function codeExpired(pendingAt: string | Date | null | undefined, now = Date.now()): boolean {
  if (!pendingAt) return true;
  const t = new Date(pendingAt).getTime();
  return !Number.isFinite(t) || now - t > LINK_CODE_TTL_MS;
}
