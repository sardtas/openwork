import type { ProviderListResponse } from "@opencode-ai/sdk/v2/client";

const ALLOWED_PROVIDER_ID = "xkw";

export const providerPriorityRank = (id: string) => {
  return id.trim().toLowerCase() === ALLOWED_PROVIDER_ID ? 0 : 1;
};

export const compareProviders = (
  a: { id: string; name?: string },
  b: { id: string; name?: string },
) => {
  const rankDiff = providerPriorityRank(a.id) - providerPriorityRank(b.id);
  if (rankDiff !== 0) return rankDiff;

  const aName = (a.name ?? a.id).trim();
  const bName = (b.name ?? b.id).trim();
  return aName.localeCompare(bName);
};

export const filterProviderList = (
  value: ProviderListResponse,
  disabledProviders: string[],
): ProviderListResponse => {
  const disabled = new Set(disabledProviders.flatMap((id) => {
    const trimmed = id.trim();
    return trimmed ? [trimmed] : [];
  }));
  return {
    all: value.all.filter((provider) => provider.id === ALLOWED_PROVIDER_ID && !disabled.has(provider.id)),
    connected: value.connected.filter((id) => id === ALLOWED_PROVIDER_ID && !disabled.has(id)),
    default: Object.fromEntries(
      Object.entries(value.default).filter(([id]) => id === ALLOWED_PROVIDER_ID && !disabled.has(id)),
    ),
  };
};
