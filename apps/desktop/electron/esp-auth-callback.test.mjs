import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ESP_CALLBACK_HOST,
  ESP_CALLBACK_PATH,
  ESP_CALLBACK_PORT,
  ESP_CALLBACK_URI,
  createEspAuthCallbackServer,
} from "./esp-auth-callback.mjs";

const TEST_STATE = "state-1234567890";

async function startTestServer(onResult, options = {}) {
  const server = createEspAuthCallbackServer({
    host: "127.0.0.1",
    port: 0,
    timeoutMs: 5_000,
    onResult,
    ...options,
  });
  const started = await server.start({ expectedState: TEST_STATE });
  return { server, origin: `http://127.0.0.1:${started.port}` };
}

describe("ESP loopback authentication callback", () => {
  it("can be constructed with default options during Electron startup", () => {
    const server = createEspAuthCallbackServer();
    assert.equal(server.isRunning(), false);
  });

  it("uses the exact registered callback address", () => {
    assert.equal(ESP_CALLBACK_HOST, "127.0.0.1");
    assert.equal(ESP_CALLBACK_PORT, 17836);
    assert.equal(ESP_CALLBACK_PATH, "/auth/callback");
    assert.equal(ESP_CALLBACK_URI, "http://127.0.0.1:17836/auth/callback");
  });

  it("accepts one matching authorization callback and closes", async () => {
    const results = [];
    const { server, origin } = await startTestServer((result) => results.push(result));

    const response = await fetch(`${origin}/auth/callback?code=one-time-code&state=${TEST_STATE}`);

    assert.equal(response.status, 200);
    assert.match(await response.text(), /认证成功/);
    assert.deepEqual(results, [{ type: "success", code: "one-time-code", state: TEST_STATE }]);
    assert.equal(server.isRunning(), false);
  });

  it("rejects wrong paths, methods, missing state, mismatched state, and oversized codes", async () => {
    const results = [];
    const { server, origin } = await startTestServer((result) => results.push(result));

    assert.equal((await fetch(`${origin}/wrong?code=x&state=${TEST_STATE}`)).status, 404);
    assert.equal((await fetch(`${origin}/auth/callback?code=x&state=${TEST_STATE}`, { method: "POST" })).status, 405);
    assert.equal((await fetch(`${origin}/auth/callback?code=x`)).status, 400);
    assert.equal((await fetch(`${origin}/auth/callback?code=x&state=wrong`)).status, 400);
    assert.equal((await fetch(`${origin}/auth/callback?code=${"x".repeat(513)}&state=${TEST_STATE}`)).status, 400);

    assert.deepEqual(results, []);
    assert.equal(server.isRunning(), true);
    await server.stop();
  });

  it("reports an OAuth error without exposing sensitive query values in the page", async () => {
    const results = [];
    const { server, origin } = await startTestServer((result) => results.push(result));

    const response = await fetch(
      `${origin}/auth/callback?error=access_denied&error_description=secret-detail&state=${TEST_STATE}`,
    );
    const html = await response.text();

    assert.equal(response.status, 400);
    assert.match(html, /认证未完成/);
    assert.doesNotMatch(html, /secret-detail|access_denied|state-123/);
    assert.deepEqual(results, [{ type: "error", error: "access_denied", state: TEST_STATE }]);
    assert.equal(server.isRunning(), false);
  });

  it("fails before browser launch when the configured port is occupied", async () => {
    const first = createEspAuthCallbackServer({ host: "127.0.0.1", port: 0, onResult: () => {} });
    const started = await first.start({ expectedState: TEST_STATE });
    const second = createEspAuthCallbackServer({
      host: "127.0.0.1",
      port: started.port,
      onResult: () => {},
    });

    await assert.rejects(
      second.start({ expectedState: TEST_STATE }),
      /already in use|EADDRINUSE|被占用/,
    );
    assert.equal(second.isRunning(), false);
    await first.stop();
  });

  it("times out, reports expiry, and releases the listener", async () => {
    const results = [];
    const { server } = await startTestServer((result) => results.push(result), { timeoutMs: 10 });

    await new Promise((resolve) => setTimeout(resolve, 30));

    assert.deepEqual(results, [{ type: "timeout" }]);
    assert.equal(server.isRunning(), false);
  });
});
