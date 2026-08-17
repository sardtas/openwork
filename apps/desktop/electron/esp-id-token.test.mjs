import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { describe, it } from "node:test";

import { verifyEspIdToken } from "./esp-id-token.mjs";

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function signedToken(privateKey, header, payload) {
  const input = `${base64url(header)}.${base64url(payload)}`;
  return `${input}.${sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`;
}

describe("ESP ID token verification", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  const nowSeconds = 1_750_000_000;
  const basePayload = {
    iss: "https://test-esp.xkw.cn",
    aud: "xkw-agent",
    sub: "xy07619",
    iat: nowSeconds - 10,
    nbf: nowSeconds - 10,
    exp: nowSeconds + 300,
  };
  const keys = [{ ...jwk, kid: "test-key", alg: "RS256", use: "sig" }];

  it("verifies RS256 signature and required claims", () => {
    const token = signedToken(privateKey, { alg: "RS256", kid: "test-key", typ: "JWT" }, basePayload);

    assert.deepEqual(
      verifyEspIdToken(token, { keys, nowSeconds }),
      { userId: "xy07619", issuedAt: basePayload.iat, expiresAt: basePayload.exp, claims: basePayload },
    );
  });

  it("rejects an invalid algorithm, signature, issuer, audience, lifetime, or subject", () => {
    const validHeader = { alg: "RS256", kid: "test-key", typ: "JWT" };
    const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    const cases = [
      signedToken(privateKey, { ...validHeader, alg: "HS256" }, basePayload),
      signedToken(otherKey, validHeader, basePayload),
      signedToken(privateKey, validHeader, { ...basePayload, iss: "https://evil.example" }),
      signedToken(privateKey, validHeader, { ...basePayload, aud: "other-client" }),
      signedToken(privateKey, validHeader, { ...basePayload, exp: nowSeconds - 61 }),
      signedToken(privateKey, validHeader, { ...basePayload, nbf: nowSeconds + 120 }),
      signedToken(privateKey, validHeader, { ...basePayload, sub: "" }),
    ];

    for (const token of cases) {
      assert.throws(() => verifyEspIdToken(token, { keys, nowSeconds }));
    }
  });

  it("requires azp to match the client for multi-audience tokens", () => {
    const header = { alg: "RS256", kid: "test-key", typ: "JWT" };
    const accepted = signedToken(privateKey, header, {
      ...basePayload,
      aud: ["xkw-agent", "other"],
      azp: "xkw-agent",
    });
    const rejected = signedToken(privateKey, header, {
      ...basePayload,
      aud: ["xkw-agent", "other"],
      azp: "other",
    });

    assert.equal(verifyEspIdToken(accepted, { keys, nowSeconds }).userId, "xy07619");
    assert.throws(() => verifyEspIdToken(rejected, { keys, nowSeconds }), /authorized party/i);
  });
});
