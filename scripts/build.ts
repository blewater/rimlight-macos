import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyEdits, EDITS } from "./edits.ts";
import { listFiles, verifyVendor } from "./vendor.ts";

const ROOT = path.join(import.meta.dirname, "..");
const VENDOR = path.join(ROOT, "vendor/rimlight");
const APP = path.join(ROOT, "build/app");

const problems = await verifyVendor(VENDOR);
if (problems.length) {
  throw new Error(`vendor/rimlight differs from SHA256SUMS. "npm run fetch" restores it.\n${problems.join("\n")}`);
}

await rm(APP, { recursive: true, force: true });
execFileSync(path.join(ROOT, "node_modules/.bin/tsc"), ["-p", "tsconfig.build.json"], {
  cwd: ROOT,
  stdio: "inherit",
});

for (const file of await listFiles(VENDOR)) {
  await mkdir(path.dirname(path.join(APP, "game", file)), { recursive: true });
  await cp(path.join(VENDOR, file), path.join(APP, "game", file));
}
for (const file of new Set(EDITS.map((edit) => edit.file))) {
  const target = path.join(APP, "game", file);
  await writeFile(target, applyEdits(file, await readFile(target, "utf8")));
}

const { name, productName, version, description } = JSON.parse(
  await readFile(path.join(ROOT, "package.json"), "utf8"),
);
await writeFile(
  path.join(APP, "package.json"),
  JSON.stringify({ name, productName, version, description, type: "module", main: "main.js" }, null, 2),
);
console.log(`Built ${productName} ${version} in ${path.relative(ROOT, APP)}`);
