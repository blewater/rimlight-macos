import path from "node:path";
import { app, BrowserWindow, dialog, powerSaveBlocker, protocol, session, shell } from "electron";
import { serveAsset } from "./assets.ts";
import { installMenu } from "./menu.ts";

const ORIGIN = "app://rimlight";
const GAME_DIR = path.join(import.meta.dirname, "game");
const ALLOWED_PERMISSIONS = new Set(["fullscreen", "keyboardLock"]);

// Tests launch with --inspect-game. The game then publishes its state on
// window.app, and the window opens without taking focus from other work.
const inspecting = app.commandLine.hasSwitch("inspect-game");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
  },
]);

function openWindow(): void {
  const window = new BrowserWindow({
    name: "game",
    windowStatePersistence: true,
    title: "RIMLIGHT",
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: "#07060b",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  window.once("ready-to-show", () => (inspecting ? window.showInactive() : window.show()));
  keepDisplayAwakeWhileFocused(window);

  const { webContents } = window;
  webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  webContents.on("will-navigate", (event) => {
    if (new URL(event.url).origin !== ORIGIN) event.preventDefault();
  });
  // The game blocks unloading while Ctrl is held, to survive a browser's
  // Ctrl+W. In an app that would only make Quit appear broken.
  webContents.on("will-prevent-unload", (event) => event.preventDefault());
  webContents.on("render-process-gone", (_event, { reason }) => {
    if (reason === "clean-exit") return;
    const choice = dialog.showMessageBoxSync(window, {
      type: "error",
      message: "RIMLIGHT stopped unexpectedly.",
      detail: "Your saved progress is safe.",
      buttons: ["Restart", "Quit"],
    });
    if (choice === 0) webContents.reload();
    else app.quit();
  });

  void window.loadURL(`${ORIGIN}/${inspecting ? "?inspect" : ""}`);
}

// macOS does not count controller input as activity, so without this the
// display dims in the middle of a match played on gamepads.
function keepDisplayAwakeWhileFocused(window: BrowserWindow): void {
  let blocker: number | null = null;
  const release = () => {
    if (blocker !== null) powerSaveBlocker.stop(blocker);
    blocker = null;
  };
  window.on("focus", () => {
    blocker ??= powerSaveBlocker.start("prevent-display-sleep");
  });
  window.on("blur", release);
  window.on("closed", release);
}

function focusWindow(): void {
  const [window] = BrowserWindow.getAllWindows();
  if (window?.isMinimized()) window.restore();
  window?.focus();
}

function start(): void {
  protocol.handle("app", (request) => serveAsset(GAME_DIR, request.url));
  session.defaultSession.setPermissionRequestHandler((_contents, permission, done) =>
    done(ALLOWED_PERMISSIONS.has(permission)),
  );
  session.defaultSession.setPermissionCheckHandler((_contents, permission) =>
    ALLOWED_PERMISSIONS.has(permission),
  );
  installMenu();
  openWindow();
}

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", focusWindow);
  app.on("window-all-closed", () => app.quit());
  // Not a top-level await: Electron becomes ready only after this module has
  // finished loading, so awaiting it here would hang the launch.
  void app.whenReady().then(start);
} else {
  app.quit();
}
