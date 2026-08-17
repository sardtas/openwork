import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { createEspSessionStore } from "./esp-session-store.mjs";

function fakeSafeStorage(overrides = {}) {
  return {
    isAsyncEncryptionAvailable: async () => true,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptStringAsync: async (plaintext) => Buffer.from(`sealed:${Buffer.from(plaintext).toString("hex")}`),
    decryptStringAsync: async (encrypted) => ({
      result: Buffer.from(encrypted.toString().slice("sealed:".length), "hex").toString(),
      shouldReEncrypt: false,
    }),
    ...overrides,
  };
}

const SESSION = {
  userId: "xy07619",
  accessToken: "access-token-secret",
  tokenType: "Bearer",
  scope: "openid",
  issuedAt: 1_750_000_000_000,
  expiresAt: 1_750_003_599_000,
  reauthenticateAt: 1_750_002_999_000,
};

describe("ESP secure session store", () => {
  it("persists an OS-protected session and removes it on clear", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "openwork-esp-session-"));
    const filePath = path.join(root, "esp-session.bin");
    try {
      const safeStorage = fakeSafeStorage();
      const store = createEspSessionStore({ filePath, loadSafeStorage: () => safeStorage });
      await store.write(SESSION);
      assert.deepEqual(await store.read(), SESSION);
      const protectedBlob = await readFile(filePath);
      assert.equal(protectedBlob.includes(SESSION.accessToken), false);
      if (process.platform !== "win32") assert.equal((await stat(filePath)).mode & 0o777, 0o600);
      await store.clear();
      assert.equal(await store.read(), null);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("fails closed for insecure or unavailable Linux storage", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "openwork-esp-session-"));
    try {
      const basic = createEspSessionStore({
        filePath: path.join(root, "basic.bin"),
        loadSafeStorage: () => fakeSafeStorage({ getSelectedStorageBackend: () => "basic_text" }),
        platform: "linux",
      });
      await assert.rejects(basic.write(SESSION), /secure Linux password store/);

      const unavailable = createEspSessionStore({
        filePath: path.join(root, "unavailable.bin"),
        loadSafeStorage: () => fakeSafeStorage({ isAsyncEncryptionAvailable: async () => false }),
      });
      await assert.rejects(unavailable.write(SESSION), /secure storage is unavailable/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects corrupt decrypted session data", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "openwork-esp-session-"));
    const filePath = path.join(root, "esp-session.bin");
    try {
      const store = createEspSessionStore({
        filePath,
        loadSafeStorage: () => fakeSafeStorage({
          decryptStringAsync: async () => ({ result: "not-json", shouldReEncrypt: false }),
        }),
      });
      await import("node:fs/promises").then(({ writeFile }) => writeFile(filePath, "sealed:data"));
      await assert.rejects(store.read(), /invalid/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
