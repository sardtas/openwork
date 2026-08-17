import { createPublicKey, verify } from "node:crypto";

const ESP_ISSUER = "https://test-esp.xkw.cn";
const ESP_CLIENT_ID = "xkw-agent";
const CLOCK_SKEW_SECONDS = 60;

function decodeJsonSegment(segment, label) {
  try {
    const value = JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(`${label} must be an object`);
    }
    return value;
  } catch {
    throw new Error(`ESP ID token ${label} is invalid.`);
  }
}

function stringClaim(payload, name) {
  const value = payload[name];
  return typeof value === "string" ? value : "";
}

function numberClaim(payload, name) {
  const value = payload[name];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function audienceIncludes(payload, clientId) {
  const audience = payload.aud;
  if (typeof audience === "string") return audience === clientId;
  return Array.isArray(audience) && audience.every((item) => typeof item === "string")
    ? audience.includes(clientId)
    : false;
}

export function verifyEspIdToken(token, {
  keys,
  nowSeconds = Math.floor(Date.now() / 1_000),
  issuer = ESP_ISSUER,
  clientId = ESP_CLIENT_ID,
  clockSkewSeconds = CLOCK_SKEW_SECONDS,
}) {
  if (typeof token !== "string") throw new Error("ESP ID token is missing.");
  const segments = token.split(".");
  if (segments.length !== 3) throw new Error("ESP ID token format is invalid.");

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  const header = decodeJsonSegment(encodedHeader, "header");
  const payload = decodeJsonSegment(encodedPayload, "payload");
  if (header.alg !== "RS256") throw new Error("ESP ID token algorithm is not allowed.");
  const keyId = typeof header.kid === "string" ? header.kid : "";
  const key = Array.isArray(keys)
    ? keys.find((candidate) => candidate?.kid === keyId && candidate?.alg === "RS256" && candidate?.use === "sig")
    : null;
  if (!key) throw new Error("ESP ID token signing key was not found.");

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signatureValid = verify(
    "RSA-SHA256",
    Buffer.from(signingInput),
    createPublicKey({ key, format: "jwk" }),
    Buffer.from(encodedSignature, "base64url"),
  );
  if (!signatureValid) throw new Error("ESP ID token signature is invalid.");

  if (stringClaim(payload, "iss") !== issuer) throw new Error("ESP ID token issuer is invalid.");
  if (!audienceIncludes(payload, clientId)) throw new Error("ESP ID token audience is invalid.");
  if (Array.isArray(payload.aud) && payload.aud.length > 1 && stringClaim(payload, "azp") !== clientId) {
    throw new Error("ESP ID token authorized party is invalid.");
  }

  const expiresAt = numberClaim(payload, "exp");
  const issuedAt = numberClaim(payload, "iat");
  const notBefore = numberClaim(payload, "nbf");
  if (expiresAt === null || nowSeconds - clockSkewSeconds >= expiresAt) {
    throw new Error("ESP ID token has expired.");
  }
  if (issuedAt === null || issuedAt > nowSeconds + clockSkewSeconds) {
    throw new Error("ESP ID token issued-at time is invalid.");
  }
  if (notBefore !== null && notBefore > nowSeconds + clockSkewSeconds) {
    throw new Error("ESP ID token is not active yet.");
  }

  const userId = stringClaim(payload, "sub").trim();
  if (!userId) throw new Error("ESP ID token subject is missing.");

  return { userId, issuedAt, expiresAt, claims: payload };
}
