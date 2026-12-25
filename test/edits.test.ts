import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { applyEdits, EDITS, type Edit } from "../scripts/edits.ts";

const VENDOR = path.join(import.meta.dirname, "../vendor/rimlight");
const original = (file: string) => readFile(path.join(VENDOR, file), "utf8");

test("the page keeps the game and loses the claude.ai runtime and inline scripts", async () => {
  const html = applyEdits("index.html", await original("index.html"));
  assert.doesNotMatch(html, /frame-runtime|__FRAME_PREAMBLE/);
  assert.deepEqual(html.match(/<script[^>]*>/g), [
    '<script type="module" crossorigin src="./assets/index-7IR6YfCS.js">',
  ]);
  assert.match(html, /<canvas id="game">/);
  assert.match(html, /<title>RIMLIGHT<\/title>/);
});

test("the menu loses only its Online entry", async () => {
  const file = "assets/index-7IR6YfCS.js";
  const menu = (text: string) => {
    const list = /const bK=\[(\{id:"pickup".*?\})\];/.exec(text)?.[1] ?? "";
    return [...list.matchAll(/\{id:"(\w+)"/g)].map((match) => match[1]);
  };
  const before = await original(file);
  assert.deepEqual(menu(before), ["pickup", "afterhours", "online", "gym", "locker", "settings"]);
  assert.deepEqual(menu(applyEdits(file, before)), ["pickup", "afterhours", "gym", "locker", "settings"]);
});

test("the edits touch only their own text", async () => {
  for (const file of new Set(EDITS.map((edit) => edit.file))) {
    const before = await original(file);
    let expected = before.length;
    for (const edit of EDITS.filter((candidate) => candidate.file === file)) {
      expected += edit.replace.length - (before.match(edit.find)?.[0].length ?? 0);
    }
    assert.equal(applyEdits(file, before).length, expected);
  }
});

test("an edit that matches zero or several times fails the build", () => {
  const edits: Edit[] = [{ file: "a.js", find: "x", replace: "y" }];
  assert.equal(applyEdits("a.js", "axb", edits), "ayb");
  assert.equal(applyEdits("b.js", "no match", edits), "no match");
  assert.throws(() => applyEdits("a.js", "abc", edits), /expected 1 match, found 0/);
  assert.throws(() => applyEdits("a.js", "xx", edits), /expected 1 match, found 2/);
});

test("replacement text is literal", () => {
  assert.equal(applyEdits("a.js", "axb", [{ file: "a.js", find: "x", replace: "$&$1" }]), "a$&$1b");
});
