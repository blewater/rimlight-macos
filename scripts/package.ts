import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { packager } from "@electron/packager";

const ROOT = path.join(import.meta.dirname, "..");
const APP = path.join(ROOT, "build/app");
const ARTWORK = path.join(ROOT, "build/icon.svg");
const ICONSET = path.join(ROOT, "build/icon.iconset");
const ICON = path.join(ROOT, "build/icon.icns");
const RELEASE = path.join(ROOT, "release");

const run = (command: string, ...args: string[]) => execFileSync(command, args, { stdio: ["ignore", "ignore", "inherit"] });

const { productName, version, devDependencies } = JSON.parse(
  await readFile(path.join(ROOT, "package.json"), "utf8"),
);

// macOS icons sit inside a margin and have rounder corners than web icons.
const original = await readFile(path.join(ROOT, "vendor/rimlight/icon.svg"), "utf8");
const drawing = original.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "").replace('rx="12"', 'rx="14.4"');
await writeFile(
  ARTWORK,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g transform="translate(100 100) scale(12.875)">${drawing}</g></svg>`,
);

await rm(ICONSET, { recursive: true, force: true });
await mkdir(ICONSET, { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  for (const [scale, suffix] of [[1, ""], [2, "@2x"]] as const) {
    const pixels = String(size * scale);
    const file = path.join(ICONSET, `icon_${size}x${size}${suffix}.png`);
    run("sips", "-s", "format", "png", "-z", pixels, pixels, ARTWORK, "--out", file);
  }
}
run("iconutil", "-c", "icns", ICONSET, "-o", ICON);

const [output] = await packager({
  dir: APP,
  out: RELEASE,
  overwrite: true,
  platform: "darwin",
  arch: process.arch as "arm64" | "x64",
  electronVersion: devDependencies.electron,
  name: productName,
  appBundleId: "com.blewater.rimlight",
  appCategoryType: "public.app-category.sports-games",
  icon: ICON,
  asar: true,
  prune: false,
  quiet: true,
});
if (!output) throw new Error("The packager produced no app");
const bundle = path.join(output, `${productName}.app`);

// Packaging edits the bundle, which breaks the signature Electron ships with,
// and Apple silicon refuses to run a bundle whose signature does not match.
run("codesign", "--force", "--deep", "--sign", "-", bundle);
run("codesign", "--verify", "--deep", "--strict", bundle);

const staging = path.join(ROOT, "build/dmg");
const image = path.join(RELEASE, `${productName}-${version}-${process.arch}.dmg`);
await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
run("ditto", bundle, path.join(staging, `${productName}.app`));
await symlink("/Applications", path.join(staging, "Applications"));
run("hdiutil", "create", "-quiet", "-ov", "-format", "UDZO", "-volname", productName, "-srcfolder", staging, image);

console.log(`${path.relative(ROOT, bundle)}\n${path.relative(ROOT, image)}`);
