---
name: "openwork-project"
description: "OpenWork project architecture and change navigation for Desktop, ESP/XKW, remote Worker, and MCP authentication. Invoke for any task in this repository involving these areas."
---

# OpenWork Project Guide

Use this skill when working in `/home/yangyong/git2/openwork`, especially for Desktop UI, `esp.xkw.cn`/XKW provider authentication, remote Worker authentication, MCP configuration, or MCP OAuth/token changes.

## Working rules

- Read `/home/yangyong/git2/openwork/AGENTS.md` before making changes.
- Use `pnpm`; never use npm or yarn.
- Treat `apps/app` as the Desktop renderer. Do not look for a separate Electron-only frontend.
- Keep changes small and use existing components from `@/components` where possible.
- Do not mix Den sessions, Worker tokens, XKW model keys, and MCP credentials. They are separate authentication domains.
- Changes observable outside the process require the repository's `fraimz` validation flow. Feature work follows the voiceover-first workflow in `AGENTS.md`.

## Project purpose

OpenWork is a local-first, cloud-ready AI workbench powered by OpenCode. It provides:

- Agent sessions and model execution through OpenCode.
- Local and remote Workspace/Worker management.
- Skills, plugins, MCP servers, environment variables, approvals, and filesystem APIs.
- A shared React UI for Electron Desktop and Web deployments.
- Den cloud/enterprise services for organizations, hosted workers, login, policy, inference, and enterprise MCP.
- Telegram as the clearly implemented direct messaging transport; Slack is primarily connected as MCP.

## Repository map

- `apps/app`: React 19/Vite renderer shared by Desktop and Web.
  - `src/app`: framework-independent clients, protocols, types, and utilities.
  - `src/react-app/kernel`: runtime clients, SDK, sync, and providers.
  - `src/react-app/domains`: sessions, workspaces, settings, connections, cloud, and onboarding UI.
  - `src/react-app/shell`: application shell, routing, and Desktop runtime boot.
- `apps/desktop`: Electron shell, preload/IPC, native capabilities, deep links, updater, and local runtime lifecycle.
- `apps/server`: OpenWork Server APIs, Workspace/config persistence, MCP, skills, plugins, files, approvals, events, and managed OpenCode.
- `apps/orchestrator`: headless OpenWork Server + OpenCode worker orchestration CLI.
- `apps/installer`: install links and `desktop-bootstrap.json` provisioning.
- `packages/types`: shared renderer/Electron/server/Den wire contracts.
- `packages/connect-link`: remote Worker connection link protocol.
- `packages/install-config`: install link and Desktop bootstrap schemas.
- `packages/openwork-ui-mcp`: exposes renderer state/actions as MCP tools.
- `packages/enterprise-mcp-client`: enterprise MCP OAuth client.
- `ee/apps/den-api`: Den authentication, organizations, hosted workers, enterprise MCP, and policy APIs.
- `ee/apps/den-web`: Den management frontend and Desktop login handoff.
- `ee/apps/inference`: organization model catalog, credentials, limits, and inference proxy.
- `ee/packages/den-db`: Den Drizzle schemas and migrations.

## Runtime architecture

```text
React renderer (apps/app)
  |-- HTTP --> OpenWork Server --> managed OpenCode server
  |-- HTTP --> Den API
  `-- preload/IPC --> Electron main (apps/desktop)

Desktop/Web client
  `-- HTTP + credentials --> Remote Worker
                              |-- OpenWork Server
                              `-- OpenCode
