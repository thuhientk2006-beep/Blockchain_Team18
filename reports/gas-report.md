# NEXSWAP Gas Analysis

Measured at 2026-12-07T15:13:20.842Z on the Hardhat in-process EVM (receipts from mined test transactions). Values are actual mined transaction receipts.
Compiler: solc 0.8.26; optimizer: enabled, 200 runs.

| Function | Gas used | Transaction status | Receipt gas price | Receipt cost (ETH) |
|---|---:|---|---:|---:|
| deployTokenA | 694,157 | success (1) | 1.875 Gwei | 0.001301544375 |
| deployTokenB | 694,157 | success (1) | 1.768155781 Gwei | 0.001227377712471617 |
| deployLiquidityPool | 1,913,863 | success (1) | 1.674358062 Gwei | 0.003204491943613506 |
| mintTokenA | 55,036 | success (1) | 1.595440925 Gwei | 0.0000878066867483 |
| approveTokenA | 46,406 | success (1) | 1.521147354 Gwei | 0.000070590364109724 |
| approveTokenB | 46,406 | success (1) | 1.456104703 Gwei | 0.000067571994847418 |
| approveBeforeSwapA | 46,394 | success (1) | 1.349650934 Gwei | 0.000062615705431996 |
| swapAForB | 79,258 | success (1) | 1.306012158 Gwei | 0.000103511911618764 |
| approveBeforeSwapB | 46,394 | success (1) | 1.267861697 Gwei | 0.000058821175570618 |
| swapBForA | 79,391 | success (1) | 1.234430765 Gwei | 0.000098002692864115 |
| addLiquidity | 221,616 | success (1) | 1.399179807 Gwei | 0.000310080632108112 |
| removeLiquidity | 87,367 | success (1) | 1.205204469 Gwei | 0.000105295098843123 |

Total measured cost across this run: 0.006697710293227293 ETH (the local test chain's gas price).

The pool keeps token addresses immutable, caches reserves in local variables during each operation, and shares one reserve-update function. These choices reduce repeated storage reads and keep the state update path consistent; this report does not claim a before/after saving without a separate baseline build.

Regenerate with `npm run test:gas`. Gas cost in ETH depends on the gas price configured by the local EVM.
