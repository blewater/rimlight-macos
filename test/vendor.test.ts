import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { sha256, verifyVendor } from "../scripts/vendor.ts";

const VENDOR = path.join(import.meta.dirname, "../vendor/rimlight");
const line = (name: string, text: string) => `${sha256(Buffer.from(text))}  ${name}\n`;

test("the original game files are intact", async () => {
  assert.deepEqual(await verifyVendor(VENDOR), []);
});

test("altered, unexpected and missing files are all reported", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rimlight-vendor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "same.js"), "same");
  await writeFile(path.join(root, "edited.js"), "new");
  await writeFile(path.join(root, "extra.js"), "extra");
  await writeFile(
    path.join(root, "SHA256SUMS"),
    line("same.js", "same") + line("edited.js", "old") + line("gone.js", "gone"),
  );
  assert.deepEqual(await verifyVendor(root), ["altered: edited.js", "missing: gone.js", "unexpected: extra.js"]);
});
