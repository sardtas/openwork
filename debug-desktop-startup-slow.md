# Debug Session: desktop-startup-slow

Status: [OPEN]

## Symptom

OpenWork desktop startup shows a blank window for a long time before UI appears.

## Hypotheses

1. Electron main process starts the local Server/OpenCode before creating or showing the BrowserWindow.
2. The BrowserWindow exists, but the renderer blocks on local service health, workspace restoration, or authentication initialization.
3. Startup filesystem work, including workspace/global Skill scanning such as `~/.claude/skills`, is slow.
4. Development-mode Vite/CDP/resource loading or preload initialization is slow.
5. The window is visible but the renderer has no intermediate loading UI before the first route completes.

## Evidence

Static startup-path evidence collected:

- Electron creates the main window with `show: false` in `apps/desktop/electron/main.mjs`, then only calls `show()` from the `ready-to-show` handler.
- `createMainWindow()` awaits `webContents.loadFile(...)` before returning. Therefore the hidden window cannot be shown until the renderer has loaded.
- In `app.whenReady()`, `bootRuntimeForSelectedWorkspace()` is started before `createMainWindow()`.
- `bootRuntimeForSelectedWorkspace()` calls `runtimeManager.engineStart(...)` for the selected local workspace. The direct runtime starts the embedded OpenWork server with `manageOpencode: true`, which also starts managed OpenCode before boot completes.
- The renderer boot hook separately waits for `runtimeBootstrap()` and keeps the boot overlay visible until both runtime boot and route readiness are complete.
- The global Skill scanner, including `~/.claude/skills`, is only called by Skill API routes and is not on the Electron startup path found here.

The strongest confirmed cause from the startup ordering is that window presentation is gated by renderer load, while runtime startup begins before window creation and can delay the first visible frame indirectly through shared startup/resource contention. The exact slow sub-step still needs a real launch timing trace.

## Changes

- Added the required debug session record.
- No business logic changed; no instrumentation diff was applied because the debug-server executable documented by the skill is missing from the installed skill directory.

## Verification

- Attempted to start the debug server; the available Python server did not expose the expected health endpoint/port, and the documented Node entrypoint does not exist.
- No runtime timing log is available yet.
