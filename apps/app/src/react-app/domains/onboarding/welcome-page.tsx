/** @jsxImportSource react */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ShareIcon, UserGroupIcon } from "@heroicons/react/24/solid";
import { PaperGrainGradient } from "@openwork/ui/react";

import { t } from "../../../i18n";
import { xkwBrowserAuthStart } from "@/app/lib/desktop";
import {
  Page,
  PageBackground,
  PageDescription,
  PageHeader,
  PageTitle,
  PageTitlebarRegion,
} from "@/components/page";
import { Button } from "@/components/ui/button";
import { ScrollArea, ScrollAreaViewport } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { OrganizationServerAffordance } from "../settings/cloud/organization-server-affordance";

interface BrandIconProps {
  slug: string;
  className?: string;
}

function BrandIcon({ slug, className }: BrandIconProps) {
  return (
    <img
      className={cn("block size-4", className)}
      src={`https://cdn.simpleicons.org/${slug}/_/777b84`}
      alt=""
      loading="lazy"
    />
  );
}

const capabilities = [
  {
    slug: "googlesheets",
    title: "Edit spreadsheets",
    desc: "Create, clean, and transform CSV and Excel files.",
  },
  {
    slug: "semanticweb",
    title: "Control your browser",
    desc: "Automate the built-in browser for repetitive web tasks.",
  },
  {
    slug: "apple",
    title: "Organize files",
    desc: "Read, write, and manage files and folders.",
  },
  {
    slug: "zapier",
    title: "Automate tasks",
    desc: "Build reusable workflows with skills and commands.",
  },
  {
    slug: "medium",
    title: "Generate content",
    desc: "Draft documents, emails, and reports.",
  },
  {
    slug: "stripe",
    title: "Connect to APIs",
    desc: "Plug into external services and tools via MCP.",
  },
];

function ShowcasePanel() {
  const browserHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const browser = window.__OPENWORK_ELECTRON__?.browser;
    const host = browserHostRef.current;
    if (!browser || !host) return;

    let frame = 0;
    const syncBounds = () => {
      const bounds = host.getBoundingClientRect();
      void browser.show?.({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      });
      frame = window.requestAnimationFrame(syncBounds);
    };
    void xkwBrowserAuthStart();
    frame = window.requestAnimationFrame(syncBounds);

    return () => {
      window.cancelAnimationFrame(frame);
      void browser.hide?.();
    };
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-foreground">
          连接您的AI
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div ref={browserHostRef} className="col-span-2 h-[500px] overflow-hidden rounded-lg border" />
      </div>
    </div>
  );
}

type WelcomePageProps = {
  onGetStarted: () => void;
  getStartedLabel?: string;
  busy?: boolean;
  error?: string | null;
  manualFolder?: string;
  onManualFolderChange?: (value: string) => void;
  onUseManualFolder?: () => void;
  showManualFolder?: boolean;
  onTeamSignIn?: () => void;
  onJoinOrganization: () => void;
  organizationServerBusy: boolean;
  organizationServerError: string | null;
  organizationServerUrl: string;
  onOrganizationServerSave: (url: string) => Promise<boolean>;
};

type OnboardingStepProps = {
  number: string;
  title: string;
  children: ReactNode;
};

