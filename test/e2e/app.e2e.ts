import assert from "node:assert/strict";
import { test } from "node:test";
import { freshProfile, launch, SCREEN } from "./game.ts";

test("every menu entry opens and nothing fails to load", { timeout: 60_000 }, async (t) => {
  const { page, problems, press, read, until } = await launch(t, await freshProfile(t));
  const menu = `/PICK-UP/.test(${SCREEN}) && /AFTERHOURS/.test(${SCREEN}) && /SETTINGS/.test(${SCREEN})`;
  const click = (name: RegExp) => page.getByRole("button", { name }).first().click();
  await until(`/any key/i.test(${SCREEN})`);
  await press("Enter", menu);
  assert.doesNotMatch(await read<string>(SCREEN), /online/i);

  for (const [entry, landmark] of [
    [/pick-up/i, /YOUR PICK/],
    [/afterhours/i, /The city cuts the court lights/],
    [/locker/i, /PEOPLE CREWS NUMBERS/],
    [/settings/i, /SOUND PICTURE GAME CONTROLS CREDITS/],
    [/open gym/i, /THE LESSON/],
  ] as const) {
    await click(entry);
    await until(`${landmark}.test(${SCREEN})`);
    if (entry.source === "open gym") break;
    await press("Escape", menu);
  }
  await click(/the lesson/i);
  await until("app.live?.session.view.tick > 60", 20_000);
  assert.deepEqual(problems, []);
});

test("the page is sandboxed and cannot reach the network", { timeout: 30_000 }, async (t) => {
  const { problems, read } = await launch(t, await freshProfile(t));
  assert.equal(await read("typeof require + typeof process"), "undefinedundefined");
  assert.equal(await read("fetch('https://example.com/').then(() => 'reached', () => 'blocked')"), "blocked");
  assert.equal(await read("navigator.keyboard.lock(['Escape']).then(() => 'allowed', String)"), "allowed");
  assert.equal(
    await read("navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'allowed', () => 'refused')"),
    "refused",
  );
  assert.ok(problems.length > 0, "the blocked request is reported");
});

test("the game renders on the GPU", { timeout: 30_000 }, async (t) => {
  const { read } = await launch(t, await freshProfile(t));
  const renderer = await read<string>(`(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
  })()`);
  assert.match(renderer, /Metal/);
  assert.doesNotMatch(renderer, /SwiftShader|software/i);
});

test("progress survives a restart", { timeout: 40_000 }, async (t) => {
  const profile = await freshProfile(t);
  const first = await launch(t, profile);
  await first.read("app.updateProfile({ name: 'MARLOWE' }), app.flush()");
  await first.close();
  const second = await launch(t, profile);
  assert.equal(await second.read("app.profile.name"), "MARLOWE");
});
