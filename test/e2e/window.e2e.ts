import assert from "node:assert/strict";
import { test } from "node:test";
import { freshProfile, launch, SCREEN } from "./game.ts";

test("credit links open in the browser, never in the app", { timeout: 40_000 }, async (t) => {
  const { electron, page, press, read, until } = await launch(t, await freshProfile(t));
  await electron.evaluate(({ shell }) => {
    const opened: string[] = [];
    Object.assign(globalThis, { opened });
    shell.openExternal = async (url) => void opened.push(url);
  });
  await until(`/any key/i.test(${SCREEN})`);
  await press("Enter", `/SETTINGS/.test(${SCREEN})`);
  await page.getByRole("button", { name: /settings/i }).first().click();
  await until(`/CREDITS/.test(${SCREEN})`);
  await page.getByText("Credits", { exact: true }).first().click();
  await page.locator('a[href^="https://creativecommons.org/"]').first().click();

  assert.equal(await read("window.open('file:///etc/hosts')"), null);
  const { opened, windows } = await electron.evaluate(({ BrowserWindow }) => ({
    opened: (globalThis as unknown as { opened: string[] }).opened,
    windows: BrowserWindow.getAllWindows().length,
  }));
  assert.equal(opened.length, 1);
  assert.match(opened[0] ?? "", /^https:\/\/creativecommons\.org\//);
  assert.equal(windows, 1);
});

test("the game restarts after a crash when the player asks", { timeout: 40_000 }, async (t) => {
  const { electron } = await launch(t, await freshProfile(t));
  const recovered = await electron.evaluate(async ({ BrowserWindow, dialog }) => {
    let asked = 0;
    dialog.showMessageBoxSync = () => {
      asked++;
      return 0;
    };
    const { webContents } = BrowserWindow.getAllWindows()[0]!;
    const reloaded = new Promise<void>((resolve) => webContents.once("did-finish-load", () => resolve()));
    webContents.forcefullyCrashRenderer();
    await reloaded;
    for (let i = 0; i < 100; i++) {
      if (await webContents.executeJavaScript("!!window.app && !document.querySelector('.splash')")) return asked;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return -1;
  });
  assert.equal(recovered, 1);
});

test("the display stays awake only while the game has focus", { timeout: 30_000 }, async (t) => {
  const { electron } = await launch(t, await freshProfile(t));
  const calls = await electron.evaluate(({ BrowserWindow, powerSaveBlocker }) => {
    const window = BrowserWindow.getAllWindows()[0]!;
    window.emit("blur");
    const log: string[] = [];
    powerSaveBlocker.start = (type) => log.push(`start ${type}`);
    powerSaveBlocker.stop = (id) => log.push(`stop ${id}`) > 0;
    for (const event of ["focus", "focus", "blur", "blur"]) window.emit(event);
    return log;
  });
  assert.deepEqual(calls, ["start prevent-display-sleep", "stop 1"]);
});
