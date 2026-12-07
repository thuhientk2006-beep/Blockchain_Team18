# NEXSWAP Project Report

## Project 12 — Simple Decentralized Exchange (Token Swap), Team 18

**Report date:** 7 December 2026<br>
**Implementation:** Solidity 0.8.26, Hardhat, Ganache, React/Vite, ethers.js 6 and MetaMask<br>
**Execution scope:** local test EVM; no public network or real assets

## Team members

| No. | Full name | Student ID |
|---:|---|---:|
| 1 | Nguyễn Thị Thu Hiền | 30201456491 |
| 2 | Nguyễn Thị Thanh Thảo | 30201456500 |

## Executive summary

NEXSWAP demonstrates a two-token decentralized exchange using an automated market maker (AMM). TokenA (TKA) and TokenB (TKB) are ERC-20 test assets. Users approve the pool, add liquidity to receive NLP shares, remove liquidity by burning those shares, and swap in either direction. The pool applies a 0.30% fee to exact-input swaps and calculates output from its current reserves.

The Solidity sources compile successfully. The automated suite completed with 29 passed, 0 failed and 0 pending on 7 December 2026. It includes the three required negative cases: insufficient token balance during add liquidity, zero swap input, and a minimum output above the available quote. The frontend production build also completed successfully; Vite reported a bundle-size warning and module-directive notices from a dependency. A live Ganache RPC was not running on the configured port during verification, so this report does not claim that the existing local deployment addresses currently have bytecode.

# Chapter 1: Introduction

## 1.1 Background

A centralized exchange records orders and balances in an operator-managed database. A decentralized exchange can instead execute token transfers and pricing rules in smart contracts. NEXSWAP illustrates the simpler AMM design: a pool holds two assets, and a swap changes their reserve ratio according to a constant-product curve. The project is scoped for classroom demonstration on a local EVM.

## 1.2 Objectives and requirements

The project implements two ERC-20 tokens, one liquidity pool, a transferable liquidity-share token, proportional add/remove operations, and exact-input swaps in both directions. The pool charges 0.30% on input, enforces minimum output and deadlines, rejects zero values and invalid token-pair addresses, and emits events for reserve and transaction changes. The frontend reads real pool reserves and wallet balances from Ganache, presents price impact, and sends state-changing transactions only after MetaMask confirmation.

The project also aims to make its evidence reproducible: Hardhat executes the automated tests on an isolated EVM, a reporter stores per-test outcomes, and gas figures are calculated from mined transaction receipts rather than estimated constants.

## 1.3 Technologies

| Layer | Technology |
|---|---|
| Smart contracts | Solidity 0.8.26; OpenZeppelin Contracts 5.0.2 |
| Contract development and tests | Hardhat 2.29.2; Mocha; Chai |
| Local chain | Ganache 7.9.2; chain ID 1337; RPC `127.0.0.1:7545` |
| Frontend | React 19.3.1; Vite 8.3.8; ethers.js 6.17.0 |
| Wallet | MetaMask on the local Ganache network |

## 1.4 Scope

NEXSWAP supports one TKA/TKB pool and ordinary ERC-20 tokens that transfer the exact requested amount. It does not include an order book, oracle, public-network deployment, governance, pause mechanism or support for fee-on-transfer/rebasing assets. Local test transactions establish behavior for the tested cases; they are not a professional security audit.

# Chapter 2: System Design

## 2.1 System architecture

The browser uses ethers.js to read the configured contracts through Ganache JSON-RPC. When the user submits a transaction, the frontend requests a MetaMask signature. Token approvals authorize the pool to call `transferFrom`; the pool then enforces its own validation and writes the new balances and reserves. Hardhat tests use a separate in-process EVM, so they do not reset the Ganache demo chain.

**Figure 1. Smart contract and transaction architecture.**

```mermaid
flowchart LR
  User[User] --> UI[React and Vite]
  UI -->|Read reserves, balances and events| RPC[Ganache JSON-RPC<br/>chain ID 1337]
  UI -->|Request signature| Wallet[MetaMask]
  Wallet -->|Signed transaction| RPC
  RPC --> A[TokenA / TKA]
  RPC --> B[TokenB / TKB]
  RPC --> Pool[LiquidityPool / NLP]
  Pool --> A
  Pool --> B
  Tests[Hardhat and Mocha] --> EVM[Isolated in-process EVM]
  EVM --> Reports[Test and receipt gas reports]
```

The full architecture note contains separate flowcharts for adding and removing liquidity, swapping, and the constant-product curve (see [ARCHITECTURE.md](ARCHITECTURE.md)).

## 2.2 Smart-contract architecture

TokenA and TokenB inherit OpenZeppelin ERC-20 and Ownable. Each token has 18 decimals and mints 1,000,000 tokens to the deployer at construction. Only the owner can mint more test tokens. `LiquidityPool` also inherits ERC-20 and represents liquidity shares as NLP. The constructor rejects zero addresses, identical token addresses, and addresses with no contract bytecode.

