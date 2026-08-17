import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const providersSource = readFileSync(
  new URL("../src/react-app/shell/providers.tsx", import.meta.url),
  "utf8",
);
const appRootSource = readFileSync(
  new URL("../src/react-app/shell/app-root.tsx", import.meta.url),
  "utf8",
);
const signInSource = readFileSync(
  new URL("../src/react-app/domains/auth/esp-signin-page.tsx", import.meta.url),
  "utf8",
);

describe("ESP authentication shell integration", () => {
  test("uses ESP provider and gate instead of Den sign-in", () => {
    expect(providersSource).toContain("<EspAuthProvider>");
    expect(providersSource).toContain("<DenAuthProvider>");
    expect(appRootSource).toContain("<EspSigninGate>");
    expect(appRootSource).toContain("<EspSigninPage />");
    expect(appRootSource.indexOf("<EspSigninGate>")).toBeLessThan(
      appRootSource.indexOf("<DenSigninGate>"),
    );
    expect(appRootSource).not.toContain("<ForcedSigninPage");
  });

  test("does not let the Den gate redirect the ESP sign-in route", () => {
    expect(appRootSource).not.toContain("} else if (onSignin) {");
    expect(appRootSource).not.toContain('navigate("/session", { replace: true });\n    } else if (!denAuth.isSignedIn');
  });

  test("opens the system browser and presents ESP-specific login copy", () => {
    expect(signInSource).toContain("espAuth.start");
    expect(signInSource).toContain("openDesktopUrl(result.authorizationUrl)");
    expect(signInSource).toContain("学科网账号登录");
    expect(signInSource).not.toContain("OpenWork Cloud");
    expect(signInSource).not.toContain("create_account");
  });
});