```

Important boundaries:

- OpenCode executes agents, sessions, models, and tools.
- OpenWork Server manages workspaces, resources, security, persistence, and OpenCode proxy/lifecycle.
- Electron owns native windows, files, deep links, IPC, and local runtime startup.
- A Worker is an OpenWork Server + OpenCode + Workspace runtime, not a separate frontend.

Key entry points:

- Renderer architecture: `apps/app/src/react-app/ARCHITECTURE.md`
- Main shell: `apps/app/src/react-app/shell/session-route.tsx`
- Desktop runtime boot: `apps/app/src/react-app/shell/desktop-runtime-boot.ts`
- Renderer Desktop bridge: `apps/app/src/app/lib/desktop.ts`
- Electron preload: `apps/desktop/electron/preload.mjs`
- Electron main: `apps/desktop/electron/main.mjs`
- Workspace persistence: `apps/desktop/electron/workspace-store.mjs`
- Server CLI wrapper: `apps/server/bin/openwork-server.mjs`
- Server implementation: `apps/server/src/server.ts`
- Managed OpenCode startup: `apps/server/src/embedded.ts`, `apps/server/src/managed-opencode.ts`

`apps/server/bin/openwork-server.mjs` is only the Server CLI launcher. It is normally not the place to change Desktop UI or authentication behavior.

## Desktop UI navigation

Start Desktop UI changes under `apps/app/src/react-app/domains`:

- Settings: `apps/app/src/react-app/domains/settings`
- Connections and MCP/provider authentication: `apps/app/src/react-app/domains/connections`
- Workspace and remote Worker UI: `apps/app/src/react-app/domains/workspace`
- Den login/cloud state: `apps/app/src/react-app/domains/cloud`
- Session/application orchestration: `apps/app/src/react-app/shell/session-route.tsx`

Only modify `apps/desktop/electron` when the change requires native capabilities, deep links, IPC, secure storage, process management, or window behavior.

Desktop IPC path:

```text
React call
  -> apps/app/src/app/lib/desktop.ts
  -> apps/desktop/electron/preload.mjs
  -> openwork:desktop IPC
  -> apps/desktop/electron/main.mjs
  -> native/runtime implementation
```

## ESP/XKW model authentication

Current behavior:

- XKW is an OpenAI-compatible provider, not a standalone user-login implementation.
- Provider base URL: `https://esp.xkw.cn/ai/v1`.
- Credential environment variable: `XKW_API_KEY`.
- Provider definition: `apps/server/src/openwork-runtime-config.ts`.
- Provider UI/store is restricted to provider ID `xkw`.

Current data flow:

```text
Provider Auth UI
  -> submitProviderApiKey
  -> OpenWork Server PUT /env
  -> user env.json
  -> managed OpenCode process receives XKW_API_KEY
  -> OpenCode calls esp.xkw.cn/ai/v1
```

Primary files:

- Provider modal: `apps/app/src/react-app/domains/connections/provider-auth/provider-auth-modal.tsx`
- Provider store/API key submission: `apps/app/src/react-app/domains/connections/provider-auth/store.ts`
- Provider filtering: `apps/app/src/react-app/infra/provider-list-query.ts`
- Default model: `apps/app/src/app/constants.ts`
- Runtime provider config: `apps/server/src/openwork-runtime-config.ts`
- Runtime provider tests: `apps/server/src/openwork-runtime-config.test.ts`
- User environment routes: `apps/server/src/routes/core.ts`
- Environment persistence: `apps/server/src/env-file.ts`
- OpenCode environment injection: `apps/server/src/embedded.ts`

Before implementing ESP authentication, determine which contract is required:

1. Manual XKW API key only.
2. ESP account/browser SSO login.
3. ESP login token exchanged for an XKW model API key.
4. ESP identity/token also protects remote Workers.

Do not implement these as one credential unless the upstream protocol explicitly defines that behavior.

### Browser login reference

If ESP uses OAuth/SSO, follow the existing Den Desktop handoff pattern while creating a separate ESP client/session:

- Login URL: `apps/app/src/app/lib/den.ts`
- Deep-link parser: `apps/app/src/app/lib/openwork-links.ts`
- Renderer auth listener: `apps/app/src/react-app/domains/cloud/den-auth-provider.tsx`
- Grant exchange/persistence: `apps/app/src/app/lib/den-handoff.ts`
- Electron deep-link forwarding: `apps/desktop/electron/main.mjs`, `apps/desktop/electron/preload.mjs`
- Server handoff example: `ee/apps/den-api/src/routes/auth/desktop-handoff.ts`