The pool uses immutable token references, reserve storage, SafeERC20 transfers and ReentrancyGuard on all state-changing add/remove/swap entry points. `Sync` records reserve changes. `LiquidityAdded` and `LiquidityRemoved` record provider, recipient, amounts and shares. `Swap` records input/output, fee and price impact. ERC-20 `Transfer` and `Approval` events are inherited; the token mint function emits `Mint`.

## 2.3 ERC-20 and LP-token design

TKA and TKB are the assets that users hold and exchange. Before adding liquidity or swapping, a user grants the pool an allowance. The pool checks the token transfer succeeds and that its balance increases by the exact requested input; this excludes fee-on-transfer tokens from the supported scope.

NLP is an ERC-20 share of the pool. For the initial deposit, the contract computes the integer square root of `amountA × amountB`, locks 1,000 NLP at the configured dead address, and mints the remainder to the provider. For later deposits, the pool selects a ratio-compatible amount and mints the smaller pro-rata share implied by the two reserves. On withdrawal it burns the caller’s NLP and returns both assets according to `liquidity / totalSupply`.

## 2.4 Constant-product swap mechanism

Let `x` be the input reserve, `y` the output reserve, and `dx` the exact input. The pool calculates:

```text
dxFee = dx × 997
dy = (dxFee × y) / (x × 1000 + dxFee)
```

The factor `997 / 1000` charges 0.30% on input. Because the full input enters the reserve while the fee is not paid out, the pool retains that fee. Integer division rounds output down. A swap reverts if input is zero, reserves are empty, the recipient is invalid, output is zero, output is less than `amountOutMin`, or the deadline has expired. After output transfer, reserves are refreshed and `Swap` and `Sync` events are emitted.

## 2.5 Price-impact calculation

The pre-trade spot rate is `reserveOut / reserveIn`, adjusted for the tokens’ decimals. For a quote with output `dy`, the estimated post-trade pool spot rate is `(reserveOut − dy) / (reserveIn + dx)`. The contract and frontend report price impact by comparing quoted output with the spot output for the same input; the reported figure therefore includes both the fee and the AMM curve effect.

The Price Impact page reads current reserve values, supports TKA-to-TKB and TKB-to-TKA, shows before/estimated-after rates and percentage impact, and compares trades equal to 1%, 10% and 50% of the input reserve. It is a browser-side simulation and does not approve tokens or submit a transaction. A large trade moves a larger fraction of the input reserve and pushes the pool further along the curve, so it receives less output per input token.

# Chapter 3: Implementation and Evaluation

## 3.1 Development and local deployment

The repository pins Solidity, OpenZeppelin, Hardhat, Ganache, React, Vite and ethers.js versions in its configuration. The supported Node versions are 20.19+ or 22.12+. On a new local chain, the documented sequence is `npm.cmd run ganache`, `npm.cmd run compile`, `npm.cmd run deploy:ganache`, and `npm.cmd run seed:demo`. The deploy script writes addresses and ABIs to the ignored local file `frontend/public/deployment.json`. The seed script initializes only an empty two-sided pool and rejects one-sided reserves.

MetaMask is configured with RPC `http://127.0.0.1:7545`, chain ID 1337 and currency symbol ETH. The frontend uses the generated deployment ABI/address file, displays chain readiness, obtains approvals when allowance is insufficient, waits for receipts, and refreshes on-chain state after successful operations. During this verification the configured RPC refused the connection; therefore current bytecode at the existing local deployment addresses remains unconfirmed. No deployment transaction was sent as part of this work.

## 3.2 Frontend implementation

The application contains Dashboard, Swap, Add Liquidity, Remove Liquidity and Price Impact pages. Swap previews output, fee, impact and minimum received. Add Liquidity calculates the ratio-compatible amount and expected LP shares. Remove Liquidity previews pro-rata assets and supports percentage selection. The simulator uses integer arithmetic for token amounts and formats exchange rates with both tokens’ decimals, avoiding JavaScript floating-point conversion for reserve calculations.

## 3.3 Automated testing

The full Hardhat suite ran on 7 December 2026 and produced the following result:

| Measure | Result |
|---|---:|
| Passed | 29 |
| Failed | 0 |
| Pending | 0 |
| Mocha duration | 2,964 ms |

The tests cover token deployment, supply and decimals; owner mint and non-owner rejection; standard token events; initial and proportional liquidity; NLP mint, transfer and burn; both swap directions; the 997/1000 formula; fee retention; reserves and the constant-product inequality; price impact; decimal-safe frontend utilities; and receipt-based gas collection.

**Required negative cases observed in the passing suite:**