function OnboardingStep({ number, title, children }: OnboardingStepProps) {
  return (
    <div className="flex items-start gap-4">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-sm font-medium text-foreground">
        {number}
      </div>
      <div className="flex flex-col gap-0.5 pt-1">
        <div className="text-base font-medium text-foreground">{title}</div>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

export function WelcomePage({
  onGetStarted,
  getStartedLabel,
  busy,
  error,
  manualFolder,
  onManualFolderChange,
  onUseManualFolder,
  showManualFolder,
  onTeamSignIn,
  onJoinOrganization,
  organizationServerBusy,
  organizationServerError,
  organizationServerUrl,
  onOrganizationServerSave,
}: WelcomePageProps) {
  const [xkwLoginHint, setXkwLoginHint] = useState<string | null>(null);

  const handleGetStarted = async () => {
    const { authenticated } = await xkwBrowserAuthStart();
    if (authenticated) {
      onGetStarted();
      return;
    }
    setXkwLoginHint("请在右侧扫码登录");
  };

  return (
    <Page className="min-h-screen">
      <PageBackground />

      <PageTitlebarRegion />

      <ScrollArea className="relative z-10">
        <ScrollAreaViewport>
          <div className="flex min-h-screen">
            {/* ---- Left: onboarding steps ---- */}
            <div className="flex w-full flex-col items-center justify-center px-8 py-16 lg:w-[45%] lg:px-12">
              <div className="flex w-full max-w-md flex-col gap-10">
                {/* Header */}
                <PageHeader className="text-left">
                  <PageTitle>{t("welcome.title")}</PageTitle>
                  <PageDescription>{t("welcome.subtitle")}</PageDescription>
                </PageHeader>

                {/* Steps */}
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <h2 className="text-lg font-semibold tracking-tight text-foreground">
                      Get started
                    </h2>
                  </div>
                  <OnboardingStep number="1" title="扫码登录">
                    在右侧扫码登录您的OA账号.
                  </OnboardingStep>
                  <OnboardingStep number="2" title="选择一个文件夹作为工作目录">
                    尽量选择空文件夹作为工作目录.
                  </OnboardingStep>
                  <OnboardingStep number="3" title="开始对话">
                    选择新建文件或打开一个对话窗口来开始.
                  </OnboardingStep>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    onClick={() => void handleGetStarted()}
                    disabled={busy}
                  >
                    {busy
                      ? t("welcome.creating_workspace")
                      : (getStartedLabel || t("welcome.get_started"))}
                  </Button>
                  {xkwLoginHint ? (
                    <p className="text-center text-sm font-medium text-foreground">
                      {xkwLoginHint}
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2">
                    <div className="text-xs font-medium text-muted-foreground">
                       
                    </div>
                  </div>
                  <OrganizationServerAffordance
                    busy={organizationServerBusy}
                    error={organizationServerError}
                    onSave={onOrganizationServerSave}
                    url={organizationServerUrl}
                  />
                  {error ? (
                    <p className="text-center text-xs text-destructive">{error}</p>
                  ) : null}
                  {showManualFolder ? (
                    <div className="rounded-xl border border-dashed border-border p-3">
                      <label className="grid gap-2 text-xs font-medium text-muted-foreground">
                        Daytona folder path
                        <input
                          className="h-9 rounded-md border border-input bg-background px-3 text-sm font-normal text-foreground outline-none focus:border-ring"
                          value={manualFolder ?? ""}
                          onChange={(event) => onManualFolderChange?.(event.target.value)}
                          placeholder=""
                        />
                      </label>
                      <Button
                        className="mt-2 w-full"
                        variant="outline"
                        onClick={onUseManualFolder}
                        disabled={busy || !manualFolder?.trim()}
                      >
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* ---- Right: shader outer card > white inner card ---- */}
            <div className="hidden lg:flex lg:w-[55%] lg:items-center lg:justify-center lg:p-6">
              <div className="relative w-full max-w-xl overflow-hidden rounded-3xl">
                {/* Shader background */}
                <div className="absolute inset-0 z-0">
                  <PaperGrainGradient
                    className="size-full bg-white"
                    speed={0}
                    scale={1}
                    rotation={0}
                    offsetX={0}
                    offsetY={0}
                    softness={0.5}
                    intensity={0.5}
                    noise={0.25}
                    shape="corners"
                    frame={37706.748}
                    colors={["#0E33D9", "#FF7E2E", "#FFE340", "#000000"]}
                    colorBack="#00000000"
                  />
                </div>

                {/* Inner white card */}
                <div className="relative z-10 m-3 rounded-2xl bg-background p-7">
                  <ShowcasePanel />
                </div>
              </div>
            </div>
          </div>
        </ScrollAreaViewport>
      </ScrollArea>
    </Page>
  );
}
