export type EspAuthConfig = Readonly<{
  issuer: string;
  clientId: string;
  redirectUri: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  scope: "openid";
}>;

export const ESP_AUTH_CONFIG: EspAuthConfig = Object.freeze({
  issuer: "https://test-esp.xkw.cn",
  clientId: "xkw-agent",
  redirectUri: "http://127.0.0.1:17836/auth/callback",
  authorizationEndpoint: "https://test-esp.xkw.cn/oauth2/authorize",
  tokenEndpoint: "https://test-esp.xkw.cn/oauth2/token",
  jwksUri: "https://test-esp.xkw.cn/oauth2/jwks",
  scope: "openid",
});

export function createEspAuthConfig(): EspAuthConfig {
  return ESP_AUTH_CONFIG;
}
