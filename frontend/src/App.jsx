import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Droplets,
  Home,
  LoaderCircle,
  LogOut,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { AbiCoder, BrowserProvider, Contract, JsonRpcProvider, formatUnits } from "ethers";
import {
  amountAtPercent,
  fmt,
  formatTokenInput,
  invertFixed,
  parseSlippageBps,
  parseTokenAmount,
  quoteLiquidity,
  shortAddress,
} from "./utils.js";
import {
  AddLiquidityPage,
  DashboardPage,
  RemoveLiquidityPage,
  SimulatorPage,
} from "./ProjectPages.jsx";

const CHAIN_ID = Number(__NEXSWAP_CHAIN_ID__);
const RPC_URL = __NEXSWAP_RPC_URL__;
const DEADLINE_SECONDS = 20 * 60;

async function submitWithGasEstimate(contract, method, args) {
  const call = contract[method];
  const estimatedGas = await call.estimateGas(...args);
  const gasLimit = (estimatedGas * 120n + 99n) / 100n;
  const signer = contract.runner;
  const signerProvider = signer?.provider;
  if (signerProvider?.getFeeData && signer?.getAddress) {
    const [balance, feeData] = await Promise.all([
      signerProvider.getBalance(await signer.getAddress()),
      signerProvider.getFeeData(),
    ]);
    const maxFeePerGas = feeData.maxFeePerGas ?? feeData.gasPrice;
    if (maxFeePerGas !== null && maxFeePerGas !== undefined && balance < gasLimit * maxFeePerGas) {
      throw new Error(`Insufficient ETH for estimated gas: ${formatUnits(balance, 18)} ETH available.`);
    }
  }
  return call(...args, { gasLimit });
}

async function ensureAllowance(token, owner, spender, amount, symbol, setTxStatus) {
  const currentAllowance = await token.allowance(owner, spender);
  if (currentAllowance >= amount) return;

  setTxStatus({ kind: "pending", message: `Approve ${symbol}: confirm in MetaMask…` });
  await assertWalletCanSubmit(token.runner, owner);
  const approval = await submitWithGasEstimate(token, "approve", [spender, amount]);
  setTxStatus({
    kind: "pending",
    message: `Waiting for ${symbol} approval confirmation…`,
    hash: approval.hash,
  });
  const receipt = await approval.wait();
  if (!receipt || receipt.status !== 1) {
    throw new Error(`${symbol} approval did not succeed on Ganache.`);
  }

  const confirmedAllowance = await token.allowance(owner, spender);
  if (confirmedAllowance < amount) {
    throw new Error(`${symbol} approval was confirmed, but the pool allowance is still too low.`);
  }
}

function assertPoolSpender(spender, configuredPoolAddress) {
  if (spender?.toLowerCase() !== configuredPoolAddress?.toLowerCase()) {
    throw new Error("The token spender does not match the configured Liquidity Pool address.");
  }
}

async function assertWalletCanPayGas(signer, account) {
  const nativeBalance = await signer.provider.getBalance(account);
  if (nativeBalance === 0n) {
    throw new Error(
      "This wallet has 0 Ganache ETH and cannot pay gas. Use Get Test Tokens to receive local test ETH, then retry."
    );
  }
}

