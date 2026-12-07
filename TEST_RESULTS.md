# NEXSWAP Automated Test Results

**Generated:** 2026-12-07T15:13:21.777Z<br>
**Framework:** Hardhat + Mocha<br>
**Result:** 29 passed, 0 failed, 0 pending (1514 ms).

The suite runs on Hardhat's in-process EVM. A `passed` entry below means the test successfully observed the expected revert; it is not a failing test run.

## Required negative cases

| Failure condition | Test case | Automated test status |
|---|---|---|
| Add Liquidity with insufficient token balance | `NEXSWAP LiquidityPool reverts add liquidity when the wallet does not hold enough of either token` | passed |
| Swap with zero input | `NEXSWAP LiquidityPool reverts when a swap amount is zero` | passed |
| Swap minimum output greater than available output | `NEXSWAP LiquidityPool reverts when slippage exceeds the minimum output` | passed |

## Coverage summary

The suite covers token deployment and owner access control, LP mint/burn and proportional accounting, both swap directions, 0.30% fees, reserve and product behavior, price impact, frontend amount/decimal utilities, and actual gas data from mined transaction receipts.

Run `npm.cmd test` in PowerShell or `npm test` in another shell to regenerate this document, the detailed reports under `reports/`, and the frontend test-results JSON.
