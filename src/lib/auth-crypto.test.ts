import { describe, it, expect, beforeAll } from "vitest";
import {
  validatePassword, hashPassword, verifyPassword, generateCode, hashCode, codeMatches,
  generateSessionToken, hashToken,
} from "./auth-crypto";

beforeAll(() => { process.env.AUTH_SECRET = "x".repeat(40); });

describe("passwords", () => {
  it("enforces the policy", () => {
    expect(validatePassword("Abcdef12")).toEqual([]);
    expect(validatePassword("short1A")).toContain("At least 8 characters");
    expect(validatePassword("alllowercase1")).toContain("One uppercase letter");
    expect(validatePassword("ALLUPPERCASE1")).toContain("One lowercase letter");
    expect(validatePassword("NoNumbersHere")).toContain("One number");
    expect(validatePassword("A1a" + "x".repeat(80))).toContain("At most 72 characters");
  });
  it("hashes and verifies", async () => {
    const h = await hashPassword("Abcdef12");
    expect(h).not.toContain("Abcdef12");
    expect(await verifyPassword("Abcdef12", h)).toBe(true);
    expect(await verifyPassword("Abcdef13", h)).toBe(false);
  });
});

describe("email codes", () => {
  it("are always 6 digits", () => {
    for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
  it("match only for the right user and code", () => {
    const h = hashCode("user1", "123456");
    expect(codeMatches("user1", "123456", h)).toBe(true);
    expect(codeMatches("user1", "123457", h)).toBe(false);
    expect(codeMatches("user2", "123456", h)).toBe(false);
    expect(codeMatches("user1", "123456", "bad")).toBe(false);
  });
});

describe("session tokens", () => {
  it("are unique and hashed deterministically", () => {
    const a = generateSessionToken(), b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(a);
  });
});
