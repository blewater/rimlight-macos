import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const SUMS = "SHA256SUMS";

export const sha256 = (data: Uint8Array): string => createHash("sha256").update(data).digest("hex");

export async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name !== SUMS)
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    .sort();
}

/** Maps every expected file to its checksum. */
export async function readSums(root: string): Promise<Map<string, string>> {
  const sums = await readFile(path.join(root, SUMS), "utf8");
  return new Map(sums.trimEnd().split("\n").map((line) => [line.slice(66), line.slice(0, 64)]));
}

/** Returns one message per missing, unexpected or altered file. */
export async function verifyVendor(root: string): Promise<string[]> {
  const expected = await readSums(root);
  const problems: string[] = [];
  await Promise.all(
    (await listFiles(root)).map(async (file) => {
      const sum = sha256(await readFile(path.join(root, file)));
      if (!expected.has(file)) problems.push(`unexpected: ${file}`);
      else if (expected.get(file) !== sum) problems.push(`altered: ${file}`);
      expected.delete(file);
    }),
  );
  return [...problems, ...[...expected.keys()].map((file) => `missing: ${file}`)].sort();
}
