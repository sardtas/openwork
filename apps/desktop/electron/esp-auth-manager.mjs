import { createHash, randomBytes } from "node:crypto";

const AUTHORIZATION_URL = "https://test-esp.xkw.cn/oauth2/authorize";
const CLIENT_ID = "xkw-agent";
const REDIRECT_URI = "http://127.0.0.1:17836/auth/callback";
const DEFAULT_TRANSACTION_TTL_MS = 5 * 60 * 1_000;

function randomBase64url(bytes = 48) {
  return randomBytes(bytes).toString("base64url");
}

function defaultChallenge(verifier) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createEspAuthManager({
  callbackServer,
  authClient,
  sessionStore,
  generateVerifier = () => randomBase64url(48),
  generateState = () => randomBase64url(32),
  challengeForVerifier = defaultChallenge,
  now = Date.now,
  transactionTtlMs = DEFAULT_TRANSACTION_TTL_MS,
}) {
  let pending = null;
  let currentSession = null;
  let lastError = null;
  let onChanged = () => {};

  function notify() {
    onChanged();
  }

  async function callbackResult(result) {
    const transaction = pending;
    pending = null;
    if (!transaction) return;
    if (result.type !== "success") {
      lastError = result.type === "timeout" ? "认证超时，请重试。" : "认证未完成，请重试。";
      notify();
      return;
    }
    if (result.state !== transaction.state || now() - transaction.createdAt > transactionTtlMs) {
      lastError = "认证请求已失效，请重试。";
      notify();
      return;
    }
    try {
      currentSession = await authClient.exchangeCode({
        code: result.code,
        codeVerifier: transaction.codeVerifier,
      });
      await sessionStore.write(currentSession);
      lastError = null;
    } catch (error) {
      currentSession = null;
      lastError = error instanceof Error ? error.message : "认证失败，请重试。";
    }
    notify();
  }

  callbackServer.setOnResult?.(callbackResult);

  async function start() {
    await callbackServer.stop();
    const codeVerifier = generateVerifier();
    const state = generateState();
    const codeChallenge = await challengeForVerifier(codeVerifier);
    pending = { codeVerifier, state, createdAt: now() };
    currentSession = null;
    lastError = null;
    await callbackServer.start({ expectedState: state });
    const url = new URL(AUTHORIZATION_URL);
    url.searchParams.set("client_id", CLIENT_ID);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid");
    url.searchParams.set("redirect_uri", REDIRECT_URI);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    notify();
    return /** @type {const} */ ({ status: "authorizing", authorizationUrl: url.toString() });
  }

  async function status() {
    if (!currentSession) {
      currentSession = await sessionStore.read();
    }
    if (currentSession && currentSession.reauthenticateAt <= now()) {
      currentSession = null;
      await sessionStore.clear();
    }
    if (currentSession) {
      return /** @type {const} */ ({
        status: "signed_in",
        userId: currentSession.userId,
        expiresAt: currentSession.expiresAt,
        error: null,
      });
    }
    return /** @type {const} */ ({
      status: pending ? "authorizing" : lastError ? "error" : "signed_out",
      userId: null,
      expiresAt: null,
      ...(lastError ? { error: lastError } : {}),
    });
  }

  async function runtimeProvider() {
    await status();
    if (!currentSession) throw new Error("ESP authentication is required.");
    return {
      accessToken: currentSession.accessToken,
      models: await authClient.listModels({ accessToken: currentSession.accessToken }),
    };
  }

  async function logout() {
    pending = null;
    currentSession = null;
    lastError = null;
    await callbackServer.stop();
    await sessionStore.clear();
    notify();
  }

  function setOnChanged(handler) {
    onChanged = handler;
  }

  return { start, status, runtimeProvider, logout, setOnChanged };
}
