import { describe, expect, test } from "bun:test";

import {
  createCodeChallenge,
  generateCodeVerifier,
  generateState,
} from "../src/app/lib/esp-pkce";

describe("ESP PKCE", () => {
  test("computes the ESP guide S256 verifier vector", async () => {
    expect(await createCodeChallenge("MDc4ZmZmYTgtMDUzMS00NzA2LWFlOTktZmEwZTc3ODgyNTli")).toBe(
      "P66miz-wqc1NXl2o7ew1gTrILVFMQcwbxH5dch3PJRo",
    );
  });

  test("generates independent RFC 7636 verifiers and OAuth state", () => {
    const verifiers = new Set(Array.from({ length: 20 }, () => generateCodeVerifier()));
    const states = new Set(Array.from({ length: 20 }, () => generateState()));

    expect(verifiers.size).toBe(20);
    expect(states.size).toBe(20);
    for (const verifier of verifiers) {
      expect(verifier.length).toBeGreaterThanOrEqual(43);
      expect(verifier.length).toBeLessThanOrEqual(128);
      expect(verifier).toMatch(/^[A-Za-z0-9._~-]+$/);
    }
    for (const state of states) {
      expect(new TextEncoder().encode(state).byteLength).toBeLessThanOrEqual(128);
      expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });
});
