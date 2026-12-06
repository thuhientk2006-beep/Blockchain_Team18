# Automated Test Results

Generated: 2026-12-06T13:46:20.522Z
Framework: Hardhat + Mocha
Result: 26 passed, 0 failed, 0 pending (1805 ms).

| Status | Test case | Duration (ms) |
|---|---|---:|
| passed | NEXSWAP gas measurements writes gas from receipts for mint, approve, liquidity, swaps, and redemption | 887 |
| passed | NEXSWAP LiquidityPool deploys fixed one-million-token TKA and TKB supplies with 18 decimals | 56 |
| passed | NEXSWAP LiquidityPool lets the token owner mint demo tokens and emits a Mint event | 34 |
| passed | NEXSWAP LiquidityPool rejects minting by a non-owner | 42 |
| passed | NEXSWAP LiquidityPool emits standard ERC-20 Transfer and Approval events | 33 |
| passed | NEXSWAP LiquidityPool adds initial liquidity and mints transferable NLP shares | 41 |
| passed | NEXSWAP LiquidityPool returns reserves and price impact through the specified view methods | 26 |
| passed | NEXSWAP LiquidityPool adds later deposits at the reserve ratio and mints proportional shares | 34 |
| passed | NEXSWAP LiquidityPool swaps TKA for TKB using the 997/1000 formula and updates reserves | 37 |
| passed | NEXSWAP LiquidityPool swaps TKB for TKA | 36 |
| passed | NEXSWAP LiquidityPool burns the caller's LP Tokens and returns both assets pro-rata without LP approval | 40 |
| passed | NEXSWAP LiquidityPool keeps the 0.3% fee in the pool and reports it in the swap event | 61 |
| passed | NEXSWAP LiquidityPool quotes output and price impact, with larger swaps causing more impact | 57 |
| passed | NEXSWAP LiquidityPool reverts when the wallet balance is insufficient | 40 |
| passed | NEXSWAP LiquidityPool reverts when the user has not approved the pool | 30 |
| passed | NEXSWAP LiquidityPool reverts when the pool has no reserves | 38 |
| passed | NEXSWAP LiquidityPool reverts when slippage exceeds the minimum output | 26 |
| passed | NEXSWAP LiquidityPool reverts when a swap amount is zero | 28 |
| passed | NEXSWAP LiquidityPool reverts if a wallet tries to burn LP shares it does not own | 25 |
| passed | NEXSWAP LiquidityPool reverts after a transaction deadline has expired | 35 |
| passed | Frontend token amount parsing parses decimal input exactly instead of treating three decimals as grouping | 1 |
| passed | Frontend token amount parsing uses the token's on-chain decimals and rejects excess precision | 1 |
| passed | Frontend token amount parsing rejects ambiguous thousands separators instead of silently changing the amount | 0 |
| passed | Frontend token amount parsing formats and displays large LP Token values without Number precision loss | 3 |
| passed | Frontend token amount parsing calculates 25%, 50%, 75%, and 100% of a large LP Token balance exactly | 0 |
| passed | Frontend token amount parsing inverts a fixed-point pool price without converting token values to Number | 0 |
