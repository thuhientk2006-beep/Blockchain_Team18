const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { expect } = require("chai");

function measured(receipt) {
  const gasPrice = receipt.gasPrice ?? receipt.effectiveGasPrice ?? 0n;
  return {
    gasUsed: receipt.gasUsed.toString(),
    gasPriceWei: gasPrice.toString(),
    costWei: (receipt.gasUsed * gasPrice).toString(),
    status: Number(receipt.status),
  };
}

describe("NEXSWAP gas measurements", function () {
  it("writes gas from receipts for mint, approve, liquidity, swaps, and redemption", async function () {
    const [deployer, alice] = await ethers.getSigners();
    const TokenA = await ethers.getContractFactory("TokenA");
    const tokenA = await TokenA.deploy();
    const receiptA = await tokenA.deploymentTransaction().wait();
    const TokenB = await ethers.getContractFactory("TokenB");
    const tokenB = await TokenB.deploy();
    const receiptB = await tokenB.deploymentTransaction().wait();
    const Pool = await ethers.getContractFactory("LiquidityPool");
    const pool = await Pool.deploy(await tokenA.getAddress(), await tokenB.getAddress());
    const receiptPool = await pool.deploymentTransaction().wait();

    const mintReceipt = await (await tokenA.mint(alice.address, ethers.parseUnits("5", 18))).wait();
    const deposit = ethers.parseUnits("1000", 18);
    const poolAddress = await pool.getAddress();
    const approveAReceipt = await (await tokenA.approve(poolAddress, deposit)).wait();
    const approveBReceipt = await (await tokenB.approve(poolAddress, deposit)).wait();
    const validUntil = async () => (await ethers.provider.getBlock("latest")).timestamp + 3600;
    const addReceipt = await (
      await pool.addLiquidity(deposit, deposit, deposit, deposit, deployer.address, await validUntil())
    ).wait();

    const inputA = ethers.parseUnits("10", 18);
    const swapAApproveReceipt = await (await tokenA.approve(poolAddress, inputA)).wait();
    const swapAReceipt = await (
      await pool.swapAforB(inputA, 0, deployer.address, await validUntil())
    ).wait();

    const inputB = ethers.parseUnits("10", 18);
    const approveBForSwapReceipt = await (await tokenB.approve(poolAddress, inputB)).wait();
    const swapBReceipt = await (
      await pool.swapBforA(inputB, 0, deployer.address, await validUntil())
    ).wait();

    const liquidity = (await pool.balanceOf(deployer.address)) / 10n;
    const removeReceipt = await (
      await pool.removeLiquidity(liquidity, 0, 0, deployer.address, await validUntil())
    ).wait();

    const gasUsed = {
      deployTokenA: measured(receiptA),
      deployTokenB: measured(receiptB),
      deployLiquidityPool: measured(receiptPool),
      mintTokenA: measured(mintReceipt),
      approveTokenA: measured(approveAReceipt),
      approveTokenB: measured(approveBReceipt),
      approveBeforeSwapA: measured(swapAApproveReceipt),
      swapAForB: measured(swapAReceipt),
      approveBeforeSwapB: measured(approveBForSwapReceipt),
      swapBForA: measured(swapBReceipt),
      addLiquidity: measured(addReceipt),
      removeLiquidity: measured(removeReceipt),
    };
    const totalCostWei = Object.values(gasUsed).reduce((sum, item) => sum + BigInt(item.costWei), 0n);
    for (const [operation, item] of Object.entries(gasUsed)) {
      expect(BigInt(item.gasUsed), `${operation} gasUsed`).to.be.gt(0n);
      expect(item.status, `${operation} receipt status`).to.equal(1);
    }
    const report = {
      measuredAt: new Date().toISOString(),
      compiler: "solc 0.8.26",
      optimizer: "enabled, 200 runs",
      network: "Hardhat in-process EVM (receipts from mined test transactions)",
      gasUsed,
      totalCostWei: totalCostWei.toString(),
      totalCostEth: ethers.formatEther(totalCostWei),
    };

    const root = path.join(__dirname, "..");
    const reportPath = path.join(root, "reports", "gas-report.json");
    const publicReportPath = path.join(root, "frontend", "public", "gas-report.json");
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    fs.writeFileSync(publicReportPath, `${JSON.stringify(report, null, 2)}\n`);

    const rows = Object.entries(gasUsed)
      .map(([name, item]) => `| ${name} | ${BigInt(item.gasUsed).toLocaleString("en-US")} | ${item.status === 1 ? "success (1)" : `failed (${item.status})`} | ${ethers.formatUnits(item.gasPriceWei, 9)} Gwei | ${ethers.formatEther(item.costWei)} |`)
      .join("\n");
    const markdown = [
      "# NEXSWAP Gas Analysis",
      "",
      `Measured at ${report.measuredAt} on the ${report.network}. Values are actual mined transaction receipts.`,
      `Compiler: ${report.compiler}; optimizer: ${report.optimizer}.`,
      "",
      "| Function | Gas used | Transaction status | Receipt gas price | Receipt cost (ETH) |",
      "|---|---:|---|---:|---:|",
      rows,
      "",
      `Total measured cost across this run: ${report.totalCostEth} ETH (the local test chain's gas price).`,
      "",
      "The pool keeps token addresses immutable, caches reserves in local variables during each operation, and shares one reserve-update function. These choices reduce repeated storage reads and keep the state update path consistent; this report does not claim a before/after saving without a separate baseline build.",
      "",
      "Regenerate with `npm run test:gas`. Gas cost in ETH depends on the gas price configured by the local EVM.",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(root, "reports", "gas-report.md"), markdown);

    const gasAnalysis = [
      "# NEXSWAP Gas Analysis",
      "",
      `**Measured:** ${report.measuredAt}  `,
      `**Execution environment:** ${report.network}; Solidity ${report.compiler}; optimizer ${report.optimizer}.  `,
      "**Evidence:** gasUsed, status and gas price are read from mined transaction receipts generated by `test/gas-report.test.js`. Cost is `gasUsed × receipt gas price`; these local values do not predict public-network fees.",
      "",
      "| Function | Gas Used | Transaction Status | Gas Price | Receipt Cost (ETH) |",
      "|---|---:|---|---:|---:|",
      rows,
      "",
      `Total cost across the measured fixture transactions: **${report.totalCostEth} ETH**. This includes deployments, mint, approvals, liquidity operations and both swaps.`,
      "",
      "## Comparison and explanation",
      "",
      "Use the receipt figures above to compare operations for this run. Contract deployment is expected to consume more gas than a user operation because it stores runtime bytecode and initializes ERC-20 state; the pool also creates NLP and stores both token addresses. Adding liquidity transfers two assets, mints LP shares and updates reserves. Removing liquidity burns LP shares, transfers both assets and updates reserves. A swap transfers input and output tokens, calculates the fee and impact, updates reserves and emits events. Actual ordering and differences are determined by the measured values in this table.",
      "",
      "The pool uses immutable token addresses, local reserve variables during calculations and one shared reserve-update function. These are gas-conscious implementation choices; no percentage saving is claimed because no separately measured pre-optimization baseline is available.",
      "",
      "Re-run with `npm.cmd run test:gas` in PowerShell or `npm run test:gas` in another shell. The suite writes receipt JSON and refreshes this analysis.",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(root, "GAS_ANALYSIS.md"), gasAnalysis);

    console.log("Measured gas from mined receipts:", JSON.stringify(
      Object.fromEntries(Object.entries(gasUsed).map(([name, item]) => [name, item.gasUsed]))
    ));
    expect(BigInt(gasUsed.mintTokenA.gasUsed)).to.be.gt(0n);
    expect(BigInt(gasUsed.approveTokenA.gasUsed)).to.be.gt(0n);
    expect(BigInt(gasUsed.swapBForA.gasUsed)).to.be.gt(0n);
  });
});
