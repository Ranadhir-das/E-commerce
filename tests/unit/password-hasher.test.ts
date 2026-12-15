import { describe, expect, it } from "vitest";
import {
  BCRYPT_MAX_UTF8_BYTES,
  DEFAULT_BCRYPT_COST,
  getUtf8ByteLength,
  PasswordPolicyError,
  VersionedBcryptPasswordHasher,
} from "@/server/auth/password-hasher";

describe("VersionedBcryptPasswordHasher", () => {
  // Fast cost for unit logic assertions; real cost 12 benchmarked in dedicated test below
  const fastHasher = new VersionedBcryptPasswordHasher(4);

  it("hashes with versioned v1:bcrypt prefix and verifies matching password", async () => {
    const hash = await fastHasher.hash("SasaAyurveda#2026");
    expect(hash.startsWith("v1:bcrypt:$2")).toBe(true);
    expect(await fastHasher.verify("SasaAyurveda#2026", hash)).toBe(true);
    expect(await fastHasher.verify("WrongPassword1", hash)).toBe(false);
    expect(fastHasher.needsRehash(hash)).toBe(false);
  });

  it("explicitly rejects passwords exceeding 72 UTF-8 bytes without silent truncation", async () => {
    const exact72 = "a".repeat(BCRYPT_MAX_UTF8_BYTES);
    const over73 = `${exact72}X`;

    const hash72 = await fastHasher.hash(exact72);
    expect(await fastHasher.verify(exact72, hash72)).toBe(true);

    // Must NOT silently truncate over73 to exact72 during hash OR verify
    await expect(fastHasher.hash(over73)).rejects.toThrow(PasswordPolicyError);
    expect(await fastHasher.verify(over73, hash72)).toBe(false);
  });

  it("counts multi-byte UTF-8 Devanagari characters accurately against the 72-byte limit", async () => {
    // Each Devanagari character takes 3 bytes in UTF-8: 25 chars = 75 bytes (> 72)
    const devanagariOver72 = "आ".repeat(25);
    expect(devanagariOver72.length).toBe(25);
    expect(getUtf8ByteLength(devanagariOver72)).toBe(75);
    await expect(fastHasher.hash(devanagariOver72)).rejects.toThrow(PasswordPolicyError);

    // 24 Devanagari chars = 72 bytes (valid)
    const devanagariExact72 = "आ".repeat(24);
    expect(getUtf8ByteLength(devanagariExact72)).toBe(72);
    const hash = await fastHasher.hash(devanagariExact72);
    expect(await fastHasher.verify(devanagariExact72, hash)).toBe(true);
  });

  it("detects cost or scheme mismatch via needsRehash and rejects malformed hashes", async () => {
    const hashCost4 = await fastHasher.hash("Ayurveda2026");
    const cost12Hasher = new VersionedBcryptPasswordHasher(DEFAULT_BCRYPT_COST);

    expect(cost12Hasher.needsRehash(hashCost4)).toBe(true);
    expect(cost12Hasher.needsRehash("legacy-plaintext")).toBe(true);
    expect(await fastHasher.verify("Ayurveda2026", "v1:bcrypt:not-a-hash")).toBe(false);
    expect(await fastHasher.verify("Ayurveda2026", "$2b$04$rawWithoutPrefix")).toBe(false);
  });

  it("benchmarks bcryptjs cost factor 12 on this host and completes reliably", async () => {
    const prodHasher = new VersionedBcryptPasswordHasher(DEFAULT_BCRYPT_COST);
    const start = performance.now();
    const hash = await prodHasher.hash("SasaCost12Bench#2026");
    const hashMs = performance.now() - start;

    const verifyStart = performance.now();
    const valid = await prodHasher.verify("SasaCost12Bench#2026", hash);
    const verifyMs = performance.now() - verifyStart;

    expect(valid).toBe(true);
    expect(prodHasher.needsRehash(hash)).toBe(false);
    // Record benchmark via console for Gate B evidence
    console.log(
      `[BENCHMARK] bcryptjs cost=${DEFAULT_BCRYPT_COST} hash=${Math.round(hashMs)}ms verify=${Math.round(verifyMs)}ms`,
    );
    expect(hashMs).toBeLessThan(5000);
    expect(verifyMs).toBeLessThan(5000);
  });
});
