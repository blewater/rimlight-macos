import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { _electron, type ElectronApplication, type Page } from "playwright-core";

const ROOT = path.join(import.meta.dirname, "../..");

/** The words on screen, on one line, because the game wraps its big type. */
export const SCREEN = "document.getElementById('ui').innerText.replace(/\\s+/g, ' ')";

export interface Game {
  electron: ElectronApplication;
  page: Page;
  /** Console errors, page errors and failed or external requests so far. */
  problems: string[];
  /** Evaluates an expression in the page and returns its JSON value. */
  read<T>(expression: string): Promise<T>;
  /** Polls until the expression is truthy. */
  until(expression: string, timeoutMs?: number): Promise<void>;
  /** Presses a key, or repeats another input, until the expression becomes truthy. */
  press(input: string | (() => Promise<void>), expression: string): Promise<void>;
  close(): Promise<void>;
}

export async function freshProfile(t: TestContext): Promise<string> {
  const profile = await mkdtemp(path.join(os.tmpdir(), "rimlight-e2e-"));
  t.after(() => rm(profile, { recursive: true, force: true, maxRetries: 5 }));
  return profile;
}

/** Launches the app muted. RIMLIGHT_APP selects a packaged app instead of the build. */
export async function launch(t: TestContext, profile: string): Promise<Game> {
  const packaged = process.env.RIMLIGHT_APP;
  const app = await _electron.launch({
    ...(packaged ? { executablePath: packaged } : { cwd: ROOT }),
    args: [
      ...(packaged ? [] : [path.join(ROOT, "build/app")]),
      "--inspect-game",
      "--mute-audio",
      `--user-data-dir=${profile}`,
    ],
  });
  let open = true;
  const close = async () => {
    if (open) await app.close();
    open = false;
  };
  t.after(close);

  const problems: string[] = [];
  app.context().on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  app.context().on("response", (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`);
  });
  app.context().on("requestfailed", (request) => problems.push(`failed: ${request.url()}`));
  app.context().on("request", (request) => {
    if (!/^(app:\/\/rimlight\/|blob:|data:)/.test(request.url())) problems.push(`external: ${request.url()}`);
  });
  const page = await app.firstWindow();
  page.on("pageerror", (error) => problems.push(`page: ${error.message}`));

  // The app's security policy forbids eval, which page.evaluate relies on. The
  // DevTools protocol is exempt, so the policy stays enforced during tests.
  const devtools = await app.context().newCDPSession(page);
  const read = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await devtools.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value as T;
  };
  const until = async (expression: string, timeoutMs = 15_000) => {
    const deadline = Date.now() + timeoutMs;
    while (!(await read<boolean>(`!!(${expression})`))) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${expression}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  // Menus ignore input while they slide in, so a dropped press is repeated the
  // way a person would.
  const press: Game["press"] = async (input, expression) => {
    for (let attempt = 1; ; attempt++) {
      await (typeof input === "string" ? page.keyboard.press(input) : input());
      try {
        return await until(expression, 3000);
      } catch (error) {
        if (attempt === 5) throw error;
      }
    }
  };
  await until("window.app && !document.querySelector('.splash')");
  return { electron: app, page, problems, read, until, press, close };
}
