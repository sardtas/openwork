const XKW_LOGIN_URL = "https://test-at-bi.xkw.cn";
const XKW_API_KEY_URL = "https://test-at-bi.xkw.cn/ai/astb/personal-ai/api-key";

export function parseXkwApiKey(payload) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.data)) return null;
  for (const item of payload.data) {
    if (!item || typeof item !== "object") continue;
    const key = typeof item.key === "string" ? item.key.trim() : "";
    if (key) return key;
  }
  return null;
}

export function createXkwBrowserAuth({
  hasApiKey,
  openLogin,
  restart,
  saveApiKey,
}) {
  let running = false;
  let saving = false;

  function stop() {
    running = false;
  }

  async function handleResponse({ url, body }) {
    if (!running || saving || url !== XKW_API_KEY_URL) return;
    let payload = null;
    try {
      payload = JSON.parse(body);
    } catch {
      return;
    }
    const key = parseXkwApiKey(payload);
    if (!key) return;

    saving = true;
    try {
      await saveApiKey(key);
      stop();
      await restart();
    } finally {
      saving = false;
    }
  }

  async function start() {
    if (running) return false;
    running = true;
    try {
      await openLogin(XKW_LOGIN_URL, stop, (response) => void handleResponse(response));
    } catch (error) {
      stop();
      throw error;
    }
    return true;
  }

  async function startIfMissing() {
    if (await hasApiKey()) return false;
    return start();
  }

  return { start, startIfMissing, stop, isRunning: () => running };
}
