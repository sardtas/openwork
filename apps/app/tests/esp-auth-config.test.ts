import { describe, expect, test } from "bun:test";

import { ESP_AUTH_CONFIG, createEspAuthConfig } from "../src/app/lib/esp-auth-config";

describe("ESP authentication configuration", () => {
  test("provides the immutable registered defaults with derived endpoints", () => {
    expect(ESP_AUTH_CONFIG).toEqual({
      issuer: "https://test-esp.xkw.cn",
      clientId: "xkw-agent",
      redirectUri: "http://127.0.0.1:17836/auth/callback",
      authorizationEndpoint: "https://test-esp.xkw.cn/oauth2/authorize",
      tokenEndpoint: "https://test-esp.xkw.cn/oauth2/token",
      jwksUri: "https://test-esp.xkw.cn/oauth2/jwks",
      scope: "openid",
    });
    expect(Object.isFrozen(ESP_AUTH_CONFIG)).toBe(true);
    expect(createEspAuthConfig()).toBe(ESP_AUTH_CONFIG);
  });
});
