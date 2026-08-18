import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createEspAuthClient } from "./esp-auth-client.mjs";

const NOW_MS = 1_750_000_000_000;

function response(payload, status = 200, contentType = "application/json") {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": contentType },
  });
}

describe("ESP token client", () => {
  it("posts the authorization code form and returns a validated session", async () => {
    const requests = [];
    const client = createEspAuthClient({
      now: () => NOW_MS,
      fetch: async (url, init) => {
        requests.push({ url: String(url), init });
        if (String(url).endsWith("/oauth2/token")) {
          return response({
            access_token: "access-token",
            id_token: "id-token",
            token_type: "Bearer",
            scope: "openid",
            expires_in: 3599,
          });
        }
        return response({ keys: [{ kid: "key" }] });
      },
      verifyIdToken: (token, options) => {
        assert.equal(token, "id-token");
        assert.deepEqual(options.keys, [{ kid: "key" }]);
        return { userId: "xy07619", issuedAt: 1_750_000_000, expiresAt: 1_750_003_599, claims: {} };
      },
    });

    const session = await client.exchangeCode({ code: "authorization-code", codeVerifier: "verifier" });

    const tokenRequest = requests[0];
    assert.equal(tokenRequest.url, "https://test-esp.xkw.cn/oauth2/token");
    assert.equal(tokenRequest.init.method, "POST");
    assert.equal(tokenRequest.init.headers["content-type"], "application/x-www-form-urlencoded");
    const form = new URLSearchParams(tokenRequest.init.body);
    assert.deepEqual(Object.fromEntries(form), {
      grant_type: "authorization_code",
      redirect_uri: "http://127.0.0.1:17836/auth/callback",
      code: "authorization-code",
      client_id: "xkw-agent",
      code_verifier: "verifier",
    });
    assert.equal(form.has("client_secret"), false);
    assert.deepEqual(session, {
      userId: "xy07619",
      accessToken: "access-token",
      tokenType: "Bearer",
      scope: "openid",
      issuedAt: NOW_MS,
      expiresAt: NOW_MS + 3_599_000,
      reauthenticateAt: NOW_MS + 2_999_000,
    });
  });

  it("surfaces a sanitized ESP error", async () => {
    const client = createEspAuthClient({
      fetch: async () => response({ error_code: "100031", error_description: "code不正确" }, 400),
      verifyIdToken: () => { throw new Error("should not verify"); },
    });

    await assert.rejects(
      client.exchangeCode({ code: "secret-code", codeVerifier: "secret-verifier" }),
      (error) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /code不正确.*100031/);
        assert.doesNotMatch(error.message, /secret-code|secret-verifier/);
        return true;
      },
    );
  });

  it("loads the XKW model catalog with the user bearer token", async () => {
    const requests = [];
    const client = createEspAuthClient({
      fetch: async (url, init) => {
        requests.push({ url: String(url), init });
        return response({
          object: "list",
          data: [
            { id: "xkw-chat", object: "model", owned_by: "xkw" },
            { id: "xkw-reasoner", object: "model", owned_by: "xkw" },
          ],
        });
      },
    });

    assert.deepEqual(await client.listModels({ accessToken: "user-access-token" }), [
      { id: "xkw-chat", name: "xkw-chat" },
      { id: "xkw-reasoner", name: "xkw-reasoner" },
    ]);
    assert.equal(requests[0].url, "https://test-esp.xkw.cn/ai/v1/models");
    assert.equal(requests[0].init.headers.Authorization, "Bearer user-access-token");
  });

  it("rejects malformed successful token payloads", async () => {
    for (const payload of [
      {},
      { access_token: "a", id_token: "i", token_type: "Basic", expires_in: 300 },
      { access_token: "a", id_token: "i", token_type: "Bearer", expires_in: 0 },
    ]) {
      const client = createEspAuthClient({
        fetch: async () => response(payload),
        verifyIdToken: () => ({ userId: "u", issuedAt: 1, expiresAt: 2, claims: {} }),
      });
      await assert.rejects(client.exchangeCode({ code: "code", codeVerifier: "verifier" }));
    }
  });
});
