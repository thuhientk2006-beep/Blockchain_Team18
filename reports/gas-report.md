# NEXSWAP Gas Analysis

Measured at 2026-12-06T13:46:19.588Z on the Hardhat in-process EVM (receipts from mined test transactions). Values are actual mined transaction receipts.
Compiler: solc 0.8.26; optimizer: enabled, 200 runs.

| Operation | Gas used | Cost (ETH) |
|---|---:|---:|
| deployTokenA | 694,157 | 0.001301544375 |
| deployTokenB | 694,157 | 0.001227377712471617 |
| deployLiquidityPool | 1,906,811 | 0.003192684370560282 |
| mintTokenA | 55,036 | 0.00008780559620996 |
| approveTokenA | 46,406 | 0.000070589559336872 |
| approveTokenB | 46,406 | 0.000067571290543556 |
| approveBeforeSwapA | 46,394 | 0.000062615165637806 |
| swapAForB | 79,258 | 0.00010351110453455 |
| approveBeforeSwapB | 46,394 | 0.000058820762014502 |
| swapBForA | 79,391 | 0.000098002073534924 |
| addLiquidity | 221,616 | 0.000310077688382784 |
| removeLiquidity | 87,367 | 0.00010529450221388 |

Total measured cost across this run: 0.006685894200440733 ETH (the local test chain's gas price).

The pool keeps token addresses immutable, caches reserves in local variables during each operation, and shares one reserve-update function. These choices reduce repeated storage reads and keep the state update path consistent; this report does not claim a before/after saving without a separate baseline build.

Regenerate with `npm run test:gas`. Gas cost in ETH depends on the gas price configured by the local EVM.
