import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Answers ignore capital letters and extra spaces, so "Delhi" and " delhi " match.
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

// Answers are stored as a salted hash, never as plain text.
export function hashAnswer(answer: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(normalize(answer), salt, 32).toString("hex")}`;
}

export function checkAnswer(answer: string, stored: string) {
  const [salt, hex] = stored.split(":");
  const got = scryptSync(normalize(answer), salt, 32);
  const want = Buffer.from(hex, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}
