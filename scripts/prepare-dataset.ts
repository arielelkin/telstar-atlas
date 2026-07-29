import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

const sourcePath = resolve(process.cwd(), "balls.json.gz");
const outputPath = resolve(process.cwd(), "public", "balls.json.gz");
const source = JSON.parse(gunzipSync(await readFile(sourcePath)).toString("utf8")) as
  | { readonly balls?: unknown }
  | null;

if (
  source === null ||
  typeof source !== "object" ||
  !Array.isArray(source.balls)
) {
  throw new Error("balls.json.gz must contain an object with a balls array.");
}

const versioned = JSON.stringify({
  schemaVersion: 1,
  balls: source.balls,
});

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, gzipSync(versioned, { level: 9 }));
console.log(`Prepared schema v1 dataset with ${source.balls.length} records.`);
