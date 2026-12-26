/**
 * CI conformance gate: reads the browser EARL report and fails if any
 * enabled rule drops below 80% ACT conformance.
 */
import { evaluateConformance } from "./conformance";
import { readVerifiedFixtures } from "./fixtures";
import { fixtureDirectory, readReport } from "./report-files";

function main() {
  const { fixtures, approved, mapped } = readVerifiedFixtures(fixtureDirectory);
  const rows = evaluateConformance(fixtures, readReport(fixtureDirectory));
  const evaluated = rows.reduce((sum, row) => sum + row.evaluated, 0);
  const exchanged = rows.reduce((sum, row) => sum + row.exchanged, 0);
  const stylesheets = rows.reduce((sum, row) => sum + row.stylesheets, 0);
  const shadowDom = rows.reduce((sum, row) => sum + row.shadowDom, 0);

  console.log("\n=== ACT Conformance Gate (Browser) ===\n");
  console.log(
    `${approved} approved examples, ${mapped} mapped, ${fixtures.length} assertions across ${rows.length} core rules`,
  );
  console.log(
    `${evaluated} evaluated, ${stylesheets} external stylesheet exclusions, ${shadowDom} Shadow DOM exclusions`,
  );
  console.log(`${exchanged} accepted exchanges between passed and inapplicable`);
  console.log(
    "The negative cases column shows how many expected failures ran out of the total available.\n",
  );
  console.log("Rule (ACT)".padEnd(55) + "Run   Skip  Pass  Fail  Negative cases Rate     Status");
  for (const row of rows) {
    const label = `${row.coreRuleId} (${[...row.actIds].sort().join(", ")})`;
    console.log(
      label.padEnd(55) +
        String(row.evaluated).padEnd(6) +
        String(row.stylesheets + row.shadowDom).padEnd(6) +
        String(row.passed).padEnd(6) +
        String(row.failed).padEnd(6) +
        `${row.evaluatedFailures}/${row.expectedFailures}`.padEnd(15) +
        `${(row.rate * 100).toFixed(1)}%`.padEnd(9) +
        (row.meetsThreshold ? "OK" : "FAIL"),
    );
  }

  if (rows.some((row) => !row.meetsThreshold)) {
    throw new Error("One or more enabled rules below 80% ACT conformance.");
  }
  console.log("Conformance gate PASSED.\n");
}

try {
  main();
} catch (error) {
  console.error("Conformance gate FAILED.", error instanceof Error ? error.message : error);
  console.error("Run the full ACT suite with bunx turbo run act --filter=@accesslint/core.");
  process.exitCode = 1;
}
