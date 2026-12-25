import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { readSums, sha256 } from "./vendor.ts";

// The version this app was built against. The author can publish a newer one,
// which the edits and checksums here would not fit.
const PUBLISHED = "https://0f5148de-9274-4f24-8c03-5a360eb47196.frame.claudeusercontent.com/_f/1797739427-8ed3";
const PARALLEL = 8;

/** Downloads the files that are missing or altered and returns how many. */
export async function fetchVendor(root: string, base: string): Promise<number> {
  const queue = (await readSums(root)).entries();
  let downloaded = 0;
  const work = async () => {
    for (const [file, sum] of queue) {
      const target = path.join(root, file);
      const current = await readFile(target).catch(() => undefined);
      if (current && sha256(current) === sum) continue;

      const response = await fetch(`${base}/${file}`);
      if (!response.ok) throw new Error(`${file}: the author's page answered ${response.status}`);
      const data = new Uint8Array(await response.arrayBuffer());
      if (sha256(data) !== sum) throw new Error(`${file}: the published file does not match its checksum`);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
      downloaded++;
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return downloaded;
}

if (import.meta.main) {
  const count = await fetchVendor(path.join(import.meta.dirname, "../vendor/rimlight"), PUBLISHED);
  console.log(`Downloaded ${count} files of the original game`);
}
