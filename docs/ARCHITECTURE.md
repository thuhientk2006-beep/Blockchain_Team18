# NEXSWAP Architecture and Transaction Flows

## System architecture

Read requests use ethers.js over Ganache JSON-RPC. MetaMask signs user transactions; the contracts verify balances, allowances, minimums, deadlines and update state. Hardhat tests run in a separate local EVM and generate test/gas reports.

**Figure 1. System architecture.**

```mermaid
flowchart LR
  User[User] --> UI[React + Vite frontend]
  UI -->|Read reserves, balances, events| RPC[Ganache JSON-RPC<br/>127.0.0.1:7545<br/>Chain ID 1337]
  UI -->|Request transaction signature| Wallet[MetaMask]
  Wallet -->|Signed transaction| RPC
  RPC --> A[TokenA / TKA]
  RPC --> B[TokenB / TKB]
  RPC --> Pool[LiquidityPool / NLP]
  Pool --> A
  Pool --> B
  Tests[Hardhat + Mocha tests] --> EVM[Isolated in-process EVM]
  EVM --> Reports[Test and receipt gas reports]
```

## Smart contract relationships

**Figure 2. Contracts and asset flows.**

```mermaid
flowchart TB
  User[Liquidity provider or trader] -->|approve TKA / TKB| A[TokenA · ERC-20 · Ownable]
  User -->|approve TKA / TKB| B[TokenB · ERC-20 · Ownable]
  User -->|add, remove, swap| Pool[LiquidityPool · ERC-20 NLP · ReentrancyGuard]
  Pool -->|safeTransferFrom / safeTransfer| A
  Pool -->|safeTransferFrom / safeTransfer| B
  Pool -->|mint and burn shares| NLP[NLP balances and total supply]
  A -->|Transfer, Approval, Mint| Events[Contract events]
  B -->|Transfer, Approval, Mint| Events
  Pool -->|LiquidityAdded, LiquidityRemoved, Swap, Sync| Events
  UI[Frontend] -->|read ABI + local addresses| Config[deployment.json]
  UI -->|read state and event history| Pool
```

## Add liquidity

**Figure 3. Add-liquidity flow.**

```mermaid
flowchart TD
  A[Enter desired TKA and TKB] --> B{Wallet connected<br/>and on Ganache?}
  B -->|No| X[Connect or switch network]
  B -->|Yes| C[Read pool reserves and wallet balances]
  C --> D[Calculate ratio-adjusted deposit and NLP quote]
  D --> E{Sufficient balances?}
  E -->|No| F[Show balance error]
  E -->|Yes| G{Sufficient allowance?}
  G -->|No| H[Approve tokens and wait for receipt]
  G -->|Yes| I[Build minimum amounts and deadline]
  H --> I
  I --> J[MetaMask signs addLiquidity]
  J --> K[Pool validates, receives exact token amounts]
  K --> L{First deposit?}
  L -->|Yes| M[Mint sqrt(A × B) minus locked minimum NLP]
  L -->|No| N[Mint shares proportional to reserves and supply]
  M --> O[Update reserves and emit Sync + LiquidityAdded]
  N --> O
  O --> P[Wait for receipt and refresh balances]
```

## Remove liquidity

**Figure 4. Remove-liquidity flow.**

```mermaid
flowchart TD
  A[Choose NLP amount or 25 / 50 / 75 / 100 percent] --> B[Read LP balance and pool reserves]
  B --> C[Quote pro-rata TKA and TKB amounts]
  C --> D{LP balance sufficient?}
  D -->|No| E[Show insufficient LP balance]
  D -->|Yes| F[Set minimum amounts and deadline]
  F --> G[MetaMask signs removeLiquidity]
  G --> H[Pool checks recipient, amount and slippage]
  H --> I[Burn caller NLP]
  I --> J[Safe transfer both assets]
  J --> K[Update reserves and emit Sync + LiquidityRemoved]
  K --> L[Wait for receipt and refresh balances]
```

## Token swap

**Figure 5. Exact-input swap flow.**

```mermaid
flowchart TD
  A[Choose TKA → TKB or TKB → TKA] --> B[Read current reserves]
  B --> C[Quote output with 997 / 1000 fee factor]
  C --> D[Display fee, price impact and minimum received]
  D --> E{Input balance and allowance sufficient?}
  E -->|No balance| F[Show balance error]
  E -->|No allowance| G[Approve input token and wait]
  E -->|Yes| H[Build amountOutMin and deadline]
  G --> H
  H --> I[MetaMask signs swap]
  I --> J[Pool validates input, recipient, reserves and deadline]
  J --> K[Safe transferFrom exact input]
  K --> L{Quoted output ≥ amountOutMin?}
  L -->|No| M[Revert atomically]
  L -->|Yes| N[Transfer output and update reserves]
  N --> O[Emit Swap + Sync; return receipt]
  O --> P[Refresh balances, reserves and history]
```

## Constant-product AMM and price impact

**Figure 6. Quote and reserve movement.**

```mermaid
flowchart LR
  R[Pre-trade reserves<br/>x = reserveIn<br/>y = reserveOut] --> F[Fee-adjusted input<br/>dxFee = dx × 997 / 1000]
  I[Trader input dx] --> F
  F --> Q[Output<br/>dy = dxFee × y / (x + dxFee)]
  Q --> U[Post-trade reserves<br/>x' = x + dx<br/>y' = y - dy]
  U --> K[Fee remains in pool<br/>x' × y' ≥ x × y]
  R --> SPOT[Pre-trade spot rate<br/>y / x]
  U --> AFTER[Estimated post-trade spot rate<br/>y' / x']
  SPOT --> PI[Price impact compares quoted execution with spot<br/>includes the 0.30% fee]
  Q --> PI
  AFTER --> PI
```

The browser simulator derives quotes from the latest `reserveA` and `reserveB` snapshot. It does not send approvals or transactions. The price-before value is `reserveOut / reserveIn` adjusted for token decimals; the estimated post-trade value uses `(reserveOut - amountOut) / (reserveIn + amountIn)`. Price impact is measured against the pre-trade spot output and includes the 0.30% fee.

## Events and state refresh

Token transfers and approvals emit the standard ERC-20 `Transfer` and `Approval` events. Owner minting emits `Mint`. Liquidity operations emit `LiquidityAdded` or `LiquidityRemoved`; swaps emit `Swap` with input, output, fee and impact; reserve updates emit `Sync`. After a successful receipt, the frontend reloads balances and reserves and reads recent pool events.