| Failure case | Test evidence | Result |
|---|---|---|
| Add liquidity when the wallet lacks token balance | `reverts add liquidity when the wallet does not hold enough of either token` | Passed expected-revert assertion |
| Swap with zero input | `reverts when a swap amount is zero` | Passed expected-revert assertion |
| `amountOutMin` above the quote | `reverts when slippage exceeds the minimum output` | Passed expected-revert assertion |

Additional revert tests cover insufficient swap balance, insufficient allowance, empty reserves, a caller without LP balance, and expired deadlines. Constructor tests reject zero, identical and non-contract token addresses. A passing negative test means the contract rejected the invalid operation as expected; it is counted as a passing automated test.

## 3.4 Security considerations

| Risk | Source control | Remaining limitation |
|---|---|---|
| Reentrancy and ERC-20 transfer behavior | ReentrancyGuard, SafeERC20 and exact received-amount checks | Rebasing and transfer-tax tokens are unsupported; malicious token logic is outside the test model. |
| Integer overflow/underflow | Solidity 0.8 checked arithmetic | Excessively large inputs can revert. |
| Unauthorized mint | Ownable `onlyOwner` | The owner can increase test-token supply. |
| Slippage and stale trades | Minimum amounts, `amountOutMin` and deadlines | These controls do not prevent transaction reordering or MEV. |
| Invalid inputs | Constructor code/address checks; zero-amount, recipient and reserve validation | No oracle or pause mechanism provides a market-price safety bound. |
| Price manipulation and front-running | Reserve-based quotes and minimum output | First LP chooses initial price; public-chain sandwiching is not prevented. |

The code is intended for a local classroom demonstration and has not received a professional third-party audit. Local test accounts and test assets must not be reused with real funds.

## 3.5 Gas analysis

Gas values below were read from mined Hardhat receipts during the test run at 2026-12-07T15:13:20Z. Each receipt reported status 1. Costs use the gas price in that same receipt and are local-test values.

| Function | Gas used | Transaction status | Receipt cost (ETH) |
|---|---:|---|---:|
| Deploy TokenA | 694,157 | success (1) | 0.001301544375 |
| Deploy TokenB | 694,157 | success (1) | 0.001227377712471617 |
| Deploy LiquidityPool | 1,913,863 | success (1) | 0.003204491943613506 |
| Add Liquidity | 221,616 | success (1) | 0.000310080632108112 |
| Remove Liquidity | 87,367 | success (1) | 0.000105295098843123 |
| Swap TKA to TKB | 79,258 | success (1) | 0.000103511911618764 |
| Swap TKB to TKA | 79,391 | success (1) | 0.000098002692864115 |

The measured pool deployment used the most gas among these operations because it stores larger runtime bytecode, initializes the NLP ERC-20 and records both token references. Add Liquidity transfers two tokens, mints LP shares, updates reserves and emits events, so it costs more than a swap or withdrawal. Swaps perform fee and output calculations, token transfers, reserve updates and event emission. The two swap gas amounts are close; their ETH costs differ because their receipts used different gas prices.

The implementation uses immutable token addresses, local reserve variables during calculations and a shared reserve-update function. These choices reduce repeated storage access and keep reserve writes consistent. There is no separately measured pre-optimization baseline, so no percentage gas saving is claimed. Across all 12 measured fixture transactions, receipt cost totaled 0.006697710293227293 ETH.

## 3.6 Results and evaluation

`npm.cmd run compile` completed successfully. `npm.cmd test` completed with 29 passes, 0 failures and a Mocha duration of 1,514 ms, then generated detailed Markdown/JSON test results and gas reports. `npm.cmd run build:frontend` completed successfully. Vite reported that the minified JavaScript bundle exceeds 500 kB and emitted module-directive notices from lucide-react; these are build warnings, not build failures.

The Ganache endpoint on port 7545 was not running during verification, so the local configured deployment could not be checked through JSON-RPC or exercised in MetaMask. The test suite verifies contract behavior on its isolated EVM, not wallet interaction with that separate configured deployment.

## Conclusion

NEXSWAP now documents and tests its main AMM lifecycle: token approvals, add/remove liquidity, NLP issuance and burn, two-way swaps, 0.30% fee handling, price impact, reserve updates and expected-revert conditions. The latest test suite and receipt gas data are reproducible locally. The implementation remains limited to a local test network and exact-transfer ERC-20 assets.

Future work includes an explicit deployment smoke test against the local Ganache instance, browser-level MetaMask checks, fuller malicious-token/reentrancy testing, and splitting the frontend bundle. Any public-chain release would require independent security review and operational controls that are outside this project’s current scope.

**Figure captions:** Figure 1 illustrates the current user, frontend, wallet, local chain, contracts and test EVM. The six transaction diagrams and the constant-product reserve flow are in [ARCHITECTURE.md](ARCHITECTURE.md).
