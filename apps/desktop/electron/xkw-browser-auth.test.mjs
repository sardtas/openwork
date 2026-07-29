import assert from "node:assert/strict";
import test from "node:test";

import { createXkwBrowserAuth, parseXkwApiKey } from "./xkw-browser-auth.mjs";

function createAuth(overrides = {}) {
  return createXkwBrowserAuth({
    hasApiKey: async () => false,
    openLogin: async () => {},
    restart: async () => {},
    saveApiKey: async () => {},
    ...overrides,
  });
}

test("parseXkwApiKey returns the first non-empty key", () => {
  assert.equal(
    parseXkwApiKey({ data: [{ key: "" }, { key: "  secret-key  " }, { key: "later" }] }),
    "secret-key",
  );
  assert.equal(parseXkwApiKey({ data: [] }), null);
  assert.equal(parseXkwApiKey({ data: [{ value: "missing" }] }), null);
  assert.equal(parseXkwApiKey(null), null);
});

test("captures the API key response requested by the login page", async () => {
  let onResponse = () => {};
  const saved = [];
  let restarted = 0;
  const auth = createAuth({
    openLogin: async (url, _onClose, responseHandler) => {
      assert.equal(url, "https://test-at-bi.xkw.cn");
      onResponse = responseHandler;
    },
    saveApiKey: async (key) => saved.push(key),
    restart: async () => {
      restarted += 1;
    },
  });

  assert.equal(await auth.start(), true);
  onResponse({
    url: "https://test-at-bi.xkw.cn/ai/astb/personal-ai/api-key",
    body: JSON.stringify({ data: [{ key: "captured-key" }] }),
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(saved, ["captured-key"]);
  assert.equal(restarted, 1);
  assert.equal(auth.isRunning(), false);
});

test("ignores unrelated and malformed responses", async () => {
  let onResponse = () => {};
  let saves = 0;
  const auth = createAuth({
    openLogin: async (_url, _onClose, responseHandler) => {
      onResponse = responseHandler;
    },
    saveApiKey: async () => {
      saves += 1;
    },
  });

  await auth.start();
  onResponse({ url: "https://test-at-bi.xkw.cn/other", body: JSON.stringify({ data: [{ key: "wrong" }] }) });
  onResponse({ url: "https://test-at-bi.xkw.cn/ai/astb/personal-ai/api-key", body: "not-json" });
  onResponse({ url: "https://test-at-bi.xkw.cn/ai/astb/personal-ai/api-key", body: JSON.stringify({ data: [] }) });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(saves, 0);
  assert.equal(auth.isRunning(), true);
});

test("startIfMissing skips login when the key exists", async () => {
  let opened = false;
  const auth = createAuth({
    hasApiKey: async () => true,
    openLogin: async () => {
      opened = true;
    },
  });

  assert.equal(await auth.startIfMissing(), false);
  assert.equal(opened, false);
});

test("closing the login tab stops response capture", async () => {
  let onClose = () => {};
  let onResponse = () => {};
  let saves = 0;
  const auth = createAuth({
    openLogin: async (_url, closeHandler, responseHandler) => {
      onClose = closeHandler;
      onResponse = responseHandler;
    },
    saveApiKey: async () => {
      saves += 1;
    },
  });

  await auth.start();
  onClose();
  onResponse({
    url: "https://test-at-bi.xkw.cn/ai/astb/personal-ai/api-key",
    body: JSON.stringify({ data: [{ key: "ignored-key" }] }),
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(saves, 0);
  assert.equal(auth.isRunning(), false);
});
