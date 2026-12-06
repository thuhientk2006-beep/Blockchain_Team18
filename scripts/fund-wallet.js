const fs = require("node:fs");
const path = require("node:path");
const {
  Contract,
  JsonRpcProvider,
  ZeroAddress,
  formatUnits,
  getAddress,
  isAddress,
  parseUnits,
} = require("ethers");

const CHAIN_ID = 1337;
const FUND_AMOUNT = "10000";
const deploymentPath = path.join(__dirname, "..", "frontend", "public", "deployment.json");

function loadProjectEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

async function confirmReceipt(transaction, symbol) {
  const receipt = await transaction.wait();
  if (!receipt || receipt.status !== 1) {
    throw new Error(`${symbol} transaction ${transaction.hash} did not succeed.`);
  }
  return receipt;
}

async function fundToken({ provider, tokenAddress, tokenAbi, symbol, recipient, unlockedAccounts }) {
  const token = new Contract(tokenAddress, tokenAbi, provider);
  const [code, actualSymbol, decimals, owner] = await Promise.all([
    provider.getCode(tokenAddress),
    token.symbol(),
    token.decimals(),
    token.owner(),
  ]);
  if (code === "0x") throw new Error(`${symbol} has no bytecode at ${tokenAddress}.`);
  if (actualSymbol !== symbol) throw new Error(`Expected ${symbol}, found ${actualSymbol} at ${tokenAddress}.`);

  const ownerAddress = getAddress(owner);
  if (!unlockedAccounts.has(ownerAddress.toLowerCase())) {
    throw new Error(`${symbol} owner ${ownerAddress} is not unlocked by the configured Ganache RPC.`);
  }

  const signer = await provider.getSigner(ownerAddress);
  const writeToken = token.connect(signer);
  const amount = parseUnits(FUND_AMOUNT, decimals);
  const [ownerBalanceBefore, recipientBalanceBefore] = await Promise.all([
    token.balanceOf(ownerAddress),
    token.balanceOf(recipient),
  ]);
  if (recipient.toLowerCase() === ownerAddress.toLowerCase()) {
    return {
      symbol,
      address: tokenAddress,
      decimals: Number(decimals),
      owner: ownerAddress,
      method: "already funded",
      amount: FUND_AMOUNT,
      balanceBefore: formatUnits(recipientBalanceBefore, decimals),
      balanceAfter: formatUnits(recipientBalanceBefore, decimals),
      ownerBalanceBefore: formatUnits(ownerBalanceBefore, decimals),
      ownerBalanceAfter: formatUnits(ownerBalanceBefore, decimals),
      transactionHash: null,
      receiptStatus: null,
      blockNumber: null,
      gasUsed: "0",
    };
  }

  let method = "transfer";
  let transaction;
  if (ownerBalanceBefore >= amount) {
    transaction = await writeToken.transfer(recipient, amount);
  } else if (token.interface.fragments.some((fragment) => fragment.type === "function" && fragment.name === "mint")) {
    try {
      await writeToken.mint.staticCall(recipient, amount);
      method = "mint";
      transaction = await writeToken.mint(recipient, amount);
    } catch (error) {
      throw new Error(
        `${symbol} owner ${ownerAddress} has ${formatUnits(ownerBalanceBefore, decimals)} tokens and mint is not authorized: ${error.shortMessage || error.message}`
      );
    }
  } else {
    throw new Error(
      `${symbol} owner ${ownerAddress} has ${formatUnits(ownerBalanceBefore, decimals)} tokens, below the requested ${FUND_AMOUNT}, and the contract has no mint function.`
    );
  }

  const receipt = await confirmReceipt(transaction, symbol);
  const [recipientBalanceAfter, ownerBalanceAfter, confirmedReceipt] = await Promise.all([
    token.balanceOf(recipient),
    token.balanceOf(ownerAddress),
    provider.getTransactionReceipt(transaction.hash),
  ]);
  if (recipientBalanceAfter < recipientBalanceBefore + amount) {
    throw new Error(`${symbol} receipt succeeded, but balanceOf did not increase by ${FUND_AMOUNT}.`);
  }

  return {
    symbol,
    address: tokenAddress,
    decimals: Number(decimals),
    owner: ownerAddress,
    method,
    amount: FUND_AMOUNT,
    balanceBefore: formatUnits(recipientBalanceBefore, decimals),
    balanceAfter: formatUnits(recipientBalanceAfter, decimals),
    ownerBalanceBefore: formatUnits(ownerBalanceBefore, decimals),
    ownerBalanceAfter: formatUnits(ownerBalanceAfter, decimals),
    transactionHash: transaction.hash,
    receiptStatus: confirmedReceipt?.status ?? receipt.status,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString(),
  };
}

