import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { resolveAsset, serveAsset } from "../src/assets.ts";

let base: string;
let root: string;

before(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), "rimlight-assets-"));
  root = path.join(base, "game");
  await mkdir(path.join(root, "music"), { recursive: true });
  await writeFile(path.join(root, "index.html"), "<!doctype html>");
  await writeFile(path.join(root, "music/song.mp3"), Buffer.from([0, 255, 128]));
  await writeFile(path.join(root, "notes.txt"), "not a game file");
  await writeFile(path.join(base, "secret.js"), "outside the root");
});
after(() => rm(base, { recursive: true, force: true }));

test("the root and its query string resolve to the page", () => {
  assert.equal(resolveAsset("/game", "app://rimlight/"), "/game/index.html");
  assert.equal(resolveAsset("/game", "app://rimlight/?inspect"), "/game/index.html");
  assert.equal(resolveAsset("/game", "app://rimlight/a%20b.js#x"), "/game/a b.js");
});

test("no URL reaches outside the root", async () => {
  for (const url of [
    "app://rimlight/../secret.js",
    "app://rimlight/%2e%2e/secret.js",
    "app://rimlight/..%2fsecret.js",
    "app://rimlight/music/..%2f..%2fsecret.js",
    "app://rimlight/%2e%2e%2f%2e%2e%2f%2e%2e%2fetc%2fhosts.js",
    "app://rimlight/%",
    "not a url",
  ]) {
    const file = resolveAsset(root, url);
    assert.ok(file === null || file.startsWith(root + path.sep), url);
    assert.equal((await serveAsset(root, url)).status, 404, url);
  }
});

test("files are served byte for byte with their type and the security policy", async () => {
  const song = await serveAsset(root, "app://rimlight/music/song.mp3");
  assert.equal(song.status, 200);
  assert.equal(song.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual([...new Uint8Array(await song.arrayBuffer())], [0, 255, 128]);

  const policy = (await serveAsset(root, "app://rimlight/")).headers.get("content-security-policy") ?? "";
  assert.match(policy, /default-src 'self'/);
  assert.doesNotMatch(policy, /https?:|unsafe-eval|\*/);
});

test("missing files, folders and unknown types are not found", async () => {
  for (const file of ["gone.js", "music", "music/", "notes.txt", "index.html%00.js"]) {
    assert.equal((await serveAsset(root, `app://rimlight/${file}`)).status, 404, file);
  }
});
