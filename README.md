# NEXSWAP — Simple Decentralized Exchange

**Project 12 · Team 18**

NEXSWAP is a local educational decentralized exchange for swapping two ERC-20 tokens, TKA and TKB. A constant-product liquidity pool (`x × y = k`) issues transferable NLP liquidity shares, supports deposits and withdrawals, and charges a 0.30% fee on swaps. The React frontend reads pool state from Ganache and asks MetaMask to sign transactions.

## Project objectives

- Demonstrate ERC-20 balances, allowances, and wallet-signed transactions.
- Implement a two-asset AMM with proportional liquidity and LP-share accounting.
- Explain swap fees, slippage limits, and price impact using live pool reserves.
- Validate contract behavior with automated Hardhat tests and report receipt-based gas measurements.

## Team 18

| No. | Full name | Student ID |
|---:|---|---:|
| 1 | Nguyễn Thị Thu Hiền | 30201456491 |
| 2 | Nguyễn Thị Thanh Thảo | 30201456500 |

## Technology stack

- Solidity 0.8.26 and OpenZeppelin Contracts 5.0.2
- Hardhat 2.29.2, Mocha/Chai, and Ganache 7.9.2
- React 19.3.1, Vite 8.3.8, ethers.js 6.17.0
- Node.js 20.19+ (20.x) or 22.12+ (22.x), as declared in `package.json`

## System architecture

The frontend reads reserves, balances, and events over the local JSON-RPC endpoint. MetaMask signs write transactions. Hardhat tests use a separate in-process EVM and do not require a running demo chain.

```mermaid
flowchart LR
  U[User] --> UI[React + Vite]
  UI -->|Read with ethers.js| RPC[Ganache JSON-RPC<br/>127.0.0.1:7545 · chain 1337]
  UI -->|Request signature| MM[MetaMask]
  MM -->|Signed transaction| RPC
  RPC --> A[TokenA · TKA]
  RPC --> B[TokenB · TKB]
  RPC --> P[LiquidityPool · NLP]
  T[Hardhat tests] --> E[Isolated in-process EVM]
```

See [architecture and transaction-flow diagrams](docs/ARCHITECTURE.md) for the contract relationship and add/remove/swap flows.

## Smart contracts and token design

### ERC-20 tokens

`TokenA.sol` deploys TokenA (`TKA`) and `TokenB.sol` deploys TokenB (`TKB`). Each token has 18 decimals and mints an initial 1,000,000 tokens to its deployer. Both contracts inherit OpenZeppelin `ERC20` and `Ownable`; additional minting is owner-only and intended for local demonstrations.

### Liquidity pool and LP token

`LiquidityPool.sol` is the TKA/TKB pair and an ERC-20 token itself. Its `NLP` shares represent a pro-rata claim on the reserves. On the first deposit, the pool mints `sqrt(amountA × amountB) - MINIMUM_LIQUIDITY` to the provider and locks the minimum 1,000 NLP at a dead address. Later deposits are ratio-adjusted and mint shares in proportion to existing reserves and supply. Removing liquidity burns the caller’s NLP and transfers the corresponding share of both reserves.

The pool validates that token addresses are nonzero, distinct contract addresses. It uses `SafeERC20`, checks exact input receipt (fee-on-transfer tokens are unsupported), and protects state-changing liquidity and swap methods with `ReentrancyGuard`.

### Constant product, swap fee, and price impact

For reserves `reserveIn` and `reserveOut`, an exact-input swap uses:

```text
amountInWithFee = amountIn × 997
amountOut = (amountInWithFee × reserveOut)
            / (reserveIn × 1000 + amountInWithFee)
```

The `997 / 1000` multiplier retains a 0.30% fee in the pool. The contract enforces `amountOutMin` and a deadline, updates reserves after transfer, and emits a `Swap` event. The frontend derives minimum received from the quote and the user’s slippage tolerance.

Price impact compares the quote with the pre-trade reserve spot price. The Price Impact page shows the spot rate before the trade, the estimated post-trade reserve spot rate, percentage impact, and comparisons at 1%, 10%, and 50% of the input reserve. These values use the most recently read pool reserves; this page is a simulator and sends no transaction. Larger reserve-relative trades move the pool further along the constant-product curve and receive less output per input token. The displayed impact includes the swap fee.

## Security features and limits