Electron already forwards `openwork://` deep links. A new ESP callback normally needs a dedicated parser and auth provider, not a second IPC channel.

## Remote Worker authentication

Current credentials:

- `openworkToken` becomes `Authorization: Bearer <token>`.
- `openworkHostToken` becomes `X-OpenWork-Host-Token`.

UI-to-runtime path:

- Form modal: `apps/app/src/react-app/domains/workspace/create-remote-workspace-modal.tsx`
- URL/token fields: `apps/app/src/react-app/domains/workspace/remote-workspace-fields.tsx`
- Submit orchestration: `apps/app/src/react-app/shell/session-route.tsx`, `handleCreateRemoteWorkspace`
- Electron command: `workspaceCreateRemote`
- Desktop discovery/persistence: `apps/desktop/electron/workspace-store.mjs`, `createRemoteWorkspace`
- Shared HTTP headers/client: `apps/app/src/app/lib/openwork-server.ts`
- Web-mode API: `apps/server/src/routes/workspaces.ts`, `POST /workspaces/remote`

Desktop and Web differ:

- Desktop creates/discovers remote workspaces directly in Electron's workspace store.
- Web calls OpenWork Server's remote workspace route.
- Authentication changes must keep both paths consistent.

Current Desktop Worker tokens are stored in Electron `userData/openwork-workspaces.json`. Do not place a long-lived ESP refresh token there without introducing an explicit secure credential design.

## Authentication stores and boundaries

Current sensitive persistence surfaces:

- XKW API key: user `env.json`; default Linux/macOS path `~/.config/openwork/env.json`, created with mode `0600`.
- Remote Worker tokens: Electron `openwork-workspaces.json`, currently plain JSON.
- Den session token: renderer `localStorage`, key `openwork.den.authToken`.
- OpenWork server settings: renderer `localStorage`, including server token and host token.
- OpenCode MCP OAuth credentials: `~/.config/opencode/mcp-auth.json`.
- Runtime MCP headers: runtime SQLite or fallback `opencode.json`; not field-level encrypted.
- Den enterprise MCP credentials: encrypted database columns.

When adding refresh tokens or long-lived credentials, prefer an explicit secure-storage design rather than reusing the nearest existing string field.

## Desktop/Workspace MCP

Desktop MCP is configured in Settings and ultimately connected by OpenCode.

Current support:

- Local stdio MCP with command and environment.
- Remote MCP URL.
- OpenCode-managed OAuth.
- Pre-registered OAuth client ID, optional secret, and scope.
- `McpServerConfig.headers` at the type/config level.
- Automatic Bearer header for built-in OpenWork UI/Cloud MCP.
- No normal Add MCP UI for arbitrary API token/custom headers.
- No complete edit-authentication modal; adding the same slug acts like replacement.

Primary files:

- Settings page: `apps/app/src/react-app/domains/settings/pages/mcp-view.tsx`
- Add modal: `apps/app/src/react-app/domains/connections/modals/add-mcp-modal.tsx`
- Auth modal: `apps/app/src/react-app/domains/connections/mcp-auth-modal.tsx`
- Config/status types: `apps/app/src/app/types.ts`
- Add/status/sync logic: `apps/app/src/react-app/domains/connections/store.ts`
- OpenWork Server client: `apps/app/src/app/lib/openwork-server.ts`
- MCP config operations: `apps/server/src/mcp.ts`
- MCP HTTP routes: `apps/server/src/server.ts`
- Runtime SQLite store: `apps/server/src/runtime-opencode-config-store.ts`

Server routes include:

- `GET /workspace/:id/mcp`
- `POST /workspace/:id/mcp`
- `DELETE /workspace/:id/mcp/:name`
- `POST /workspace/:id/mcp/:name/enabled`
- `DELETE /workspace/:id/mcp/:name/auth`

