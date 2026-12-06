const fs = require("node:fs");
const path = require("node:path");

module.exports = class TestResultsReporter {
  constructor(runner) {
    const stats = { tests: 0, passes: 0, failures: 0, pending: 0, durationMs: 0 };
    const cases = [];
    runner.on("pass", (test) => {
      stats.tests += 1;
      stats.passes += 1;
      cases.push({ title: test.fullTitle(), status: "passed", durationMs: test.duration || 0 });
    });
    runner.on("fail", (test, error) => {
      stats.tests += 1;
      stats.failures += 1;
      cases.push({
        title: test.fullTitle(),
        status: "failed",
        durationMs: test.duration || 0,
        error: error?.message || "Test failed",
      });
    });
    runner.on("pending", (test) => {
      stats.tests += 1;
      stats.pending += 1;
      cases.push({ title: test.fullTitle(), status: "pending", durationMs: 0 });
    });
    runner.on("end", () => {
      stats.durationMs = runner.stats?.duration || 0;
      const result = {
        generatedAt: new Date().toISOString(),
        framework: "Hardhat + Mocha",
        stats,
        cases,
      };
      const root = path.join(__dirname, "..");
      const json = `${JSON.stringify(result, null, 2)}\n`;
      fs.mkdirSync(path.join(root, "reports"), { recursive: true });
      fs.writeFileSync(path.join(root, "reports", "test-results.json"), json);
      fs.writeFileSync(path.join(root, "frontend", "public", "test-results.json"), json);

      const lines = [
        "# Automated Test Results",
        "",
        `Generated: ${result.generatedAt}`,
        `Framework: ${result.framework}`,
        `Result: ${stats.passes} passed, ${stats.failures} failed, ${stats.pending} pending (${stats.durationMs} ms).`,
        "",
        "| Status | Test case | Duration (ms) |",
        "|---|---|---:|",
        ...cases.map((test) => `| ${test.status} | ${test.title} | ${test.durationMs} |`),
        "",
      ];
      fs.writeFileSync(path.join(root, "reports", "test-results.md"), lines.join("\n"));
      console.log(`Wrote actual test results: ${stats.passes} passed, ${stats.failures} failed.`);
    });
  }
};
