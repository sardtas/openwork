import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

function validateSession(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const stringFields = ["userId", "accessToken", "tokenType", "scope"];
  const numberFields = ["issuedAt", "expiresAt", "reauthenticateAt"];
  if (stringFields.some((field) => typeof value[field] !== "string" || !value[field])) return null;
  if (numberFields.some((field) => typeof value[field] !== "number" || !Number.isFinite(value[field]))) return null;
  return {
    userId: value.userId,
    accessToken: value.accessToken,
    tokenType: value.tokenType,
    scope: value.scope,
    issuedAt: value.issuedAt,
    expiresAt: value.expiresAt,
    reauthenticateAt: value.reauthenticateAt,
  };
}

async function replaceProtectedFile(filePath, encrypted) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, encrypted, { mode: 0o600 });
    await chmod(temporary, 0o600).catch(() => undefined);
    await rename(temporary, filePath);
    await chmod(filePath, 0o600).catch(() => undefined);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

export function createEspSessionStore({ filePath, loadSafeStorage, platform = process.platform }) {
  async function secureStorage() {
    const safeStorage = loadSafeStorage();
    if (!safeStorage || !(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error("Operating-system secure storage is unavailable for ESP authentication.");
    }
    if (platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text") {
      throw new Error("A secure Linux password store is required for ESP authentication.");
    }
    return safeStorage;
  }

  async function read() {
    let encrypted;
    try {
      encrypted = await readFile(filePath);
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw error;
    }
    const safeStorage = await secureStorage();
    const decrypted = await safeStorage.decryptStringAsync(encrypted);
    let parsed;
    try {
      parsed = JSON.parse(decrypted.result);
    } catch {
      throw new Error("The protected ESP session is invalid.");
    }
    const session = validateSession(parsed);
    if (!session) throw new Error("The protected ESP session is invalid.");
    if (decrypted.shouldReEncrypt) {
      await replaceProtectedFile(filePath, await safeStorage.encryptStringAsync(JSON.stringify(session)));
    }
    return session;
  }

  async function write(session) {
    const normalized = validateSession(session);
    if (!normalized) throw new Error("ESP session is invalid.");
    const safeStorage = await secureStorage();
    await replaceProtectedFile(filePath, await safeStorage.encryptStringAsync(JSON.stringify(normalized)));
  }

  async function clear() {
    await rm(filePath, { force: true });
  }

  return { read, write, clear };
}
