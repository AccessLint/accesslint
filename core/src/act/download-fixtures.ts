import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readMappedFixtures } from "./fixtures";

const OUTPUT_DIR = resolve(import.meta.dirname, "../../act-fixtures");
const OUTPUT_FILE = resolve(OUTPUT_DIR, "act-testcases.json");

try {
  const { fixtures } = readMappedFixtures(OUTPUT_DIR);
  writeFileSync(OUTPUT_FILE, JSON.stringify(fixtures, null, 2));
  console.log(`Wrote ${fixtures.length} ACT fixtures to ${OUTPUT_FILE}`);
} catch (err) {
  console.error(err);
  process.exit(1);
}