async function main() {
  loadProjectEnv();
  const rawRecipient = process.argv[2];
  if (!rawRecipient || !isAddress(rawRecipient) || rawRecipient.toLowerCase() === ZeroAddress) {
    throw new Error("Usage: node scripts/fund-wallet.js <MetaMask-address-0x...>");
  }

  const recipient = getAddress(rawRecipient);
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const rpcUrl = process.env.GANACHE_RPC_URL || deployment.rpcUrl;
  const chainId = Number(process.env.GANACHE_CHAIN_ID || deployment.chainId);
  const parsedRpcUrl = new URL(rpcUrl);
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsedRpcUrl.hostname)) {
    throw new Error(`Refusing to send tokens through non-local RPC ${rpcUrl}.`);
  }
  if (chainId !== CHAIN_ID || Number(deployment.chainId) !== CHAIN_ID) {
    throw new Error(`Expected Ganache chain ID ${CHAIN_ID}, found config ${chainId}/${deployment.chainId}.`);
  }

  const provider = new JsonRpcProvider(rpcUrl, chainId);
  try {
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== chainId) {
      throw new Error(`RPC ${rpcUrl} is chain ${network.chainId}; expected ${chainId}.`);
    }
    const accounts = await provider.send("eth_accounts", []);
    const unlockedAccounts = new Set(accounts.map((address) => address.toLowerCase()));
    const [codeA, codeB, codePool] = await Promise.all([
      provider.getCode(deployment.tokens.tokenA.address),
      provider.getCode(deployment.tokens.tokenB.address),
      provider.getCode(deployment.pool.address),
    ]);
    if ([codeA, codeB, codePool].some((code) => code === "0x")) {
      throw new Error("TKA, TKB, or LiquidityPool has no bytecode on the configured Ganache RPC.");
    }

    console.log("Simple DEX funding target");
    console.log(JSON.stringify({
      wallet: recipient,
      chainId,
      rpcUrl,
      tokenA: deployment.tokens.tokenA.address,
      tokenB: deployment.tokens.tokenB.address,
      liquidityPool: deployment.pool.address,
      ganacheAccounts: accounts.length,
      contractCode: { tokenA: codeA.length > 2, tokenB: codeB.length > 2, pool: codePool.length > 2 },
    }, null, 2));

    const tokenAResult = await fundToken({
      provider,
      tokenAddress: deployment.tokens.tokenA.address,
      tokenAbi: deployment.tokens.tokenA.abi,
      symbol: "TKA",
      recipient,
      unlockedAccounts,
    });
    console.log("TKA confirmed:");
    console.log(JSON.stringify(tokenAResult, null, 2));

    const tokenBResult = await fundToken({
      provider,
      tokenAddress: deployment.tokens.tokenB.address,
      tokenAbi: deployment.tokens.tokenB.abi,
      symbol: "TKB",
      recipient,
      unlockedAccounts,
    });
    console.log("TKB confirmed:");
    console.log(JSON.stringify(tokenBResult, null, 2));

    console.log("Funding complete. balanceOf() after confirmation:");
    console.log(JSON.stringify({ wallet: recipient, TKA: tokenAResult.balanceAfter, TKB: tokenBResult.balanceAfter }, null, 2));
  } finally {
    await provider.destroy();
  }
}

main().catch((error) => {
  console.error("Funding failed:", error.shortMessage || error.message);
  process.exitCode = 1;
});