- OpenZeppelin `Ownable` restricts token minting; contract checks, not frontend checks, enforce this role.
- Solidity 0.8 checked arithmetic reverts on integer overflow and underflow.
- `SafeERC20` handles token transfer return behavior; exact received-amount checks reject fee-on-transfer tokens.
- `ReentrancyGuard` covers add/remove liquidity and swap entry points.
- Minimum amounts, `amountOutMin`, and deadlines limit stale or unexpectedly poor executions.
- Zero/identical/non-contract token addresses, invalid recipients, zero amounts, empty reserves, and insufficient balances/allowances are rejected.

This project has no price oracle, pause mechanism, timelock, or public-chain MEV protection. Initial pool pricing depends on the first liquidity provider; slippage controls do not eliminate front-running or price manipulation. The code has not received an independent professional audit and is for local educational use only.

## Installation

Install a supported Node.js version, open PowerShell in the repository, then install the locked dependencies:

```powershell
npm.cmd ci
```

In Command Prompt or a non-PowerShell shell, use `npm ci`.

## Ganache configuration

The project’s Ganache command binds only to localhost, uses chain ID 1337, and generates a fresh wallet mnemonic by default. Do not reuse Ganache keys or funds on a public network. If Ganache Quickstart is already using port 7545, keep that instance running and do not start the project’s Ganache command on the same port.

To start a local chain in a separate terminal:

```powershell
npm.cmd run ganache
```

Set `GANACHE_RPC_URL` or `GANACHE_CHAIN_ID` only when the local setup differs from the defaults. `.env.example` contains non-secret local defaults; copy it to `.env` only if you need local overrides. `.env` and the generated deployment file are ignored by Git.

## MetaMask configuration

Add a custom network with:

| Setting | Value |
|---|---|
| Network name | Ganache Local |
| RPC URL | `http://127.0.0.1:7545` |
| Chain ID | `1337` |
| Currency symbol | `ETH` |

Use an account generated by the local Ganache process. The account must be unlocked by that local RPC for deployment scripts. Never import a development key into a wallet holding real assets.

## Deploy contracts

Start Ganache first. In another terminal run:

```powershell
npm.cmd run compile
npm.cmd run deploy:ganache
npm.cmd run seed:demo
```

Deployment writes addresses and ABIs to the ignored local file `frontend/public/deployment.json`. The seed script initializes the pool only when both reserves are empty; it refuses a one-sided pool. `DEMO_WALLET` is optional and, when set, must be a local test account address.

## Frontend setup

With Ganache running and a matching deployment file present:

```powershell
npm.cmd run frontend
```

Open `http://127.0.0.1:5173`, connect MetaMask, and select Ganache Local. The app contains Dashboard, Swap, Add Liquidity, Remove Liquidity, and Price Impact pages. Approve TKA/TKB before operations that transfer them to the pool; MetaMask confirms each write transaction.

## Automated tests and frontend build

```powershell
npm.cmd test
npm.cmd run build:frontend
```

The Hardhat suite runs independently from Ganache. It covers token metadata and permissions, LP mint/burn and proportional accounting, both swap directions, the 0.30% fee, reserve/product behavior, price impact, receipt-based gas, and expected reverts including insufficient add-liquidity balance, zero swap input, insufficient allowance, slippage, and expired deadlines. Test results are written to `reports/test-results.*` and `frontend/public/test-results.json` by the reporter.

## Gas analysis

`npm.cmd run test:gas` runs the receipt-measurement test and regenerates `GAS_ANALYSIS.md`, `reports/gas-report.md`, JSON reports, and the frontend gas-report JSON. `gasUsed`, transaction status, and gas price are read from mined Hardhat receipts. Reported ETH cost is local to that test execution and does not predict public-network fees. See [GAS_ANALYSIS.md](GAS_ANALYSIS.md).

## Project structure

```text
contracts/       Solidity token and liquidity-pool contracts
frontend/        React/Vite application, utilities, and local deployment data
test/            Solidity integration, frontend utility, and gas receipt tests
scripts/         deployment, local seeding, wallet funding, test reporting
docs/            architecture diagrams, project report, presentation notes
reports/         generated test, gas, and deployment measurements
README.md        setup and project guide
SECURITY.md      implemented controls and documented risks
```

## Project documents

- [Architecture and transaction-flow diagrams](docs/ARCHITECTURE.md)
- [Project report](docs/PROJECT_REPORT.md)
- [Security review](SECURITY.md)
- [Test results](TEST_RESULTS.md)
- [Gas analysis](GAS_ANALYSIS.md)
- [Presentation notes and Q&A](docs/PRESENTATION_QA.md)
- [Ten-minute demo script](docs/DEMO_SCRIPT.md) (reference only)

NEXSWAP is an educational project for a local blockchain. It is not intended for real funds.
