import { verifyEspIdToken } from "./esp-id-token.mjs";

const ESP_TOKEN_URL = "https://test-esp.xkw.cn/oauth2/token";
const ESP_JWKS_URL = "https://test-esp.xkw.cn/oauth2/jwks";
const ESP_MODELS_URL = "https://test-esp.xkw.cn/ai/v1/models";
const ESP_CLIENT_ID = "xkw-agent";
const ESP_REDIRECT_URI = "http://127.0.0.1:17836/auth/callback";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function jsonResponse(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("ESP authentication response was not JSON.");
  }
  try {
    return await response.json();
  } catch {
    throw new Error("ESP authentication response was invalid.");
  }
}

function espError(payload, status) {
  if (!isObject(payload)) return new Error(`ESP authentication failed (${status}).`);
  const description = typeof payload.error_description === "string"
    ? payload.error_description.trim()
    : "ESP authentication failed";
  const code = typeof payload.error_code === "string" ? payload.error_code.trim() : "";
  return new Error(code ? `${description} (${code})` : description);
}

function validTokenPayload(payload) {
  if (!isObject(payload)) return null;
  const accessToken = typeof payload.access_token === "string" ? payload.access_token.trim() : "";
  const idToken = typeof payload.id_token === "string" ? payload.id_token.trim() : "";
  const tokenType = typeof payload.token_type === "string" ? payload.token_type.trim() : "";
  const scope = typeof payload.scope === "string" ? payload.scope.trim() : "";
  const expiresIn = payload.expires_in;
  if (!accessToken || !idToken || tokenType.toLowerCase() !== "bearer") return null;
  if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn) || expiresIn <= 0) return null;
  return { accessToken, idToken, tokenType: "Bearer", scope, expiresIn };
}

export function createEspAuthClient({
  fetch: fetchImpl = globalThis.fetch,
  verifyIdToken = verifyEspIdToken,
  now = Date.now,
} = {}) {
  async function exchangeCode({ code, codeVerifier }) {
    const form = new URLSearchParams({
      grant_type: "authorization_code",
      redirect_uri: ESP_REDIRECT_URI,
      code,
      client_id: ESP_CLIENT_ID,
      code_verifier: codeVerifier,
    });
    const tokenResponse = await fetchImpl(ESP_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const tokenPayload = await jsonResponse(tokenResponse);
    if (!tokenResponse.ok) throw espError(tokenPayload, tokenResponse.status);
    const token = validTokenPayload(tokenPayload);
    if (!token) throw new Error("ESP token response was incomplete or invalid.");

    const jwksResponse = await fetchImpl(ESP_JWKS_URL, {
      method: "GET",
      headers: { accept: "application/json" },
    });
    const jwks = await jsonResponse(jwksResponse);
    if (!jwksResponse.ok || !isObject(jwks) || !Array.isArray(jwks.keys)) {
      throw new Error("ESP signing keys could not be loaded.");
    }
    const identity = verifyIdToken(token.idToken, { keys: jwks.keys });
    const issuedAt = now();
    const expiresAt = issuedAt + token.expiresIn * 1_000;
    const reauthenticateAt = issuedAt + Math.max(0, token.expiresIn - 600) * 1_000;
    return {
      userId: identity.userId,
      accessToken: token.accessToken,
      tokenType: token.tokenType,
      scope: token.scope,
      issuedAt,
      expiresAt,
      reauthenticateAt,
    };
  }

  async function listModels({ accessToken }) {
    const modelsResponse = await fetchImpl(ESP_MODELS_URL, {
      method: "GET",
      headers: {
        accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const payload = await jsonResponse(modelsResponse);
    if (!modelsResponse.ok) throw espError(payload, modelsResponse.status);
    if (!isObject(payload) || !Array.isArray(payload.data)) {
      throw new Error("ESP model response was invalid.");
    }
    const models = payload.data.flatMap((value) => {
      if (!isObject(value)) return [];
      const id = typeof value.id === "string" ? value.id.trim() : "";
      return id ? [{ id, name: id }] : [];
    });
    if (models.length === 0) throw new Error("ESP returned no available models.");
    return models;
  }

  return { exchangeCode, listModels };
}
