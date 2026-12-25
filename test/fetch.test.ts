import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { fetchVendor } from "../scripts/fetch.ts";
import { sha256, verifyVendor } from "../scripts/vendor.ts";

const line = (name: string, text: string) => `${sha256(Buffer.from(text))}  ${name}\n`;

async function setUp(t: TestContext, sums: string, published: Record<string, string>) {
  const root = await mkdtemp(path.join(os.tmpdir(), "rimlight-fetch-"));
  await writeFile(path.join(root, "SHA256SUMS"), sums);
  const requests: string[] = [];
  const server = createServer(({ url = "" }, response) => {
    requests.push(url);
    const body = published[url];
    response.writeHead(body === undefined ? 404 : 200).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await rm(root, { recursive: true, force: true });
  });
  return { root, requests, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/game` };
}

test("only missing and altered files are downloaded", async (t) => {
  const sums = line("same.js", "same") + line("edited.js", "original") + line("music/new.mp3", "new");
  const { root, requests, base } = await setUp(t, sums, { "/game/edited.js": "original", "/game/music/new.mp3": "new" });
  await writeFile(path.join(root, "same.js"), "same");
  await writeFile(path.join(root, "edited.js"), "edited");

  assert.equal(await fetchVendor(root, base), 2);
  assert.deepEqual(requests.sort(), ["/game/edited.js", "/game/music/new.mp3"]);
  assert.deepEqual(await verifyVendor(root), []);
  assert.equal(await fetchVendor(root, base), 0);
});

test("a file that fails its checksum is never written", async (t) => {
  const { root, base } = await setUp(t, line("game.js", "expected"), { "/game/game.js": "tampered" });
  await assert.rejects(fetchVendor(root, base), /game\.js: the published file does not match/);
  await assert.rejects(readFile(path.join(root, "game.js")), { code: "ENOENT" });
});

test("a file the author has taken down is reported", async (t) => {
  const { root, base } = await setUp(t, line("gone.js", "gone"), {});
  await assert.rejects(fetchVendor(root, base), /gone\.js: the author's page answered 404/);
});
