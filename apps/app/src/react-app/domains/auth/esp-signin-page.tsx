/** @jsxImportSource react */
import { useCallback, useState } from "react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Dithering } from "@paper-design/shaders-react";

import { openDesktopUrl } from "../../../app/lib/desktop";
import { Button } from "@/components/ui/button";
import { useEspAuth } from "./esp-auth-provider";

export function EspSigninPage() {
  const espAuth = useEspAuth();
  const [busy, setBusy] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  const beginSignin = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setOpenError(null);
    try {
      const result = await espAuth.start();
      await openDesktopUrl(result.authorizationUrl);
    } catch (error) {
      setOpenError(error instanceof Error ? error.message : "无法打开认证页面。");
      await espAuth.refresh();
    } finally {
      setBusy(false);
    }
  }, [busy, espAuth]);

  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-[0.1] dark:invert">
        <Dithering
          className="size-full"
          speed={0.01}
          shape="warp"
          type="2x2"
          size={20.3}
          scale={1.19}
          frame={264559.21}
          colorBack="#00000000"
          colorFront="#000000"
        />
      </div>
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-6 py-16">
        <div className="w-full max-w-[720px] rounded-3xl border border-border bg-background px-8 py-12 sm:px-16 sm:py-16">
          <div className="flex items-center gap-3 text-sm font-semibold">
            <ShieldCheck className="size-6" />
            XKW Agent
          </div>
          <div className="mt-12 max-w-xl">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">使用学科网账号登录</h1>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              登录将在系统浏览器中完成。认证成功后会自动返回本应用，无需复制授权码。
            </p>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button onClick={() => void beginSignin()} disabled={busy || espAuth.status === "authorizing"}>
              {busy || espAuth.status === "authorizing" ? "等待认证…" : "学科网账号登录"}
              <ArrowUpRight className="size-4" />
            </Button>
          </div>
          {openError || espAuth.error ? (
            <div className="mt-6 rounded-xl border border-red-7/30 bg-red-1/40 px-4 py-3 text-sm text-red-11">
              {openError ?? espAuth.error}
            </div>
          ) : null}
          <p className="mt-8 text-xs text-muted-foreground">
            回调地址固定为 http://127.0.0.1:17836/auth/callback。若端口被占用，请关闭占用程序后重试。
          </p>
        </div>
      </div>
    </div>
  );
}