async function assertWalletCanSubmit(signer, account) {
  const walletProvider = signer?.provider;
  if (!walletProvider) throw new Error("MetaMask is not connected to a wallet provider.");

  const authorizedAccounts = await window.ethereum?.request({ method: "eth_accounts" });
  if (!authorizedAccounts?.some((address) => address.toLowerCase() === account.toLowerCase())) {
    throw new Error(
      `MetaMask has not authorized ${account} for this site. Connect that exact account in MetaMask before submitting a transaction.`
    );
  }

  const [network, pendingNonce, latestNonce] = await Promise.all([
    walletProvider.getNetwork(),
    walletProvider.getTransactionCount(account, "pending"),
    walletProvider.getTransactionCount(account, "latest"),
  ]);
  if (Number(network.chainId) !== CHAIN_ID) {
    throw new Error(`MetaMask is connected to chain ${network.chainId}; switch to Ganache chain ${CHAIN_ID}.`);
  }

  let nonceStatus = null;
  try {
    const response = await fetch(`/api/nonce-status?address=${encodeURIComponent(account)}`, { cache: "no-store" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      if (import.meta.env.DEV) throw new Error(result.error || "Could not verify pending transactions on Ganache.");
    } else {
      nonceStatus = await response.json();
    }
  } catch (error) {
    if (import.meta.env.DEV) throw error;
  }
  if (nonceStatus) {
    if (Number(nonceStatus.chainId) !== CHAIN_ID) {
      throw new Error(`The configured Ganache RPC is on chain ${nonceStatus.chainId}; expected chain ${CHAIN_ID}.`);
    }
    const [walletNetworkId, walletGenesis] = await Promise.all([
      walletProvider.send("net_version", []),
      walletProvider.getBlock(0),
    ]);
    if (
      String(walletNetworkId) !== String(nonceStatus.networkId) ||
      walletGenesis?.hash?.toLowerCase() !== nonceStatus.genesisHash?.toLowerCase()
    ) {
      throw new Error(
        `Network identity mismatch: MetaMask reports network ${walletNetworkId} and genesis ${walletGenesis?.hash || "unavailable"}; Ganache reports network ${nonceStatus.networkId} and genesis ${nonceStatus.genesisHash}. No transaction was sent.`
      );
    }
    if (nonceStatus.latestNonce !== latestNonce || nonceStatus.pendingNonce !== pendingNonce) {
      const txpoolIsEmpty = nonceStatus.txpoolAvailable &&
        nonceStatus.pendingTransactions.length === 0 &&
        nonceStatus.queuedTransactions.length === 0;
      throw new Error(
        `Wallet nonce mismatch: MetaMask latest/pending ${latestNonce}/${pendingNonce}, Ganache latest/pending ${nonceStatus.latestNonce}/${nonceStatus.pendingNonce}. Network identity matches this Ganache instance. ${txpoolIsEmpty ? "Its transaction pool is empty, so MetaMask is reporting a local or cached pending nonce." : "Ganache has pending or queued transactions; resolve those before retrying."} No transaction was sent. ${txpoolIsEmpty ? "Select Ganache Local before clearing activity and nonce data, then fully restart MetaMask and the browser and reconnect. If you already did that on Ganache Local, contact MetaMask Support; do not set a custom nonce." : "Wait for Ganache transactions to confirm before retrying."}`
      );
    }
    if (nonceStatus.pendingTransactions?.length) {
      const pending = nonceStatus.pendingTransactions.map(({ nonce, hash }) => `${nonce} (${hash})`).join(", ");
      throw new Error(`Ganache has unconfirmed transactions for this account at nonce ${pending}. Wait for confirmation before sending another transaction.`);
    }
    if (nonceStatus.queuedTransactions?.length) {
      const queuedNonces = nonceStatus.queuedTransactions.map(({ nonce, hash }) => `${nonce} (${hash})`).join(", ");
      throw new Error(
        `Ganache has queued transactions for this wallet at nonce ${queuedNonces}; latest/pending nonce is ${latestNonce}/${pendingNonce}. Resolve the queued transaction or nonce gap before sending another transaction.`
      );
    }
  }
  if (pendingNonce !== latestNonce) {
    throw new Error(
      `A previous transaction is still pending for this wallet (latest nonce ${latestNonce}, pending nonce ${pendingNonce}). Wait for it to confirm before sending another.`
    );
  }
  await assertWalletCanPayGas(signer, account);
}

function explainError(error) {
  const errorCode = error?.code ?? error?.info?.error?.code ?? error?.cause?.code;
  const raw = [
    error?.shortMessage,
    error?.reason,
    error?.info?.error?.message,
    error?.info?.error?.data?.message,
    error?.data?.message,
    error?.message,
    error?.cause?.shortMessage,
    error?.cause?.reason,
    error?.cause?.message,
  ].filter(Boolean).join(" ");
  const revertData = [error?.data, error?.info?.error?.data, error?.cause?.data]
    .find((value) => typeof value === "string" && value.startsWith("0x"));
  if (revertData?.startsWith("0x08c379a0")) {
    try {
      const reason = AbiCoder.defaultAbiCoder().decode(["string"], `0x${revertData.slice(10)}`)[0];
      if (reason && !raw.includes(reason)) return `Transaction reverted: ${reason}`;
    } catch {
      // Keep the provider's original reason when the revert payload is malformed.
    }
  }
  if (Number(errorCode) === 4001 || /user rejected|user denied/i.test(raw))
    return "You rejected the transaction in MetaMask.";
  if (
    String(errorCode) === "-32002" ||
    /request already pending|previous transaction is still being signed or submitted|already pending in metamask/i.test(raw)
  ) {
    return "MetaMask already has a request pending. Finish or close that MetaMask prompt before submitting another transaction.";
  }
  if (Number(errorCode) === 4100 || /requested account and\/or method has not been authorized/i.test(raw)) {
    return "MetaMask has not authorized this account for NEXSWAP. Open MetaMask → Permissions for this site, enable the selected account, then reconnect. No transaction was sent.";
  }
  if (/wallet nonce mismatch/i.test(raw)) return raw.slice(0, 520);
  if (/nonce too low|nonce too high|nonce mismatch|incorrect nonce|correct nonce|expected nonce|replacement transaction underpriced|already known/i.test(raw))
    return `No transaction was sent because the wallet nonce was rejected: ${raw.slice(0, 340)}`;
  if (/network identity mismatch/i.test(raw)) return raw.slice(0, 300);
  if (/insufficient funds|funds for gas|intrinsic transaction cost/i.test(raw)) return "Your wallet does not have enough Ganache ETH to cover the transaction fee.";
  if (/insufficient allowance/i.test(raw))
    return "The pool is not approved to use this token. Try again to approve it automatically.";
  if (/ERC20InsufficientBalance|transfer amount exceeds balance/i.test(raw))
    return "Your wallet does not have enough token balance.";
  if (/LiquidityPool: expired/i.test(raw)) return "The transaction expired. Please submit it again.";
  if (/LiquidityPool: slippage/i.test(raw))
    return "The price moved beyond the allowed slippage. Refresh the quote and try again.";
  if (/LiquidityPool: empty pool/i.test(raw))
    return "The pool has no liquidity for this trade direction.";
  if (/LiquidityPool: insufficient liquidity minted/i.test(raw))
    return "The liquidity amount is too small to receive LP tokens.";
  if (/LiquidityPool: insufficient amounts/i.test(raw))
    return "The withdrawal is too small to return both tokens. Increase the LP amount and retry.";
  if (/LiquidityPool: liquidity too small/i.test(raw))
    return "The initial deposit must exceed the minimum liquidity amount.";
  if (/estimate|gas required exceeds allowance|intrinsic gas too low|out of gas/i.test(raw))
    return `Gas estimation failed before submission: ${raw.slice(0, 260)}`;
  if (/network|chain/i.test(raw))
    return "Could not connect to Ganache. Check MetaMask and the RPC connection.";
  return (
    raw
      .replace(/^execution reverted:?\s*/i, "Transaction reverted: ")
      .split("; provider")[0]
      .slice(0, 210) || "Transaction failed. Check your network and balance, then try again."
  );
}

function TxStatus({ status, onDismiss }) {
  if (!status || status.kind === "idle") return null;
  const pending = status.kind === "pending";
  const success = status.kind === "success";
  return (
    <div className={`tx-status ${status.kind}`} role="status">
      <div className="tx-status-icon">
        {pending ? (
          <LoaderCircle className="spin" size={17} />
        ) : success ? (
          <Check size={17} />
        ) : (
          <CircleHelp size={17} />
        )}
      </div>
      <div className="tx-status-copy">
        <strong>
          {pending ? "Processing" : success ? "Transaction successful" : "Transaction failed"}
        </strong>
        <span>{status.message}</span>
        {status.hash && (
          <a
            href={`#tx-${status.hash}`}
            onClick={(event) => event.preventDefault()}
            title={status.hash}
          >
            Transaction: {shortAddress(status.hash)}
          </a>
        )}
      </div>
      <button className="icon-button quiet" onClick={onDismiss} aria-label="Dismiss notification">
        <span>×</span>
      </button>
    </div>
  );
}

function TokenBadge({ symbol, tone = "violet" }) {
  return (
    <span className={`token-badge ${tone}`}>
      <i>{symbol === "TKA" ? "A" : "B"}</i>
      {symbol}
    </span>
  );
}

export default function App() {
  const [page, setPage] = useState("dashboard");
  const [deployment, setDeployment] = useState(null);
  const [tokenDecimals, setTokenDecimals] = useState({ a: 18, b: 18, lp: 18 });
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState("");
  const walletDisconnectedRef = useRef(false);
  const [chainId, setChainId] = useState(null);
  const [walletNetworkVerified, setWalletNetworkVerified] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [snapshot, setSnapshot] = useState(null);
  const [busy, setBusy] = useState(false);
  const transactionLockRef = useRef(false);
  const walletRequestLockRef = useRef(false);
  const [txStatus, setTxStatus] = useState({ kind: "idle" });
  const [directionAtoB, setDirectionAtoB] = useState(true);
  const [swapAmount, setSwapAmount] = useState("");
  const [quote, setQuote] = useState(null);
  const [slippage, setSlippage] = useState("0.5");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [amountA, setAmountA] = useState("");
  const [amountB, setAmountB] = useState("");
  const [removeAmount, setRemoveAmount] = useState("");
  const [simAmount, setSimAmount] = useState("10");
  const [simDirectionAtoB, setSimDirectionAtoB] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const refreshRequestRef = useRef(0);

  const walletConnected = Boolean(account && signer);
  const correctNetwork = chainId === CHAIN_ID && (!walletConnected || walletNetworkVerified);
  const ready = Boolean(
    deployment?.pool?.address &&
      deployment.pool.abi?.length &&
      deployment.tokens?.tokenA?.address &&
      deployment.tokens.tokenA.abi?.length &&
      deployment.tokens?.tokenB?.address &&
      deployment.tokens.tokenB.abi?.length
  );
  const tokenA = useMemo(
    () =>
      ready && provider
        ? new Contract(deployment.tokens.tokenA.address, deployment.tokens.tokenA.abi, provider)
        : null,
    [deployment, provider, ready]
  );
  const tokenB = useMemo(
    () =>
      ready && provider
        ? new Contract(deployment.tokens.tokenB.address, deployment.tokens.tokenB.abi, provider)
        : null,
    [deployment, provider, ready]
  );
  const pool = useMemo(
    () =>
      ready && provider
        ? new Contract(deployment.pool.address, deployment.pool.abi, provider)
        : null,
    [deployment, provider, ready]
  );
  const fromToken = directionAtoB ? tokenA : tokenB;
  const inputSymbol = directionAtoB ? "TKA" : "TKB";
  const outputSymbol = directionAtoB ? "TKB" : "TKA";
  const inputBalance = directionAtoB ? snapshot?.balanceA : snapshot?.balanceB;
  const outputBalance = directionAtoB ? snapshot?.balanceB : snapshot?.balanceA;
  const inputDecimals = directionAtoB ? tokenDecimals.a : tokenDecimals.b;
  const outputDecimals = directionAtoB ? tokenDecimals.b : tokenDecimals.a;

  useEffect(() => {
    let active = true;
    fetch("/deployment.json", { cache: "no-store" })
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error("Could not load deployment.json"))
      )
      .then(async (config) => {
        if (!active) return;
        setDeployment(config);
        const readProvider = new JsonRpcProvider(config.rpcUrl || RPC_URL, CHAIN_ID);
        setProvider(readProvider);
        try {
          const net = await readProvider.getNetwork();
          if (Number(net.chainId) !== CHAIN_ID || Number(config.chainId) !== CHAIN_ID) {
            throw new Error(`Chain mismatch: RPC ${net.chainId}, config ${config.chainId}.`);
          }
          const networkStatusResponse = await fetch("/api/network-status", { cache: "no-store" });
          if (!networkStatusResponse.ok) {
            const status = await networkStatusResponse.json().catch(() => ({}));
            if (import.meta.env.DEV) throw new Error(status.error || "Could not verify Ganache network identity.");
          } else {
            const networkStatus = await networkStatusResponse.json();
            if (Number(networkStatus.chainId) !== Number(net.chainId)) {
              throw new Error(`Ganache RPC chain ID ${networkStatus.chainId} does not match deployment chain ID ${net.chainId}.`);
            }
          }
          const [tokenACode, tokenBCode, poolCode] = await Promise.all([
            readProvider.getCode(config.tokens?.tokenA?.address),
            readProvider.getCode(config.tokens?.tokenB?.address),
            readProvider.getCode(config.pool?.address),
          ]);
          if ([tokenACode, tokenBCode, poolCode].some((code) => code === "0x")) {
            throw new Error("One or more configured contract addresses have no deployed code.");
          }
          const deployedPool = new Contract(config.pool.address, config.pool.abi, readProvider);
          const deployedA = new Contract(config.tokens.tokenA.address, config.tokens.tokenA.abi, readProvider);
          const deployedB = new Contract(config.tokens.tokenB.address, config.tokens.tokenB.abi, readProvider);
          const [poolTokenA, poolTokenB, symbolA, symbolB, decimalsA, decimalsB, decimalsLP] = await Promise.all([
            deployedPool.tokenA(),
            deployedPool.tokenB(),
            deployedA.symbol(),
            deployedB.symbol(),
            deployedA.decimals(),
            deployedB.decimals(),
            deployedPool.decimals(),
          ]);
          if (
            poolTokenA.toLowerCase() !== config.tokens.tokenA.address.toLowerCase() ||
            poolTokenB.toLowerCase() !== config.tokens.tokenB.address.toLowerCase()
          ) {
            throw new Error("Pool token addresses do not match deployment.json.");
          }
          if (symbolA !== "TKA" || symbolB !== "TKB") {
            throw new Error(`Token ABI/address mismatch: expected TKA/TKB, found ${symbolA}/${symbolB}.`);
          }
          const actualDecimals = {
            a: Number(decimalsA),
            b: Number(decimalsB),
            lp: Number(decimalsLP),
          };
          if (
            actualDecimals.a !== Number(config.tokens.tokenA.decimals) ||
            actualDecimals.b !== Number(config.tokens.tokenB.decimals) ||
            actualDecimals.a !== actualDecimals.b ||
            actualDecimals.a < 0 || actualDecimals.a > 80 ||
            actualDecimals.b < 0 || actualDecimals.b > 80 ||
            actualDecimals.lp < 0 || actualDecimals.lp > 80
          ) {
            throw new Error(
              `Token decimal metadata does not match the contracts (TKA ${actualDecimals.a}, TKB ${actualDecimals.b}, NLP ${actualDecimals.lp}).`
            );
          }
          if (active) {
            setTokenDecimals(actualDecimals);
            setChainId(Number(net.chainId));
          }
        } catch (error) {
          if (active)
            setConnectionError(
              `Could not verify Ganache or the contracts: ${error?.shortMessage || error?.message || "unknown RPC/ABI error"}`
            );
        }
      })
      .catch(() =>
        setConnectionError("Deployment configuration not found. Start Ganache and deploy the contracts.")
      );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!window.ethereum) return undefined;
    let active = true;
    const syncAccounts = async (accounts) => {
      const nextAccount = accounts?.[0] || "";
      if (!active) return;
      if (walletDisconnectedRef.current && nextAccount) return;
      setSnapshot((current) => current ? {
        ...current,
        balanceA: null,
        balanceB: null,
        lpBalance: null,
        nativeBalance: null,
        ownershipBps: null,
        positionA: null,
        positionB: null,
      } : current);
      setRemoveAmount("");
      setAccount(nextAccount);
      if (nextAccount) {
        setWalletNetworkVerified(false);
        const nextProvider = new BrowserProvider(window.ethereum);
        setSigner(await nextProvider.getSigner(nextAccount));
      } else {
        setSigner(null);
        setWalletNetworkVerified(false);
      }
      setRefreshTick((tick) => tick + 1);
    };
    const initializeWallet = async () => {
      try {
        walletDisconnectedRef.current = sessionStorage.getItem("nexswap-wallet-disconnected") === "true";
        const [accounts, hexChainId] = await Promise.all([
          window.ethereum.request({ method: "eth_accounts" }),
          window.ethereum.request({ method: "eth_chainId" }),
        ]);
        if (active && hexChainId) setChainId(Number(BigInt(hexChainId)));
        if (accounts?.length && !walletDisconnectedRef.current) await syncAccounts(accounts);
      } catch {
        // A locked or unavailable wallet stays disconnected until the user connects it.
      }
    };
    const onAccountsChanged = async (accounts) => {
      await syncAccounts(accounts);
    };
    const onChainChanged = async (hexChainId) => {
      setChainId(Number(BigInt(hexChainId)));
      setWalletNetworkVerified(false);
      try {
        const accounts = await window.ethereum.request({ method: "eth_accounts" });
        await syncAccounts(accounts);
      } catch {
        if (active) {
          setSigner(null);
          setRefreshTick((tick) => tick + 1);
        }
      }
    };
    window.ethereum.on?.("accountsChanged", onAccountsChanged);
    window.ethereum.on?.("chainChanged", onChainChanged);
    initializeWallet();
    return () => {
      active = false;
      window.ethereum.removeListener?.("accountsChanged", onAccountsChanged);
      window.ethereum.removeListener?.("chainChanged", onChainChanged);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!walletConnected || !deployment || !provider || !signer?.provider) {
      setWalletNetworkVerified(false);
      return undefined;
    }

    const verifyWalletNetwork = async () => {
      try {
        const walletProvider = signer.provider;
        const network = await walletProvider.getNetwork();
        if (Number(network.chainId) !== Number(deployment.chainId) || Number(network.chainId) !== CHAIN_ID) {
          throw new Error(`MetaMask is on chain ${network.chainId}; this deployment requires chain ${CHAIN_ID}.`);
        }
        const networkStatusResponse = await fetch("/api/network-status", { cache: "no-store" });
        if (!networkStatusResponse.ok) {
          const status = await networkStatusResponse.json().catch(() => ({}));
          if (import.meta.env.DEV) throw new Error(status.error || "Could not verify Ganache network identity.");
        } else {
          const localNetworkStatus = await networkStatusResponse.json();
          const [walletNetworkId, walletGenesis] = await Promise.all([
            walletProvider.send("net_version", []),
            walletProvider.getBlock(0),
          ]);
          if (
            Number(localNetworkStatus.chainId) !== Number(network.chainId) ||
            String(localNetworkStatus.networkId) !== String(walletNetworkId) ||
            walletGenesis?.hash?.toLowerCase() !== localNetworkStatus.genesisHash?.toLowerCase()
          ) {
            throw new Error(
              `MetaMask and Ganache are different network instances. MetaMask network/genesis: ${walletNetworkId}/${walletGenesis?.hash || "unavailable"}; Ganache: ${localNetworkStatus.networkId}/${localNetworkStatus.genesisHash}. Set Ganache Local to ${RPC_URL} with chain ID ${CHAIN_ID}.`
            );
          }
        }
        const addresses = [
          deployment.tokens.tokenA.address,
          deployment.tokens.tokenB.address,
          deployment.pool.address,
        ];
        const [walletCodes, configuredCodes] = await Promise.all([
          Promise.all(addresses.map((address) => walletProvider.getCode(address))),
          Promise.all(addresses.map((address) => provider.getCode(address))),
        ]);
        if (walletCodes.some((code) => code === "0x")) {
          throw new Error(`MetaMask's RPC has no NEXSWAP contracts. Edit Ganache Local in MetaMask to RPC ${RPC_URL} with Chain ID ${CHAIN_ID}.`);
        }
        if (walletCodes.some((code, index) => code.toLowerCase() !== configuredCodes[index].toLowerCase())) {
          throw new Error(`MetaMask is on a different Ganache blockchain. Set Ganache Local to RPC ${RPC_URL} and Chain ID ${CHAIN_ID}.`);
        }
        const walletA = new Contract(addresses[0], deployment.tokens.tokenA.abi, walletProvider);
        const walletB = new Contract(addresses[1], deployment.tokens.tokenB.abi, walletProvider);
        const walletPool = new Contract(addresses[2], deployment.pool.abi, walletProvider);
        const [symbolA, symbolB, decimalsA, decimalsB, poolTokenA, poolTokenB] = await Promise.all([
          walletA.symbol(),
          walletB.symbol(),
          walletA.decimals(),
          walletB.decimals(),
          walletPool.tokenA(),
          walletPool.tokenB(),
        ]);
        if (
          symbolA !== "TKA" ||
          symbolB !== "TKB" ||
          Number(decimalsA) !== tokenDecimals.a ||
          Number(decimalsB) !== tokenDecimals.b
        ) {
          throw new Error(
            `MetaMask ABI/token metadata mismatch: ${symbolA}/${decimalsA} and ${symbolB}/${decimalsB}.`
          );
        }
        if (
          poolTokenA.toLowerCase() !== addresses[0].toLowerCase() ||
          poolTokenB.toLowerCase() !== addresses[1].toLowerCase()
        ) {
          throw new Error("The LiquidityPool on MetaMask's RPC is configured with different tokens.");
        }
        const [walletBalanceA, walletBalanceB, configuredBalanceA, configuredBalanceB] = await Promise.all([
          walletA.balanceOf(account),
          walletB.balanceOf(account),
          tokenA.balanceOf(account),
          tokenB.balanceOf(account),
        ]);
        if (walletBalanceA !== configuredBalanceA || walletBalanceB !== configuredBalanceB) {
          throw new Error("MetaMask and deployment.json point to different Ganache state; wallet token balances do not match.");
        }
        if (active) {
          setWalletNetworkVerified(true);
          setConnectionError("");
          setRefreshTick((tick) => tick + 1);
        }
      } catch (error) {
        if (active) {
          setWalletNetworkVerified(false);
          setConnectionError(error?.shortMessage || error?.message || "Could not verify MetaMask's Ganache RPC.");
        }
      }
    };

    verifyWalletNetwork();
    return () => {
      active = false;
    };
  }, [walletConnected, signer, deployment, provider, tokenDecimals]);

  const refreshData = useCallback(async () => {
    if (!pool || !tokenA || !tokenB) return;
    const refreshRequest = ++refreshRequestRef.current;
    try {
      const [[reserveA, reserveB], totalSupply, blockNumber] = await Promise.all([
        pool.getReserves(),
        pool.totalSupply(),
        provider.getBlockNumber(),
      ]);
      let balanceA = null,
        balanceB = null,
        lpBalance = null,
        nativeBalance = null;
      if (account && signer && walletNetworkVerified) {
        const balanceProvider = signer.provider || provider;
        const walletTokenA = tokenA.connect(balanceProvider);
        const walletTokenB = tokenB.connect(balanceProvider);
        const walletPool = pool.connect(balanceProvider);
        [balanceA, balanceB, lpBalance, nativeBalance] = await Promise.all([
          walletTokenA.balanceOf(account),
          walletTokenB.balanceOf(account),
          walletPool.balanceOf(account),
          balanceProvider.getBalance(account),
        ]);
      }
      const fromBlock = deployment.deploymentBlock || 0;
      const [swaps, deposits, withdrawals] = await Promise.all([
        pool.queryFilter(pool.filters.Swap(), deployment.deploymentBlock || 0, blockNumber),
        pool.queryFilter(
          pool.filters.LiquidityAdded(),
          fromBlock,
          blockNumber
        ),
        pool.queryFilter(
          pool.filters.LiquidityRemoved(),
          fromBlock,
          blockNumber
        ),
      ]);
      const allEvents = [
        ...swaps.map((event) => ({ event, action: "Swap" })),
        ...deposits.map((event) => ({ event, action: "LiquidityAdded" })),
        ...withdrawals.map((event) => ({ event, action: "LiquidityRemoved" })),
      ].sort((left, right) => {
        const blockOrder = left.event.blockNumber - right.event.blockNumber;
        return blockOrder || (left.event.index ?? left.event.logIndex ?? 0) - (right.event.index ?? right.event.logIndex ?? 0);
      });
      const txHashes = [...new Set(allEvents.map(({ event }) => event.transactionHash))];
      const receipts = await Promise.all(txHashes.map((hash) => provider.getTransactionReceipt(hash)));
      const blocksByNumber = new Map();
      await Promise.all(
        [...new Set(allEvents.map(({ event }) => event.blockNumber))].map(async (number) => {
          blocksByNumber.set(number, await provider.getBlock(number));
        })
      );
      const receiptsByHash = new Map(txHashes.map((hash, index) => [hash, receipts[index]]));
      const transactions = allEvents
        .map(({ event, action }) => {
          const args = event.args;
          const tokenAAddress = deployment.tokens.tokenA.address.toLowerCase();
          let actor = args.sender || args.provider || args.to || "";
          let description = "";
          let label = "";
          let tone = "";
          if (action === "Swap") {
            const inputSymbol = args.tokenIn.toLowerCase() === tokenAAddress ? "TKA" : "TKB";
            const outputSymbol = inputSymbol === "TKA" ? "TKB" : "TKA";
            const inputTokenDecimals = inputSymbol === "TKA" ? tokenDecimals.a : tokenDecimals.b;
            const outputTokenDecimals = outputSymbol === "TKA" ? tokenDecimals.a : tokenDecimals.b;
            description = `${fmt(args.amountIn, 4, inputTokenDecimals)} ${inputSymbol} → ${fmt(args.amountOut, 4, outputTokenDecimals)} ${outputSymbol}`;
            label = "Swap";
            tone = "swap";
          } else if (action === "LiquidityAdded") {
            description = `${fmt(args.amountA, 4, tokenDecimals.a)} TKA · ${fmt(args.amountB, 4, tokenDecimals.b)} TKB · +${fmt(args.liquidity, 4, tokenDecimals.lp)} NLP`;
            label = "Add liquidity";
            tone = "added";
          } else if (action === "LiquidityRemoved") {
            description = `${fmt(args.amountA, 4, tokenDecimals.a)} TKA · ${fmt(args.amountB, 4, tokenDecimals.b)} TKB · −${fmt(args.liquidity, 4, tokenDecimals.lp)} NLP`;
            label = "Remove liquidity";
            tone = "removed";
          }
          const receipt = receiptsByHash.get(event.transactionHash);
          const block = blocksByNumber.get(event.blockNumber);
          return {
            action,
            label,
            tone,
            actor,
            description,
            block: event.blockNumber,
            hash: event.transactionHash,
            index: event.index ?? event.logIndex ?? 0,
            timestamp: block?.timestamp ? Number(block.timestamp) * 1000 : null,
            status: Number(receipt?.status ?? 1),
            gasUsed: receipt?.gasUsed?.toString() || "",
            gasPriceWei: receipt?.gasPrice?.toString() || "",
            args,
          };
        })
        .reverse();
      if (refreshRequest !== refreshRequestRef.current) return;
      setSnapshot({
        reserveA,
        reserveB,
        totalSupply,
        balanceA,
        balanceB,
        lpBalance,
        nativeBalance,
        ownershipBps:
          account && lpBalance !== null
            ? totalSupply > 0n
              ? (lpBalance * 10_000n) / totalSupply
              : 0n
            : null,
        positionA: account && lpBalance !== null && totalSupply > 0n ? (lpBalance * reserveA) / totalSupply : null,
        positionB: account && lpBalance !== null && totalSupply > 0n ? (lpBalance * reserveB) / totalSupply : null,
        priceBPerA: reserveA > 0n ? (reserveB * 10n ** 18n) / reserveA : 0n,
        transactions,
        blockNumber,
      });
      if (!account || walletNetworkVerified) setConnectionError("");
    } catch (error) {
      if (refreshRequest !== refreshRequestRef.current) return;
      const detail = error?.shortMessage || error?.message;
      setConnectionError(
        `Could not read data from Ganache. Check the node and contract addresses in deployment.json.${detail ? ` ${detail}` : ""}`
      );
    }
  }, [pool, tokenA, tokenB, provider, signer, account, deployment, tokenDecimals, walletNetworkVerified]);

  useEffect(() => {
    refreshData();
    if (!pool) return undefined;
    const timer = setInterval(refreshData, 12000);
    const onSwap = () => refreshData();
    const onLiquidity = () => refreshData();
    const onTokenTransfer = (from, to) => {
      const wallet = account.toLowerCase();
      if (wallet && (from.toLowerCase() === wallet || to.toLowerCase() === wallet)) refreshData();
    };
    pool.on("Swap", onSwap);
    pool.on("LiquidityAdded", onLiquidity);
    pool.on("LiquidityRemoved", onLiquidity);
    pool.on("Transfer", onTokenTransfer);
    tokenA?.on("Transfer", onTokenTransfer);
    tokenB?.on("Transfer", onTokenTransfer);
    return () => {
      clearInterval(timer);
      pool.off("Swap", onSwap);
      pool.off("LiquidityAdded", onLiquidity);
      pool.off("LiquidityRemoved", onLiquidity);
      pool.off("Transfer", onTokenTransfer);
      tokenA?.off("Transfer", onTokenTransfer);
      tokenB?.off("Transfer", onTokenTransfer);
    };
  }, [refreshData, pool, tokenA, tokenB, account, refreshTick]);

  useEffect(() => {
    let active = true;
    async function updateQuote() {
      if (!pool || !swapAmount) {
        setQuote(null);
        return;
      }
      try {
        const amountIn = parseTokenAmount(swapAmount, inputDecimals);
        const [amountOut, impactBps] = await Promise.all([
          pool.getAmountOut(amountIn, directionAtoB),
          pool.getPriceImpact(amountIn, directionAtoB),
        ]);
        if (active) setQuote({ amountOut, impactBps });
      } catch {
        if (active) setQuote(null);
      }
    }
    updateQuote();
    return () => {
      active = false;
    };
  }, [pool, swapAmount, directionAtoB, inputDecimals, snapshot?.reserveA, snapshot?.reserveB]);

  const switchToGanache = async () => {
    const target = `0x${CHAIN_ID.toString(16)}`;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: target }],
      });
    } catch (error) {
      if (error?.code !== 4902) throw error;
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: target,
            chainName: "Ganache Local",
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [deployment?.rpcUrl || RPC_URL],
          },
        ],
      });
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: target }],
      });
    }
  };

  const connectWallet = async () => {
    if (walletRequestLockRef.current) return;
    walletRequestLockRef.current = true;
    setConnectionError("");
    setWalletNetworkVerified(false);
    walletDisconnectedRef.current = false;
    sessionStorage.removeItem("nexswap-wallet-disconnected");
    if (!window.ethereum) {
      setConnectionError("MetaMask was not found. Install MetaMask and reload the page.");
      walletRequestLockRef.current = false;
      return;
    }
    try {
      const requestedAccounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      const requestedAccount = requestedAccounts?.[0];
      if (!requestedAccount) throw new Error("MetaMask did not authorize an account for NEXSWAP.");
      await switchToGanache();
      const authorizedAccounts = await window.ethereum.request({ method: "eth_accounts" });
      const authorizedAccount = authorizedAccounts?.find(
        (address) => address.toLowerCase() === requestedAccount.toLowerCase()
      );
      if (!authorizedAccount) {
        throw new Error(
          `MetaMask returned ${requestedAccount} during connection, but that account is not authorized after switching to Ganache. Open this site's Permissions and enable the selected account.`
        );
      }
      const nextProvider = new BrowserProvider(window.ethereum);
      const nextSigner = await nextProvider.getSigner(authorizedAccount);
      const signerAddress = await nextSigner.getAddress();
      if (signerAddress.toLowerCase() !== authorizedAccount.toLowerCase()) {
        throw new Error("MetaMask returned a signer for a different account than the one you authorized.");
      }
      setSigner(nextSigner);
      setAccount(authorizedAccount);
      setChainId(Number((await nextProvider.getNetwork()).chainId));
      setRefreshTick((tick) => tick + 1);
    } catch (error) {
      setConnectionError(explainError(error));
    } finally {
      walletRequestLockRef.current = false;
    }
  };

  const disconnectWallet = async () => {
    walletDisconnectedRef.current = true;
    sessionStorage.setItem("nexswap-wallet-disconnected", "true");
    try {
      await window.ethereum?.request({
        method: "wallet_revokePermissions",
        params: [{ eth_accounts: {} }],
      });
    } catch {
      // Older wallet versions may not support revoking site permissions.
    }
    setAccount("");
    setSigner(null);
    setWalletNetworkVerified(false);
    setTxStatus({ kind: "idle" });
    setConnectionError("");
    setRefreshTick((tick) => tick + 1);
  };

  const requestTestTokens = async () => {
    if (!walletConnected || !correctNetwork || !ready || transactionLockRef.current) return;
    transactionLockRef.current = true;
    setBusy(true);
    setConnectionError("");
    setTxStatus({ kind: "pending", message: "Sending 10,000 TKA and 10,000 TKB on Ganache…" });
    try {
      const response = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: account }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request test tokens.");
      setTxStatus({
        kind: "success",
        message: result.native?.funded
          ? `Received 10,000 TKA, 10,000 TKB, and ${result.native.amount} local ETH for gas.`
          : "Received 10,000 TKA and 10,000 TKB on Ganache.",
        hash: result.tokenB?.hash || result.tokenA?.hash || result.native?.hash,
      });
      await refreshData();
      setRefreshTick((tick) => tick + 1);
    } catch (error) {
      setTxStatus({ kind: "failed", message: explainError(error) });
    } finally {
      transactionLockRef.current = false;
      setBusy(false);
    }
  };

  const performSwap = async () => {
    if (!walletConnected || !correctNetwork || !pool || !signer || !fromToken || !quote || transactionLockRef.current) return;
    let amountIn;
    try {
      amountIn = parseTokenAmount(swapAmount, inputDecimals);
      if (inputBalance !== null && inputBalance !== undefined && amountIn > inputBalance) {
        throw new Error(`Insufficient ${inputSymbol} balance in your wallet.`);
      }
    } catch (error) {
      setConnectionError(error.message);
      return;
    }
    const writeToken = new Contract(fromToken.target, fromToken.interface, signer);
    const writePool = pool.connect(signer);
    transactionLockRef.current = true;
    setBusy(true);
    setTxStatus({ kind: "pending", message: "Checking token approval…" });
    try {
      await assertWalletCanSubmit(signer, account);
      const spender = await writePool.getAddress();
      assertPoolSpender(spender, deployment.pool.address);
      await ensureAllowance(writeToken, account, spender, amountIn, inputSymbol, setTxStatus);
      const latestQuote = await pool.getAmountOut(amountIn, directionAtoB);
      const slippageBps = parseSlippageBps(slippage);
      const amountOutMin = (latestQuote * (10_000n - slippageBps)) / 10_000n;
      const deadline = Math.floor(Date.now() / 1000) + DEADLINE_SECONDS;
      await assertWalletCanSubmit(signer, account);
      setTxStatus({ kind: "pending", message: "Swap: confirm the transaction in MetaMask…" });
      const tx = directionAtoB
        ? await submitWithGasEstimate(writePool, "swapAforB", [amountIn, amountOutMin, account, deadline])
        : await submitWithGasEstimate(writePool, "swapBforA", [amountIn, amountOutMin, account, deadline]);
      setTxStatus({
        kind: "pending",
        message: "Waiting for Ganache to confirm the swap…",
        hash: tx.hash,
      });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) throw new Error(`Swap transaction ${tx.hash} did not succeed on Ganache.`);
      setTxStatus({ kind: "success", message: "The swap has been recorded on the blockchain.", hash: tx.hash });
      setSwapAmount("");
      await refreshData();
      setRefreshTick((tick) => tick + 1);
    } catch (error) {
      setTxStatus({
        kind: "failed",
        message: explainError(error),
        hash: error?.transactionHash || "",
      });
    } finally {
      transactionLockRef.current = false;
      setBusy(false);
    }
  };

  const approveAndAddLiquidity = async () => {
    if (!walletConnected || !correctNetwork || !pool || !signer || transactionLockRef.current) return;
    let desiredA, desiredB, contribution;
    try {
      desiredA = parseTokenAmount(amountA, tokenDecimals.a);
      desiredB = parseTokenAmount(amountB, tokenDecimals.b);
      contribution = quoteLiquidity(
        desiredA,
        desiredB,
        snapshot?.reserveA || 0n,
        snapshot?.reserveB || 0n,
        snapshot?.totalSupply || 0n
      );
      if (!contribution.lp) throw new Error("The deposit is too small to receive LP tokens.");
      if (snapshot?.balanceA !== null && snapshot?.balanceA !== undefined && contribution.amountA > snapshot.balanceA)
        throw new Error("Not enough TKA for the deposit at the pool ratio.");
      if (snapshot?.balanceB !== null && snapshot?.balanceB !== undefined && contribution.amountB > snapshot.balanceB)
        throw new Error("Not enough TKB for the deposit at the pool ratio.");
    } catch (error) {
      setConnectionError(error.message);
      return;
    }
    const writeA = new Contract(tokenA.target, tokenA.interface, signer);
    const writeB = new Contract(tokenB.target, tokenB.interface, signer);
    const writePool = pool.connect(signer);
    transactionLockRef.current = true;
    setBusy(true);
    setConnectionError("");
    setTxStatus({ kind: "pending", message: "Checking token approval…" });
    try {
      await assertWalletCanSubmit(signer, account);
      const spender = await writePool.getAddress();
      assertPoolSpender(spender, deployment.pool.address);
      for (const [symbol, token, desired] of [
        ["TKA", writeA, contribution.amountA],
        ["TKB", writeB, contribution.amountB],
      ]) {
        await ensureAllowance(token, account, spender, desired, symbol, setTxStatus);
      }
      const slippageBps = parseSlippageBps(slippage);
      const amountAMin = (contribution.amountA * (10_000n - slippageBps)) / 10_000n;
      const amountBMin = (contribution.amountB * (10_000n - slippageBps)) / 10_000n;
      const deadline = Math.floor(Date.now() / 1000) + DEADLINE_SECONDS;
      await assertWalletCanSubmit(signer, account);
      setTxStatus({ kind: "pending", message: "Add liquidity: confirm in MetaMask…" });
      const tx = await submitWithGasEstimate(writePool, "addLiquidity", [
        desiredA,
        desiredB,
        amountAMin,
        amountBMin,
        account,
        deadline,
      ]);
      setTxStatus({ kind: "pending", message: "Waiting for Ganache confirmation…", hash: tx.hash });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) throw new Error(`Add liquidity transaction ${tx.hash} did not succeed on Ganache.`);
      setTxStatus({
        kind: "success",
        message: "Liquidity added and LP tokens issued.",
        hash: tx.hash,
      });
      setAmountA("");
      setAmountB("");
      await refreshData();
      setRefreshTick((tick) => tick + 1);
    } catch (error) {
      setTxStatus({
        kind: "failed",
        message: explainError(error),
        hash: error?.transactionHash || "",
      });
    } finally {
      transactionLockRef.current = false;
      setBusy(false);
    }
  };

  const removeLiquidity = async () => {
    if (!walletConnected || !correctNetwork || !pool || !signer || transactionLockRef.current) return;
    let liquidity;
    try {
      if (removeValidationError) throw new Error(removeValidationError);
      liquidity = parseTokenAmount(removeAmount, tokenDecimals.lp);
      if (snapshot?.lpBalance !== null && snapshot?.lpBalance !== undefined && liquidity > snapshot.lpBalance)
        throw new Error("The requested LP Token withdrawal exceeds your wallet’s balance.");
    } catch (error) {
      setConnectionError(error.message);
      return;
    }
    if (!snapshot) return;
    const writePool = pool.connect(signer);
    const estimatedA = snapshot.totalSupply
      ? (liquidity * snapshot.reserveA) / snapshot.totalSupply
      : 0n;
    const estimatedB = snapshot.totalSupply
      ? (liquidity * snapshot.reserveB) / snapshot.totalSupply
      : 0n;
    transactionLockRef.current = true;
    setBusy(true);
    setConnectionError("");
    setTxStatus({ kind: "pending", message: "Remove liquidity: confirm in MetaMask…" });
    try {
      const slippageBps = parseSlippageBps(slippage);
      const deadline = Math.floor(Date.now() / 1000) + DEADLINE_SECONDS;
      await assertWalletCanSubmit(signer, account);
      const tx = await submitWithGasEstimate(writePool, "removeLiquidity", [
        liquidity,
        (estimatedA * (10_000n - slippageBps)) / 10_000n,
        (estimatedB * (10_000n - slippageBps)) / 10_000n,
        account,
        deadline,
      ]);
      setTxStatus({ kind: "pending", message: "Waiting for Ganache confirmation…", hash: tx.hash });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) throw new Error(`Remove liquidity transaction ${tx.hash} did not succeed on Ganache.`);
      setTxStatus({
        kind: "success",
        message: "LP tokens were burned and the assets were returned to your wallet.",
        hash: tx.hash,
      });
      setRemoveAmount("");
      await refreshData();
      setRefreshTick((tick) => tick + 1);
    } catch (error) {
      setTxStatus({
        kind: "failed",
        message: explainError(error),
        hash: error?.transactionHash || "",
      });
    } finally {
      transactionLockRef.current = false;
      setBusy(false);
    }
  };

  const changeDepositA = (value) => {
    setAmountA(value);
    if (!value.trim()) {
      setAmountB("");
      return;
    }
    if (snapshot?.reserveA > 0n && snapshot?.reserveB > 0n) {
      try {
        const amount = parseTokenAmount(value, tokenDecimals.a);
        setAmountB(formatTokenInput((amount * snapshot.reserveB) / snapshot.reserveA, tokenDecimals.b));
      } catch {
        /* Keep the field editable while the user types. */
      }
    }
  };
  const changeDepositB = (value) => {
    setAmountB(value);
    if (!value.trim()) {
      setAmountA("");
      return;
    }
    if (snapshot?.reserveA > 0n && snapshot?.reserveB > 0n) {
      try {
        const amount = parseTokenAmount(value, tokenDecimals.b);
        setAmountA(formatTokenInput((amount * snapshot.reserveA) / snapshot.reserveB, tokenDecimals.a));
      } catch {
        /* Keep the field editable while the user types. */
      }
    }
  };

  const setMaxDepositA = () => {
    if (!snapshot?.balanceA) return;
    let maximum = snapshot.balanceA;
    if (snapshot.reserveA > 0n && snapshot.reserveB > 0n && snapshot.balanceB !== null) {
      const supportedByB = (snapshot.balanceB * snapshot.reserveA) / snapshot.reserveB;
      if (supportedByB < maximum) maximum = supportedByB;
    }
    changeDepositA(formatTokenInput(maximum, tokenDecimals.a));
  };

  const setMaxDepositB = () => {
    if (!snapshot?.balanceB) return;
    let maximum = snapshot.balanceB;
    if (snapshot.reserveA > 0n && snapshot.reserveB > 0n && snapshot.balanceA !== null) {
      const supportedByA = (snapshot.balanceA * snapshot.reserveB) / snapshot.reserveA;
      if (supportedByA < maximum) maximum = supportedByA;
    }
    changeDepositB(formatTokenInput(maximum, tokenDecimals.b));
  };

  const setRemovePercent = (percent) => {
    if (!snapshot?.lpBalance) return;
    setRemoveAmount(formatTokenInput(amountAtPercent(snapshot.lpBalance, percent), tokenDecimals.lp));
  };

  const liquidityQuote = useMemo(() => {
    try {
      if (!amountA || !amountB) return { amountA: 0n, amountB: 0n, lp: 0n };
      return quoteLiquidity(
        parseTokenAmount(amountA, tokenDecimals.a),
        parseTokenAmount(amountB, tokenDecimals.b),
        snapshot?.reserveA || 0n,
        snapshot?.reserveB || 0n,
        snapshot?.totalSupply || 0n
      );
    } catch {
      return { amountA: 0n, amountB: 0n, lp: 0n };
    }
  }, [amountA, amountB, tokenDecimals, snapshot?.reserveA, snapshot?.reserveB, snapshot?.totalSupply]);

  const removePreview = useMemo(() => {
    try {
      if (!removeAmount || !snapshot?.totalSupply) return { liquidity: 0n, amountA: 0n, amountB: 0n };
      const liquidity = parseTokenAmount(removeAmount, tokenDecimals.lp);
      return {
        liquidity,
        amountA: (liquidity * snapshot.reserveA) / snapshot.totalSupply,
        amountB: (liquidity * snapshot.reserveB) / snapshot.totalSupply,
      };
    } catch {
      return { liquidity: 0n, amountA: 0n, amountB: 0n };
    }
  }, [removeAmount, tokenDecimals.lp, snapshot?.reserveA, snapshot?.reserveB, snapshot?.totalSupply]);

  const removeValidationError = useMemo(() => {
    if (!removeAmount.trim()) return "";
    if (!snapshot) return "Live pool data is not available yet.";
    if (snapshot.lpBalance === null || snapshot.lpBalance === undefined) {
      return "Connect the wallet to read its LP Token balance.";
    }
    try {
      const liquidity = parseTokenAmount(removeAmount, tokenDecimals.lp);
      if (liquidity > snapshot.lpBalance) return "Amount exceeds the LP Tokens held by this wallet.";
      if (!snapshot.totalSupply || !snapshot.reserveA || !snapshot.reserveB) {
        return "The pool has no LP supply or reserves to redeem.";
      }
      const amountA = (liquidity * snapshot.reserveA) / snapshot.totalSupply;
      const amountB = (liquidity * snapshot.reserveB) / snapshot.totalSupply;
      if (amountA === 0n || amountB === 0n) return "This LP Token amount is too small to return both tokens.";
      return "";
    } catch (error) {
      return error?.message || "Enter a valid LP Token amount.";
    }
  }, [removeAmount, tokenDecimals.lp, snapshot?.lpBalance, snapshot?.totalSupply, snapshot?.reserveA, snapshot?.reserveB]);

  const openSwapFromSimulator = (amount, aToB) => {
    setDirectionAtoB(aToB);
    setSwapAmount(amount);
    setPage("swap");
  };

  const walletLabel = account ? shortAddress(account) : "Connect Wallet";
  const networkLabel =
    chainId === null
      ? "Ganache Local"
      : chainId === CHAIN_ID
      ? walletConnected && !walletNetworkVerified
        ? "Ganache RPC mismatch"
        : "Ganache Local · 1337"
      : `Wrong network · ${chainId}`;
  const swapMinimumReceived = (() => {
    try {
      const bps = parseSlippageBps(slippage);
      return quote ? (quote.amountOut * (10_000n - bps)) / 10_000n : null;
    } catch {
      return null;
    }
  })();
  const swapFeeEstimate = (() => {
    try {
      return swapAmount ? (parseTokenAmount(swapAmount, inputDecimals) * 3n) / 1000n : null;
    } catch {
      return null;
    }
  })();
  const swapBalanceInsufficient = Boolean(
    walletConnected && inputBalance !== null && inputBalance !== undefined && swapAmount && (() => {
      try { return parseTokenAmount(swapAmount, inputDecimals) > inputBalance; } catch { return false; }
    })()
  );
  const swapBalanceLoading = Boolean(walletConnected && inputBalance == null);

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />
      <header className="topbar">
        <a className="brand" href="#top" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">
            <span>N</span>
            <i />
          </span>
          <span className="brand-word">
            NEX<span>SWAP</span>
            <small>TEAM 18 · DEX</small>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          {[
            ["dashboard", "Overview", Home],
            ["swap", "Swap", ArrowDownUp],
            ["add", "Add Liquidity", Droplets],
            ["remove", "Remove Liquidity", ArrowDown],
            ["simulator", "Price Impact", Activity],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              className={`nav-item ${page === key ? "active" : ""}`}
              onClick={() => setPage(key)}
              title={label}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <div className={`network-pill ${correctNetwork ? "online" : ""}`}>
            <i />
            {networkLabel}
          </div>
          {walletConnected && (
            <div
              className="gas-balance-pill"
              title="Wallet ETH balance available to pay Ganache transaction gas"
              aria-label={`Gas balance: ${snapshot?.nativeBalance == null ? "unavailable" : `${fmt(snapshot.nativeBalance, 5)} ETH`}`}
              aria-live="polite"
            >
              <Wallet size={13} aria-hidden="true" />
              <span>Gas</span>
              <strong>{snapshot?.nativeBalance == null ? "— ETH" : `${fmt(snapshot.nativeBalance, 5)} ETH`}</strong>
            </div>
          )}
          <button
            className="faucet-button"
            onClick={requestTestTokens}
            disabled={!walletConnected || !correctNetwork || busy || !ready}
            title={!walletConnected ? "Connect MetaMask to request test tokens" : "Request 10,000 TKA and TKB; receive local ETH if gas is low"}
          >
            <Droplets size={15} />
            <span>Get Test Tokens</span>
          </button>
          {walletConnected ? (
            <button className="wallet-button connected" onClick={disconnectWallet} title="Disconnect wallet">
              <Wallet size={16} />
              <span>{walletLabel}</span>
              <LogOut size={14} />
            </button>
          ) : (
            <button className="wallet-button" onClick={connectWallet}>
              <Wallet size={16} />
              <span>{chainId !== null && !correctNetwork ? "Switch to Ganache" : "Connect Wallet"}</span>
            </button>
          )}
        </div>
      </header>

      <main id="top" className="page-wrap">
        {page === "swap" && <div className="page-intro">
          <div className="eyebrow">
            <span className="eyebrow-dot" /> AMM LOCAL · GANACHE CHAIN 1337
          </div>
          <div className="intro-line">
            <div>
              <h1>
                Trade along the
                <br />
                <em>curve.</em>
              </h1>
              <p>
                Swap TKA and TKB through a constant product pool. Quotes are read directly from the
                deployed contract.
              </p>
            </div>
            <div className="equation-card">
              <span>POOL MODEL</span>
              <strong>
                x <i>×</i> y = k
              </strong>
              <small>
                FEE <b>0.30%</b>
              </small>
            </div>
          </div>
        </div>}

        <TxStatus status={txStatus} onDismiss={() => setTxStatus({ kind: "idle" })} />
        {(connectionError || !ready) && (
          <div className="notice-banner">
            <CircleHelp size={16} />
            <span>
              {connectionError ||
                "Contracts have not been deployed. Start Ganache and deploy the contracts."}
            </span>
            <button onClick={() => setRefreshTick((tick) => tick + 1)} aria-label="Retry">
              <RefreshCw size={15} />
            </button>
          </div>
        )}

        {page === "swap" && (
          <section className="content-grid page-enter">
            <div className="swap-layout">
              <article className="glass-card swap-card">
                <div className="card-title-row">
                  <div>
                    <span className="card-kicker">INSTANT SWAP</span>
                    <h2>Swap Tokens</h2>
                  </div>
                  <div className="settings-anchor">
                    <button
                      className="icon-button"
                      onClick={() => setSettingsOpen(!settingsOpen)}
                      aria-label="Slippage settings"
                    >
                      <Settings2 size={17} />
                    </button>
                    {settingsOpen && (
                      <div className="settings-popover">
                        <div className="popover-title">
                          <span>Max slippage</span>
                          <span>
                            <CircleHelp size={13} />
                          </span>
                        </div>
                        <div className="slippage-choices">
                          {["0.1", "0.5", "1.0"].map((value) => (
                            <button
                              key={value}
                              className={slippage === value ? "selected" : ""}
                              onClick={() => setSlippage(value)}
                            >
                              {value}%
                            </button>
                          ))}
                        </div>
                        <label>
                          Custom %{" "}
                          <input
                            type="number"
                            min="0"
                            max="50"
                            step="0.1"
                            value={slippage}
                            onChange={(event) => setSlippage(event.target.value)}
                            inputMode="decimal"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
                <div className="amount-card">
                  <div className="amount-head">
                    <label htmlFor="swap-amount">You pay</label>
                    <span>
                      Balance <b>{fmt(inputBalance, 4, inputDecimals)}</b>
                    </span>
                  </div>
                  <div className="amount-control">
                    <input
                      id="swap-amount"
                      value={swapAmount}
                      onChange={(event) => { setConnectionError(""); setSwapAmount(event.target.value); }}
                      placeholder="0.00"
                      inputMode="decimal"
                    />
                    <button
                      className="token-select"
                      onClick={() => setDirectionAtoB(!directionAtoB)}
                    >
                      <TokenBadge symbol={inputSymbol} />
                      <ChevronDown size={14} />
                    </button>
                  </div>
                  <button
                    className="max-link"
                    onClick={() =>
                      inputBalance !== undefined && inputBalance !== null && setSwapAmount(formatTokenInput(inputBalance, inputDecimals))
                    }
                  >
                    MAX
                  </button>
                </div>
                <button
                  className="swap-direction"
                  onClick={() => setDirectionAtoB(!directionAtoB)}
                  aria-label="Reverse swap direction"
                >
                  <ArrowDown size={17} />
                </button>
                <div className="amount-card receive-card">
                  <div className="amount-head">
                    <label htmlFor="swap-output">You receive</label>
                    <span>
                      Balance <b>{fmt(outputBalance, 4, outputDecimals)}</b>
                    </span>
                  </div>
                  <div className="amount-control">
                    <input
                      id="swap-output"
                      value={quote ? fmt(quote.amountOut, 8, outputDecimals) : ""}
                      placeholder="0.00"
                      readOnly
                    />
                    <button
                      className="token-select"
                      onClick={() => setDirectionAtoB(!directionAtoB)}
                    >
                      <TokenBadge symbol={outputSymbol} tone="cyan" />
                      <ChevronDown size={14} />
                    </button>
                  </div>
                  <span className="receive-note">Live quote from LiquidityPool</span>
                </div>
                <div className="swap-details">
                  <div>
                    <span>Pool rate</span>
                    <strong>
                      {snapshot?.priceBPerA
                        ? `${fmt(
                            directionAtoB ? snapshot.priceBPerA : invertFixed(snapshot.priceBPerA),
                            6
                          )} ${outputSymbol} / ${inputSymbol}`
                        : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Swap fee</span>
                    <strong>0.30%</strong>
                  </div>
                  <div>
                    <span>Estimated fee</span>
                    <strong>{swapFeeEstimate === null ? "—" : `${fmt(swapFeeEstimate, 4, inputDecimals)} ${inputSymbol}`}</strong>
                  </div>
                  <div>
                    <span>Price Impact</span>
                    <strong className={quote?.impactBps > 500n ? "impact-high" : "impact-good"}>
                      {quote ? `${(Number(quote.impactBps) / 100).toFixed(2)}%` : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Slippage tolerance</span>
                    <strong>{slippage || "0"}%</strong>
                  </div>
                  <div>
                    <span>Minimum received</span>
                    <strong>{swapMinimumReceived === null ? "—" : `${fmt(swapMinimumReceived, 8, outputDecimals)} ${outputSymbol}`}</strong>
                  </div>
                </div>
                <button
                  className="primary-button swap-submit"
                  onClick={performSwap}
                  disabled={!walletConnected || !correctNetwork || !quote || busy || !ready || swapBalanceLoading || swapBalanceInsufficient}
                >
                  {busy ? (
                    <LoaderCircle className="spin" size={17} />
                  ) : (
                    <ArrowLeftRight size={17} />
                  )}
                  {!walletConnected
                    ? "Connect wallet to swap"
                    : !correctNetwork
                    ? "Switch to Ganache"
                    : swapBalanceLoading
                    ? "Reading wallet balance…"
                    : swapBalanceInsufficient
                    ? `Insufficient ${inputSymbol}`
                    : busy
                    ? "Processing…"
                    : "Swap"}
                  {!busy && <ArrowUpRight size={16} className="button-trailing" />}
                </button>
                <div className="trust-line">
                  <ShieldCheck size={14} />
                  <span>Slippage, deadlines, and token approvals are enforced on-chain.</span>
                </div>
              </article>
              <aside className="side-stack">
                <article className="glass-card pool-overview">
                  <div className="card-title-row">
                    <div>
                      <span className="card-kicker">ON-CHAIN STATE</span>
                      <h3>Pool Status</h3>
                    </div>
                    <span className="live-tag">
                      <i />
                      LIVE
                    </span>
                  </div>
                  <div className="pair-heading">
                    <div className="overlap-tokens">
                      <TokenBadge symbol="TKA" />
                      <TokenBadge symbol="TKB" tone="cyan" />
                    </div>
                    <strong>
                      TKA <i>/</i> TKB
                    </strong>
                    <small>Fee 0.30%</small>
                  </div>
                  <div className="reserve-list">
                    <div>
                    <span>TKA Reserve</span>
                      <strong>{fmt(snapshot?.reserveA, 4, tokenDecimals.a)}</strong>
                    </div>
                    <div>
                    <span>TKB Reserve</span>
                      <strong>{fmt(snapshot?.reserveB, 4, tokenDecimals.b)}</strong>
                    </div>
                  </div>
                  <div className="price-tile">
                    <span>Current Price</span>
                    <strong>
                      {snapshot?.priceBPerA
                        ? <>{fmt(snapshot.priceBPerA, 6)} <small>TKB / TKA</small></>
                        : "Pool has no exchange rate yet"}
                    </strong>
                  </div>
                  <button className="text-action" onClick={() => setPage("add")}>
                    Manage Liquidity <ArrowUpRight size={14} />
                  </button>
                </article>
                <article className="info-card">
                  <div className="info-icon">
                    <Activity size={17} />
                  </div>
                  <div>
                    <strong>Execution price is calculated from the pool</strong>
                    <p>
                      Quotes use the 997/1000 fee formula and current reserves to calculate price impact. No mock data is used.
                    </p>
                  </div>
                </article>
              </aside>
            </div>
          </section>
        )}

        {page === "dashboard" && (
          <DashboardPage
            snapshot={snapshot}
            tokenDecimals={tokenDecimals}
            account={account}
            nativeBalance={snapshot?.nativeBalance ?? null}
            chainId={chainId}
            correctNetwork={correctNetwork}
            rpcOnline={Boolean(snapshot && !connectionError)}
            deployment={deployment}
            onNavigate={setPage}
          />
        )}
        {page === "add" && (
          <AddLiquidityPage
            snapshot={snapshot}
            tokenDecimals={tokenDecimals}
            amountA={amountA}
            amountB={amountB}
            quote={liquidityQuote}
            slippage={slippage}
            walletConnected={walletConnected}
            correctNetwork={correctNetwork}
            busy={busy}
            onChangeA={changeDepositA}
            onChangeB={changeDepositB}
            onMaxA={setMaxDepositA}
            onMaxB={setMaxDepositB}
            onSubmit={approveAndAddLiquidity}
            onNavigate={setPage}
          />
        )}
        {page === "remove" && (
          <RemoveLiquidityPage
            snapshot={snapshot}
            tokenDecimals={tokenDecimals}
            amount={removeAmount}
            preview={removePreview}
            validationError={removeValidationError}
            walletConnected={walletConnected}
            correctNetwork={correctNetwork}
            busy={busy}
            onChange={setRemoveAmount}
            onPercent={setRemovePercent}
            onMax={() => snapshot?.lpBalance && setRemoveAmount(formatTokenInput(snapshot.lpBalance, tokenDecimals.lp))}
            onSubmit={removeLiquidity}
            onNavigate={setPage}
          />
        )}
        {page === "simulator" && (
          <SimulatorPage
            snapshot={snapshot}
            tokenDecimals={tokenDecimals}
            amount={simAmount}
            directionAtoB={simDirectionAtoB}
            onAmount={setSimAmount}
            onDirection={setSimDirectionAtoB}
            onSwap={openSwapFromSimulator}
          />
        )}
        <footer className="app-footer">
          <div>
            <span className="footer-mark">N</span>
            <span>
              NEXSWAP DEX <b>·</b> TEAM 18
            </span>
          </div>
          <span>
            LOCAL DEMO <i /> NO REAL ASSETS
          </span>
          <span>
            Chain {chainId ?? CHAIN_ID} ·{" "}
            {snapshot?.blockNumber ? `Block ${snapshot.blockNumber}` : "Awaiting RPC"}
          </span>
        </footer>
      </main>
    </div>
  );
}