Adding Desktop MCP API token/header authentication normally requires coordinated changes to:

1. `add-mcp-modal.tsx` for authentication fields.
2. `connections/store.ts` for `headers` and `oauth: false` construction.
3. `app/types.ts` if the authentication model becomes explicit.
4. `server/src/mcp.ts` and `server/src/server.ts` for persistence/API behavior.
5. Credential storage, redaction, logout, and tests.

Do not assume `headers` are securely stored merely because the UI masks the input.

## Cloud/Den MCP

Cloud MCP is a separate enterprise system where Den acts as the MCP client.

Current support:

- `oauth`, `apikey`, and `none` auth types.
- Shared or per-member OAuth.
- PKCE, refresh tokens, pre-registered clients, CIMD, and DCR.
- API key is always sent as `Authorization: Bearer <apiKey>`.

Current gaps:

- No arbitrary header name or multiple-header authentication.
- No Basic auth or query token.
- No per-member API key/header credential.
- Frontend does not expose every backend OAuth client auth option.
- Connection list health is mostly persisted state, not a live initialize check.

Primary files:

- Den Web screen: `ee/apps/den-web/app/(den)/dashboard/_components/mcp-connections-screen.tsx`
- Den Web types/API: `ee/apps/den-web/app/(den)/dashboard/_components/mcp-connections-data.tsx`
- Den API routes/schema: `ee/apps/den-api/src/routes/org/mcp-connections.ts`
- MCP transport/OAuth: `ee/apps/den-api/src/capability-sources/external-mcp-client.ts`
- Persistence operations: `ee/apps/den-api/src/capability-sources/external-mcp-connections.ts`
- Encrypted DB schema: `ee/packages/den-db/src/schema/sharables/capability-credentials.ts`

Only modify `ee/` when the requested feature applies to organization-level/Cloud MCP. Desktop-only MCP work should remain in the open-source `apps/app` and `apps/server` path.

## Known risks and gaps

- Worker credentials are persisted as plain JSON in Desktop state.
- Den and OpenWork tokens are stored in renderer localStorage.
- Desktop MCP header secrets can enter runtime config or project `opencode.json` without field-level encryption.
- Desktop supports MCP headers in types but not in the normal Add UI.
- Cloud MCP calls an API key a generic API key but implements only Bearer tokens.
- Desktop and Cloud MCP use separate authentication and persistence models.
- Authentication changes can require parallel Desktop and Web remote-Worker implementations.

## Common commands

Use commands from the repository root:

- `pnpm dev`: Electron Desktop development with CDP.
- `pnpm dev:electron`: Electron development.
- `pnpm dev:ui`: renderer only.
- `pnpm build`: repository build.
- `pnpm build:ui`: renderer build.
- `pnpm typecheck`: main renderer typecheck.
- `pnpm test:e2e`: main end-to-end test command.
- `pnpm evals`: drive real application evaluation flows.
- `pnpm fraimz --flow <id>`: produce frame-by-frame experience proof.

Check the nearest package's `package.json` before selecting targeted tests. For observable changes, follow `AGENTS.md` and report fraimz status honestly.

## Change checklist

Before coding:

1. Identify whether the task is Desktop UI, Electron/native, OpenWork Server, OpenCode integration, Den Cloud, or more than one layer.
2. Identify the credential domain: XKW model key, ESP session, Worker token, Den session, Desktop MCP credential, or Cloud MCP credential.
3. Confirm the upstream authentication contract, including login URL, callback, token exchange, expiry, refresh, scopes, and request header format.
4. Trace both Desktop and Web paths where remote Worker behavior is involved.
5. Decide secure persistence before accepting long-lived secrets.

After coding:

1. Run focused tests and typechecks using pnpm.
2. Validate authentication logout, expiry, refresh, secret redaction, and restart persistence where applicable.
3. For externally observable changes, produce the required fraimz evidence.
4. Report commands, results, and any validation gaps.
