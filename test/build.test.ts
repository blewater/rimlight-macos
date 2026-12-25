import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { EDITS } from "../scripts/edits.ts";
import { listFiles } from "../scripts/vendor.ts";

const ROOT = path.join(import.meta.dirname, "..");
const VENDOR = path.join(ROOT, "vendor/rimlight");
const APP = path.join(ROOT, "build/app");

test("a build ships every original file and changes only the edited ones", async () => {
  await promisify(execFile)(process.execPath, ["scripts/build.ts"], { cwd: ROOT });

  const files = await listFiles(VENDOR);
  assert.deepEqual(await listFiles(path.join(APP, "game")), files);
  const changed = await Promise.all(
    files.map(async (file) => {
      const [before, after] = await Promise.all([
        readFile(path.join(VENDOR, file)),
        readFile(path.join(APP, "game", file)),
      ]);
      return before.equals(after) ? [] : [file];
    }),
  );
  assert.deepEqual(changed.flat(), [...new Set(EDITS.map((edit) => edit.file))].sort());

  const manifest = JSON.parse(await readFile(path.join(APP, "package.json"), "utf8"));
  assert.equal(manifest.productName, "RIMLIGHT");
  assert.ok((await listFiles(APP)).includes(manifest.main));
});
