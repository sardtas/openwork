import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createEspAuthManager } from "./esp-auth-manager.mjs";

const SESSION = {
  userId: "xy07619",
  accessToken: "access",
  tokenType: "Bearer",
  scope: "openid",
  issuedAt: 1,
  expiresAt: 10_000,
  reauthenticateAt: 9_000,
};

describe("ESP authentication manager", () => {
  it("starts the callback before returning an exact PKCE authorization URL", async () => {
    const calls = [];
    const manager = createEspAuthManager({
      callbackServer: {
        start: async ({ expectedState }) => calls.push({ type: "listen", expectedState }),
        stop: async () => calls.push({ type: "stop" }),
      },
      authClient: { exchangeCode: async () => SESSION },
      sessionStore: { read: async () => null, write: async () => {}, clear: async () => {} },
      generateVerifier: () => "v".repeat(64),
      generateState: () => "s".repeat(43),
      challengeForVerifier: () => "challenge",
      now: () => 1_000,
    });

    const result = await manager.start();
    const url = new URL(result.authorizationUrl);

    assert.deepEqual(calls.map((call) => call.type), ["stop", "listen"]);
    assert.equal(url.origin, "https://test-esp.xkw.cn");
    assert.equal(url.pathname, "/oauth2/authorize");
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      client_id: "xkw-agent",
      response_type: "code",
      scope: "openid",
      redirect_uri: "http://127.0.0.1:17836/auth/callback",
      state: "s".repeat(43),
      code_challenge: "challenge",
      code_challenge_method: "S256",
    });
    assert.equal(result.status, "authorizing");
  });

  it("exchanges the matching callback, persists the session, and exposes authenticated status", async () => {
    /** @type {((result: { type: string; code: string; state: string }) => Promise<void>) | null} */
    let callbackResult = null;
    let written = null;
    const manager = createEspAuthManager({
      callbackServer: {
        start: async () => {},
        stop: async () => {},
        setOnResult: (handler) => { callbackResult = handler; },
      },
      authClient: {
        exchangeCode: async (input) => {
          assert.equal(input.code, "code");
          assert.equal(input.codeVerifier, "v".repeat(64));
          return SESSION;
        },
      },
      sessionStore: { read: async () => null, write: async (value) => { written = value; }, clear: async () => {} },
      generateVerifier: () => "v".repeat(64),
      generateState: () => "s".repeat(43),
      challengeForVerifier: () => "challenge",
      now: () => 2_000,
    });

    await manager.start();
    const handleCallback = callbackResult;
    assert.ok(handleCallback);
    await handleCallback({ type: "success", code: "code", state: "s".repeat(43) });

    assert.deepEqual(written, SESSION);
    assert.deepEqual(await manager.status(), {
      status: "signed_in",
      userId: "xy07619",
      expiresAt: 10_000,
      error: null,
    });
  });

  it("clears expired sessions and supports logout", async () => {
    let cleared = 0;
    const manager = createEspAuthManager({
      callbackServer: { start: async () => {}, stop: async () => {} },
      authClient: { exchangeCode: async () => SESSION },
      sessionStore: {
        read: async () => ({ ...SESSION, reauthenticateAt: 900 }),
        write: async () => {},
        clear: async () => { cleared += 1; },
      },
      now: () => 1_000,
    });

    assert.deepEqual(await manager.status(), { status: "signed_out", userId: null, expiresAt: null });
    await manager.logout();
    assert.equal(cleared, 2);
  });

  it("returns the XKW runtime provider while status keeps the token private", async () => {
    const manager = createEspAuthManager({
      callbackServer: { start: async () => {}, stop: async () => {} },
      authClient: {
        exchangeCode: async () => SESSION,
        listModels: async ({ accessToken }) => {
          assert.equal(accessToken, SESSION.accessToken);
          return [{ id: "xkw-chat", name: "xkw-chat" }];
        },
      },
      sessionStore: { read: async () => SESSION, write: async () => {}, clear: async () => {} },
      now: () => 1_000,
    });

    assert.deepEqual(await manager.runtimeProvider(), {
      accessToken: SESSION.accessToken,
      models: [{ id: "xkw-chat", name: "xkw-chat" }],
    });
    assert.doesNotMatch(JSON.stringify(await manager.status()), /access/);
  });
});
