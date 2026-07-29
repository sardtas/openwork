import { describe, expect, test } from "bun:test";

import { isXkwAuthenticationError } from "../src/react-app/domains/session/sync/session-sync";

describe("isXkwAuthenticationError", () => {
  test("matches nested XKW 401 and 403 provider errors", () => {
    expect(isXkwAuthenticationError({ data: { providerID: "xkw", statusCode: 401 } })).toBe(true);
    expect(isXkwAuthenticationError({ cause: { data: { providerId: "XKW", status: 403 } } })).toBe(true);
    expect(
      isXkwAuthenticationError({
        statusCode: 401,
        metadata: { providerID: "xkw" },
      }),
    ).toBe(true);
  });

  test("matches the provider-less missing-apiKey response emitted by sessions", () => {
    expect(
      isXkwAuthenticationError(
        '非法请求，缺少apiKey\nStatus: 401\nResponse: {"id":"request-id","error":{"code":"401","message":"非法请求，缺少apiKey"}}',
      ),
    ).toBe(true);
    expect(
      isXkwAuthenticationError({
        status: 403,
        responseBody: '{"error":{"message":"Missing API Key"}}',
      }),
    ).toBe(true);
  });

  test("rejects unrelated provider-less 401 responses", () => {
    expect(isXkwAuthenticationError({ status: 401, message: "Unauthorized" })).toBe(false);
    expect(isXkwAuthenticationError("Unauthorized\nStatus: 401")).toBe(false);
    expect(isXkwAuthenticationError({ status: 500, error: { message: "缺少apiKey" } })).toBe(false);
    expect(isXkwAuthenticationError({ status: 401, message: "missing credentials" })).toBe(false);
  });

  test("rejects other providers and non-authentication failures", () => {
    expect(isXkwAuthenticationError({ data: { providerID: "xkw", statusCode: 500 } })).toBe(false);
    expect(isXkwAuthenticationError({ data: { providerID: "openai", statusCode: 401 } })).toBe(false);
    expect(isXkwAuthenticationError({ metadata: { statusCode: 401 } })).toBe(false);
    expect(isXkwAuthenticationError({ metadata: { providerID: "xkw" } })).toBe(false);
    expect(isXkwAuthenticationError(new Error("network timeout"))).toBe(false);
  });
});
