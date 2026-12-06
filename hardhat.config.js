require("@nomicfoundation/hardhat-toolbox");
const fs = require("node:fs");
const path = require("node:path");
const { subtask } = require("hardhat/config");
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require("hardhat/builtin-tasks/task-names");

// Load a local .env without adding a runtime dependency.
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

const compilerVersion = "0.8.26";
const ganacheChainId = Number(process.env.GANACHE_CHAIN_ID || 1337);

// Use the pinned local solc-js build so compilation works without a compiler download.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({ solcVersion }, _hre, runSuper) => {
  if (solcVersion === compilerVersion) {
    const solc = require("solc");
    return {
      compilerPath: require.resolve("solc/soljson.js"),
      isSolcJs: true,
      version: solcVersion,
      longVersion: solc.version()
    };
  }
  return runSuper();
});

module.exports = {
  solidity: {
    version: compilerVersion,
    settings: { optimizer: { enabled: true, runs: 200 } }
  },
  networks: {
    ganache: {
      url: process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545",
      chainId: ganacheChainId,
      accounts: "remote"
    }
  },
  mocha: { timeout: 60000, reporter: "./scripts/test-results-reporter.js" }
};
