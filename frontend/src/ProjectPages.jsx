import React from "react";
import {
  Activity,
  ArrowDownUp,
  ArrowUpRight,
  BarChart3,
  CircleHelp,
  Clock3,
  Droplets,
  Info,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  fmt,
  formatExchangeRate,
  formatTokenInput,
  parseTokenAmount,
  quoteSwap,
  shortAddress,
} from "./utils.js";

function PageHeading({ kicker, title, children, action }) {
  return (
    <div className="section-heading project-heading">
      <div>
        <span className="card-kicker">{kicker}</span>
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  );
}

function ProjectMetric({ label, value, note, icon: Icon }) {
  return (
    <article className="metric-card project-metric">
      <div className="metric-top">
        <span>{label}</span>
        <Icon size={17} />
      </div>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

function StatusBadge({ good, children }) {
  return <span className={`status-badge ${good ? "good" : "warn"}`}>{children}</span>;
}

function TransactionTable({ rows, empty = "No transactions have been recorded on the contract yet." }) {
  if (!rows?.length) return <div className="empty-events"><Activity size={18} />{empty}</div>;
  const dateText = (timestamp) =>
    timestamp
      ? new Intl.DateTimeFormat("en-US", { dateStyle: "short", timeStyle: "short" }).format(
          new Date(timestamp)
        )
      : "—";
  return (
    <div className="table-scroll project-table-scroll">
      <table className="project-table">
        <thead>
          <tr>
            <th>TYPE</th>
            <th>DETAILS</th>
            <th>WALLET</th>
            <th>TIME</th>
            <th>BLOCK</th>
            <th>GAS USED</th>
            <th>STATUS</th>
            <th>TRANSACTION HASH</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.hash}-${row.index}`}>
              <td><span className={`event-kind ${row.tone || ""}`}>{row.label}</span></td>
              <td>{row.description}</td>
              <td className="mono-cell" title={row.actor}>{shortAddress(row.actor)}</td>
              <td>{dateText(row.timestamp)}</td>
              <td>#{row.block}</td>
              <td>{row.gasUsed ? Number(row.gasUsed).toLocaleString("en-US") : "—"}</td>
              <td><StatusBadge good={row.status === 1}>{row.status === 1 ? "Success" : "Failed"}</StatusBadge></td>
              <td><span className="mono-hash" title={row.hash}>{shortAddress(row.hash)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DashboardPage({ snapshot, tokenDecimals, account, nativeBalance, chainId, correctNetwork, rpcOnline, deployment, onNavigate }) {
  const decimals = tokenDecimals || { a: 18, b: 18, lp: 18 };
  const transactions = snapshot?.transactions || [];
  return (
    <section className="page-enter analytics-page">
      <PageHeading kicker="OVERVIEW · GANACHE DATA" title="NEXSWAP Overview">
        Wallet balances, pool status, and activity are read directly from contracts on the local network.
      </PageHeading>
      <div className="dashboard-status-row">
        <div className="dashboard-wallet">
          <span className="dashboard-wallet-icon"><Wallet size={18} /></span>
          <div>
            <small>CONNECTED WALLET</small>
            <strong>{account ? shortAddress(account) : "Wallet not connected"}</strong>
          </div>
          {account && <span className="mono-hash" title={account}>{account}</span>}
        </div>
        <StatusBadge good={rpcOnline && correctNetwork}>
          {rpcOnline && correctNetwork ? `Ganache Local · ${chainId}` : rpcOnline ? `Wrong network · ${chainId}` : "RPC disconnected"}
        </StatusBadge>
      </div>
      <div className="metrics-grid dashboard-metrics">
        <ProjectMetric label="ETH BALANCE" value={nativeBalance === null ? "—" : `${fmt(nativeBalance, 5)} ETH`} note="Test ETH on Ganache" icon={Wallet} />
        <ProjectMetric label="TKA BALANCE" value={snapshot?.balanceA == null ? "—" : `${fmt(snapshot.balanceA, 4, decimals.a)} TKA`} note={account ? "Current wallet balance" : "Connect wallet to view balance"} icon={Droplets} />
        <ProjectMetric label="TKB BALANCE" value={snapshot?.balanceB == null ? "—" : `${fmt(snapshot.balanceB, 4, decimals.b)} TKB`} note={account ? "Current wallet balance" : "Connect wallet to view balance"} icon={Droplets} />
        <ProjectMetric label="LP TOKENS (NLP)" value={snapshot?.lpBalance == null ? "—" : `${fmt(snapshot.lpBalance, 4, decimals.lp)} NLP`} note={snapshot?.ownershipBps == null ? "Connect wallet to view your position" : `Own ${(Number(snapshot.ownershipBps) / 100).toFixed(2)}% of the pool`} icon={BarChart3} />
        <ProjectMetric label="TKA RESERVE" value={`${fmt(snapshot?.reserveA, 4, decimals.a)} TKA`} note="LiquidityPool.reserveA" icon={Activity} />
        <ProjectMetric label="TKB RESERVE" value={`${fmt(snapshot?.reserveB, 4, decimals.b)} TKB`} note="LiquidityPool.reserveB" icon={Activity} />
        <ProjectMetric label="CURRENT EXCHANGE RATE" value={snapshot?.priceBPerA ? `${fmt(snapshot.priceBPerA, 6)} TKB / TKA` : "—"} note="Calculated from reserves" icon={ArrowDownUp} />
        <ProjectMetric label="POOL TRANSACTIONS" value={transactions.length.toLocaleString("en-US")} note={`${transactions.filter((row) => row.action === "Swap").length} swaps`} icon={Clock3} />
      </div>
      {!account && (
        <div className="inline-note"><Info size={16} /><span>Balances appear after you connect a wallet. The app does not replace live data with sample balances.</span></div>
      )}
      <div className="dashboard-grid">
        <article className="glass-card dashboard-contracts">
          <div className="card-title-row"><div><span className="card-kicker">ACTIVE CONTRACTS</span><h3>Deployed Contracts</h3></div><StatusBadge good={rpcOnline && correctNetwork}>{rpcOnline && correctNetwork ? "Reading on-chain data" : "Not ready"}</StatusBadge></div>
          <div className="contract-address-row"><span>TokenA · TKA</span><code title={deployment?.tokens?.tokenA?.address}>{deployment?.tokens?.tokenA?.address || "Not deployed"}</code></div>
          <div className="contract-address-row"><span>TokenB · TKB</span><code title={deployment?.tokens?.tokenB?.address}>{deployment?.tokens?.tokenB?.address || "Not deployed"}</code></div>
          <div className="contract-address-row"><span>LiquidityPool · NLP</span><code title={deployment?.pool?.address}>{deployment?.pool?.address || "Not deployed"}</code></div>
        </article>
        <article className="glass-card dashboard-actions">
          <div className="card-title-row"><div><span className="card-kicker">QUICK ACTIONS</span><h3>Start a Demo</h3></div><ArrowUpRight size={17} /></div>
          <div className="quick-action-grid">
            {[["swap", "Swap Tokens", ArrowDownUp], ["add", "Add Liquidity", Droplets], ["simulator", "Simulate Price Impact", Activity]].map(([page, label, Icon]) => (
              <button key={page} className="quick-action" onClick={() => onNavigate(page)}><Icon size={16} /><span>{label}</span><ArrowUpRight size={13} /></button>
            ))}
          </div>
        </article>
      </div>
      <article className="glass-card activity-card dashboard-activity">
        <div className="card-title-row"><div><span className="card-kicker">POOL ACTIVITY</span><h3>Recent Transactions</h3></div><button className="text-action" onClick={() => onNavigate("swap")}>Swap Tokens <ArrowUpRight size={14} /></button></div>
        <TransactionTable rows={transactions.slice(0, 5)} />
      </article>
    </section>
  );
}

export function AddLiquidityPage({ snapshot, tokenDecimals, amountA, amountB, quote, slippage, walletConnected, correctNetwork, busy, onChangeA, onChangeB, onMaxA, onMaxB, onSubmit, onNavigate }) {
  const decimals = tokenDecimals || { a: 18, b: 18, lp: 18 };
  return (
    <section className="page-enter analytics-page">
      <PageHeading kicker="DEPOSIT ASSETS · RECEIVE LP TOKENS" title="Add Liquidity">
        The pool calculates deposit amounts using the current reserve ratio. LP tokens represent your share of the pool.
      </PageHeading>
      <div className="pool-page-grid project-action-grid">
        <article className="glass-card form-card">
          <div className="card-title-row"><div><span className="step-index">01</span><h3>Tokens to Deposit</h3></div><Droplets size={18} className="accent-icon" /></div>
          <label className="input-label" htmlFor="deposit-a">Token A <span>Balance {snapshot?.balanceA === null ? "—" : `${fmt(snapshot?.balanceA, 4, decimals.a)} TKA`}</span></label>
          <div className="field-with-token"><input id="deposit-a" value={amountA} onChange={(event) => onChangeA(event.target.value)} placeholder="0.00" inputMode="decimal"/><button className="max-inline" onClick={onMaxA}>MAX</button><span className="token-badge"><i>A</i>TKA</span></div>
          <div className="field-divider"><ArrowDownUp size={15} /></div>
          <label className="input-label" htmlFor="deposit-b">Token B <span>Balance {snapshot?.balanceB === null ? "—" : `${fmt(snapshot?.balanceB, 4, decimals.b)} TKB`}</span></label>
          <div className="field-with-token"><input id="deposit-b" value={amountB} onChange={(event) => onChangeB(event.target.value)} placeholder="0.00" inputMode="decimal"/><button className="max-inline" onClick={onMaxB}>MAX</button><span className="token-badge cyan"><i>B</i>TKB</span></div>
          <div className="liquidity-preview">
            <div><span>Deposit Amount</span><strong>{fmt(quote?.amountA, 4, decimals.a)} TKA · {fmt(quote?.amountB, 4, decimals.b)} TKB</strong></div>
            <div><span>Estimated LP Tokens</span><strong>{fmt(quote?.lp, 4, decimals.lp)} NLP</strong></div>
            <div><span>Exchange Rate After Deposit</span><strong>{snapshot?.priceBPerA ? `${fmt(snapshot.priceBPerA, 6)} TKB / TKA` : "Set Initial Exchange Rate"}</strong></div>
            <div><span>Max slippage</span><strong>{slippage}%</strong></div>
          </div>
          {snapshot?.reserveA > 0n && <div className="inline-note compact"><Info size={15} /><span>Deposits follow the pool ratio. Any unused tokens remain in your wallet.</span></div>}
          <button className="primary-button full-button" onClick={onSubmit} disabled={!walletConnected || !correctNetwork || busy || snapshot?.balanceA == null || snapshot?.balanceB == null || !quote?.lp}>
            {busy ? <RefreshCw className="spin" size={16}/> : <Droplets size={16}/>} {!walletConnected ? "Connect Wallet" : !correctNetwork ? "Switch to Ganache" : busy ? "Processing…" : "Approve and Add Liquidity"}
          </button>
        </article>
        <div className="position-stack">
          <article className="glass-card position-card">
          <div className="card-title-row"><div><span className="card-kicker">YOUR POSITION</span><h3>LP Tokens Held</h3></div><span className="lp-chip">NLP</span></div>
            <div className="lp-amount"><strong>{snapshot?.lpBalance === null ? "—" : fmt(snapshot?.lpBalance, 4, decimals.lp)}</strong><span>NEXSWAP LP</span></div>
            <div className="ownership-row"><span>Pool Share</span><strong>{snapshot?.ownershipBps === null ? "—" : `${(Number(snapshot?.ownershipBps || 0n) / 100).toFixed(2)}%`}</strong></div>
            <div className="ownership-track"><i style={{ width: `${Math.min(100, Number(snapshot?.ownershipBps || 0n) / 100)}%` }} /></div>
            <div className="underlying-grid"><div><span>Your TKA Share</span><strong>{fmt(snapshot?.positionA, 4, decimals.a)}</strong></div><div><span>Your TKB Share</span><strong>{fmt(snapshot?.positionB, 4, decimals.b)}</strong></div></div>
          </article>
          <article className="info-card"><div className="info-icon"><ShieldCheck size={17}/></div><div><strong>LP Token Issuance</strong><p>The contract issues NLP in proportion to your contribution and locks a minimum amount of initial liquidity.</p></div></article>
          <button className="secondary-button full-button" onClick={() => onNavigate("remove")}>Go to Remove Liquidity <ArrowUpRight size={15}/></button>
        </div>
      </div>
    </section>
  );
}

export function RemoveLiquidityPage({ snapshot, tokenDecimals, amount, preview, validationError, walletConnected, correctNetwork, busy, onChange, onPercent, onMax, onSubmit, onNavigate }) {
  const decimals = tokenDecimals || { a: 18, b: 18, lp: 18 };
  return (
    <section className="page-enter analytics-page">
      <PageHeading kicker="BURN LP TOKENS · RECLAIM ASSETS" title="Remove Liquidity">
        Choose how many LP tokens to redeem for your share of TKA and TKB in the pool.
      </PageHeading>
      <div className="pool-page-grid project-action-grid">
        <article className="glass-card form-card">
          <div className="card-title-row"><div><span className="step-index">01</span><h3>LP Token Amount</h3></div><span className="lp-chip" title="On-chain LP Token symbol">NLP</span></div>
          <div className="lp-balance-banner"><span>Wallet LP Token Balance</span><strong>{snapshot?.lpBalance == null ? "—" : `${fmt(snapshot.lpBalance, 4, decimals.lp)} NLP`}</strong></div>
          <div className="remove-control remove-control-large"><input aria-label="LP Token amount to remove" aria-invalid={Boolean(validationError)} value={amount} onChange={(event) => onChange(event.target.value)} placeholder="0.00" inputMode="decimal"/><button onClick={onMax} disabled={snapshot?.lpBalance == null || snapshot.lpBalance === 0n}>MAX</button></div>
          <div className="percent-options">{[25, 50, 75, 100].map((value) => <button key={value} onClick={() => onPercent(value)}>{value}%</button>)}</div>
          {validationError && <div className="inline-note warning-note" role="alert"><CircleHelp size={15}/><span>{validationError}</span></div>}
          <div className="liquidity-preview remove-preview">
            <div><span>Estimated TKA Received</span><strong>{fmt(preview?.amountA, 4, decimals.a)} TKA</strong></div>
            <div><span>Estimated TKB Received</span><strong>{fmt(preview?.amountB, 4, decimals.b)} TKB</strong></div>
            <div><span>Current Reserves</span><strong>{fmt(snapshot?.reserveA, 4, decimals.a)} · {fmt(snapshot?.reserveB, 4, decimals.b)}</strong></div>
          </div>
          <button className="secondary-button full-button" onClick={onSubmit} disabled={!walletConnected || !correctNetwork || busy || snapshot?.lpBalance == null || !preview?.liquidity || Boolean(validationError)}>
            {busy ? <RefreshCw className="spin" size={16}/> : <ArrowUpRight size={16}/>} {!walletConnected ? "Connect Wallet" : !correctNetwork ? "Switch to Ganache" : busy ? "Processing…" : "Remove Liquidity"}
          </button>
        </article>
        <div className="position-stack">
          <article className="glass-card position-card"><div className="card-title-row"><div><span className="card-kicker">HOW IT WORKS</span><h3>Assets Returned</h3></div><Activity size={18} className="accent-icon"/></div><p className="form-help">The pool burns LP Tokens directly from the connected wallet and returns its proportional share of TKA and TKB. This contract does not require a separate LP Token approval. Minimum amounts protect the assets you receive.</p><div className="ownership-row"><span>Total LP Token Supply</span><strong>{fmt(snapshot?.totalSupply, 4, decimals.lp)} NLP</strong></div><div className="reserve-list"><div><span>TKA in Pool</span><strong>{fmt(snapshot?.reserveA, 4, decimals.a)}</strong></div><div><span>TKB in Pool</span><strong>{fmt(snapshot?.reserveB, 4, decimals.b)}</strong></div></div></article>
          <button className="text-action" onClick={() => onNavigate("add")}>Back to Add Liquidity <ArrowUpRight size={14}/></button>
        </div>
      </div>
    </section>
  );
}

export function SimulatorPage({ snapshot, tokenDecimals, amount, directionAtoB, onAmount, onDirection, onSwap }) {
  const decimals = tokenDecimals || { a: 18, b: 18, lp: 18 };
  const reserveIn = directionAtoB ? snapshot?.reserveA : snapshot?.reserveB;
  const reserveOut = directionAtoB ? snapshot?.reserveB : snapshot?.reserveA;
  const inputDecimals = directionAtoB ? decimals.a : decimals.b;
  const outputDecimals = directionAtoB ? decimals.b : decimals.a;
  let input = 0n;
  let quote = { amountOut: 0n, impactBps: 0n };
  try {
    if (amount) {
      input = parseTokenAmount(amount, inputDecimals);
      quote = quoteSwap(input, reserveIn, reserveOut);
    }
  } catch { /* Preserve the user's in-progress input. */ }
  const comparisons = [1, 10, 50].map((percent) => {
    const sample = reserveIn ? (reserveIn * BigInt(percent)) / 100n : 0n;
    return { percent, ...quoteSwap(sample, reserveIn, reserveOut) };
  });
  const impact = Number(quote.impactBps) / 100;
  const inputSymbol = directionAtoB ? "TKA" : "TKB";
  const outputSymbol = directionAtoB ? "TKB" : "TKA";
  const priceBefore = formatExchangeRate(reserveOut, reserveIn, inputDecimals, outputDecimals);
  const priceAfter = input > 0n && quote.amountOut > 0n && reserveOut > quote.amountOut
    ? formatExchangeRate(reserveOut - quote.amountOut, reserveIn + input, inputDecimals, outputDecimals)
    : "—";
  const maxSliderBps = 5000n;
  const sliderValueBps = (() => {
    try {
      if (!reserveIn || reserveIn <= 0n) return 0;
      const typedAmount = parseTokenAmount(amount || "0.01", inputDecimals);
      const positionBps = (typedAmount * 10_000n) / reserveIn;
      return Number(positionBps > maxSliderBps ? maxSliderBps : positionBps);
    } catch {
      return 0;
    }
  })();
  return (
    <section className="page-enter analytics-page">
      <PageHeading kicker="SIMULATION · NO TRANSACTION SENT" title="Simulate Price Impact">
        This tool uses the latest Ganache reserves and LiquidityPool’s 0.30% fee formula.
      </PageHeading>
      {!snapshot?.reserveA && <div className="notice-banner"><CircleHelp size={16}/><span>The pool has no reserves. Add liquidity to initialize it.</span></div>}
      <div className="simulator-grid">
        <article className="glass-card form-card simulator-card">
          <div className="card-title-row"><div><span className="card-kicker">LIVE DATA</span><h3>Preview a Swap Amount</h3></div><span className="live-tag"><i/>BLOCK {snapshot?.blockNumber ?? "—"}</span></div>
          <div className="direction-toggle"><button className={directionAtoB ? "selected" : ""} onClick={() => onDirection(true)}>TKA → TKB</button><button className={!directionAtoB ? "selected" : ""} onClick={() => onDirection(false)}>TKB → TKA</button></div>
          <label className="input-label" htmlFor="sim-amount">Input Token Amount</label><div className="field-with-token"><input id="sim-amount" value={amount} onChange={(event) => onAmount(event.target.value)} placeholder="0.00" inputMode="decimal"/><span className="token-badge"><i>{directionAtoB ? "A" : "B"}</i>{directionAtoB ? "TKA" : "TKB"}</span></div>
          <input className="impact-slider" type="range" min="0" max="5000" step="1" value={sliderValueBps} onChange={(event) => {
            const positionBps = BigInt(event.target.value);
            const sliderAmount = reserveIn && reserveIn > 0n ? (reserveIn * positionBps) / 10_000n : 0n;
            onAmount(formatTokenInput(sliderAmount, inputDecimals));
          }} aria-label="Adjust simulated token amount"/>
          <div className="slider-caption"><span>0</span><span>50% of {directionAtoB ? "TKA" : "TKB"}</span></div>
          <div className="sim-result"><span>Estimated Amount Received</span><strong>{fmt(quote.amountOut, 4, outputDecimals)} {directionAtoB ? "TKB" : "TKA"}</strong></div>
          <div className="price-comparison">
            <div><span>Pool Spot Price Before</span><strong>1 {inputSymbol} = {priceBefore} {outputSymbol}</strong></div>
            <div><span>Estimated Pool Spot Price After</span><strong>1 {inputSymbol} = {priceAfter} {outputSymbol}</strong></div>
          </div>
          <div className="impact-meter"><div className="impact-meter-head"><span>Price Impact, Including Fee</span><strong className={impact >= 5 ? "impact-high" : "impact-good"}>{amount ? `${impact.toFixed(2)}%` : "—"}</strong></div><div className="ownership-track"><i style={{width:`${Math.min(100, impact * 2)}%`}}/></div></div>
          {impact >= 5 && <div className="inline-note warning-note"><CircleHelp size={15}/><span>Large trades relative to reserves receive a worse execution price. Try a smaller amount.</span></div>}
          <p className="form-help impact-explanation">A larger trade moves the pool farther along its x × y = k curve, changing the reserve ratio and reducing output per input token. Price impact includes the 0.30% fee. The after-trade price is estimated from the current reserves and quoted output.</p>
          <button className="primary-button full-button" onClick={() => onSwap(amount, directionAtoB)} disabled={!amount || !quote.amountOut}>Use This Amount on the Swap Page <ArrowUpRight size={15}/></button>
          <p className="simulation-disclaimer">Calculated in your browser only. No approvals, MetaMask signatures, or blockchain changes.</p>
        </article>
        <article className="glass-card comparison-card"><div className="card-title-row"><div><span className="card-kicker">TRADE SIZE COMPARISON</span><h3>Small to Large</h3></div><BarChart3 size={18}/></div><p className="form-help">Each amount is calculated from current reserves for {directionAtoB ? "TKA → TKB" : "TKB → TKA"}.</p><div className="comparison-list">{comparisons.map((row) => <div className="comparison-row" key={row.percent}><div className="comparison-label"><strong>{row.percent}% of reserves</strong><span>Receive {fmt(row.amountOut, 5, outputDecimals)} {directionAtoB ? "TKB" : "TKA"}</span></div><div className="impact-bar"><i style={{width:`${Math.min(100, Number(row.impactBps) / 100 * 2)}%`}}/></div><b>{(Number(row.impactBps) / 100).toFixed(2)}%</b></div>)}</div><div className="reserve-list"><div><span>{directionAtoB ? "TKA" : "TKB"} Reserve</span><strong>{fmt(reserveIn, 4, inputDecimals)}</strong></div><div><span>{directionAtoB ? "TKB" : "TKA"} Reserve</span><strong>{fmt(reserveOut, 4, outputDecimals)}</strong></div></div></article>
      </div>
    </section>
  );
}


