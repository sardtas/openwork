import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const welcomePageSource = readFileSync(
  new URL("../src/react-app/domains/onboarding/welcome-page.tsx", import.meta.url),
  "utf8",
);
const welcomeRouteSource = readFileSync(
  new URL("../src/react-app/shell/welcome-route.tsx", import.meta.url),
  "utf8",
);

describe("ESP welcome workspace selection", () => {
  test("does not offer OpenWork Cloud sign-in", () => {
    expect(welcomePageSource).not.toContain("onTeamSignIn");
    expect(welcomePageSource).not.toContain("welcome-team-signin");
    expect(welcomeRouteSource).not.toContain("handleTeamSignIn");
    expect(welcomeRouteSource).not.toContain("buildDenAuthUrl");
  });

  test("labels the primary action as choosing a work directory", () => {
    expect(welcomePageSource).toContain('getStartedLabel || "选择工作目录"');
    expect(welcomePageSource).not.toContain('t("welcome.use_without_cloud")');
  });

  test("skips the OpenWork attribution survey", () => {
    expect(welcomeRouteSource).not.toContain("AttributionStep");
    expect(welcomeRouteSource).not.toContain("attributionStep");
    expect(welcomeRouteSource).not.toContain('type: "attribution-step"');
    expect(welcomeRouteSource).not.toContain("attribution_survey_");
  });

  test("skips the stock provider selection screen", () => {
    expect(welcomeRouteSource).not.toContain("ProviderSelectionStep");
    expect(welcomeRouteSource).not.toContain("providerStep");
    expect(welcomeRouteSource).not.toContain("OpenWorkModels");
  });
});