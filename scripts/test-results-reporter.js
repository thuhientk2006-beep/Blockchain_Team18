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
      const requiredFailureTests = [
        {
          condition: "Add Liquidity with insufficient token balance",
          title: "NEXSWAP LiquidityPool reverts add liquidity when the wallet does not hold enough of either token",
        },
        {
          condition: "Swap with zero input",
          title: "NEXSWAP LiquidityPool reverts when a swap amount is zero",
        },
        {
          condition: "Swap minimum output greater than available output",
          title: "NEXSWAP LiquidityPool reverts when slippage exceeds the minimum output",
        },
      ].map((required) => {
        const test = cases.find((candidate) => candidate.title === required.title);
        return { ...required, status: test?.status || "missing" };
      });
      result.requiredFailureCases = requiredFailureTests;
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
      const requiredFailureRows = requiredFailureTests
        .map((test) => `| ${test.condition} | \`${test.title}\` | ${test.status} |`)
        .join("\n");
      const summary = [
        "# NEXSWAP Automated Test Results",
        "",
        `**Generated:** ${result.generatedAt}  `,
        `**Framework:** ${result.framework}  `,
        `**Result:** ${stats.passes} passed, ${stats.failures} failed, ${stats.pending} pending (${stats.durationMs} ms).`,
        "",
        "The suite runs on Hardhat's in-process EVM. A `passed` entry below means the test successfully observed the expected revert; it is not a failing test run.",
        "",
        "## Required negative cases",
        "",
        "| Failure condition | Test case | Automated test status |",
        "|---|---|---|",
        requiredFailureRows,
        "",
        "## Coverage summary",
        "",
        "The suite covers token deployment and owner access control, LP mint/burn and proportional accounting, both swap directions, 0.30% fees, reserve and product behavior, price impact, frontend amount/decimal utilities, and actual gas data from mined transaction receipts.",
        "",
        "Run `npm.cmd test` in PowerShell or `npm test` in another shell to regenerate this document, the detailed reports under `reports/`, and the frontend test-results JSON.",
        "",
      ].join("\n");
      fs.writeFileSync(path.join(root, "TEST_RESULTS.md"), summary);
      console.log(`Wrote actual test results: ${stats.passes} passed, ${stats.failures} failed.`);
    });
  }
};
