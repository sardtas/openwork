import { createServer } from "node:http";

export const ESP_CALLBACK_HOST = "127.0.0.1";
export const ESP_CALLBACK_PORT = 17836;
export const ESP_CALLBACK_PATH = "/auth/callback";
export const ESP_CALLBACK_URI = `http://${ESP_CALLBACK_HOST}:${ESP_CALLBACK_PORT}${ESP_CALLBACK_PATH}`;

const MAX_AUTHORIZATION_CODE_BYTES = 512;
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1_000;

const SUCCESS_PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>认证成功</title></head><body><main><h1>认证成功</h1><p>可以关闭此窗口并返回应用。</p></main></body></html>`;
const FAILURE_PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>认证未完成</title></head><body><main><h1>认证未完成</h1><p>请返回应用重试。</p></main></body></html>`;

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    "x-content-type-options": "nosniff",
  });
  response.end(html);
}

function byteLength(value) {
  return Buffer.byteLength(value, "utf8");
}

export function createEspAuthCallbackServer({
  host = ESP_CALLBACK_HOST,
  port = ESP_CALLBACK_PORT,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  onResult = () => {},
} = {}) {
  let server = null;
  let timeout = null;
  let expectedState = "";
  let completed = false;
  /** @type {(result: unknown) => void | Promise<void>} */
  let resultHandler = onResult;

  function isRunning() {
    return server?.listening === true;
  }

  async function stop() {
    if (timeout) {
      clearTimeout(timeout);
      timeout = null;
    }
    const active = server;
    server = null;
    expectedState = "";
    if (!active?.listening) return;
    await new Promise((resolve) => active.close(resolve));
  }

  async function complete(result) {
    if (completed) return;
    completed = true;
    try {
      await resultHandler(result);
    } finally {
      await stop();
    }
  }

  function handleRequest(request, response) {
    const url = new URL(request.url ?? "/", `http://${host}:${port}`);
    if (url.pathname !== ESP_CALLBACK_PATH) {
      sendHtml(response, 404, FAILURE_PAGE);
      return;
    }
    if (request.method !== "GET") {
      response.setHeader("allow", "GET");
      sendHtml(response, 405, FAILURE_PAGE);
      return;
    }
    if (completed) {
      sendHtml(response, 410, FAILURE_PAGE);
      return;
    }

    const state = url.searchParams.get("state") ?? "";
    if (!state || state !== expectedState) {
      sendHtml(response, 400, FAILURE_PAGE);
      return;
    }

    const error = url.searchParams.get("error")?.trim() ?? "";
    if (error) {
      sendHtml(response, 400, FAILURE_PAGE);
      void complete({ type: "error", error, state });
      return;
    }

    const code = url.searchParams.get("code")?.trim() ?? "";
    if (!code || byteLength(code) > MAX_AUTHORIZATION_CODE_BYTES) {
      sendHtml(response, 400, FAILURE_PAGE);
      return;
    }

    sendHtml(response, 200, SUCCESS_PAGE);
    void complete({ type: "success", code, state });
  }

  async function start({ expectedState: nextExpectedState }) {
    if (isRunning()) {
      throw new Error("ESP authentication callback listener is already running.");
    }
    if (typeof nextExpectedState !== "string" || !nextExpectedState) {
      throw new Error("ESP authentication state is required.");
    }

    expectedState = nextExpectedState;
    completed = false;
    const nextServer = createServer(handleRequest);
    server = nextServer;

    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          nextServer.off("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          nextServer.off("error", onError);
          resolve();
        };
        nextServer.once("error", onError);
        nextServer.once("listening", onListening);
        nextServer.listen({ host, port });
      });
    } catch (error) {
      server = null;
      expectedState = "";
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`ESP authentication callback port is already in use: ${reason}`);
    }

    timeout = setTimeout(() => {
      void complete({ type: "timeout" });
    }, timeoutMs);
    timeout.unref?.();

    const address = nextServer.address();
    const listeningPort = typeof address === "object" && address ? address.port : port;
    return { host, port: listeningPort, path: ESP_CALLBACK_PATH };
  }

  function setOnResult(handler) {
    resultHandler = handler;
  }

  return { start, stop, isRunning, setOnResult };
}
