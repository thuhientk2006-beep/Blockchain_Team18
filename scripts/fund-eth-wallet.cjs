const fs = require("node:fs");
const path = require("node:path");
const {
  Contract,
  JsonRpcProvider,
  ZeroAddress,
  formatEther,
  formatUnits,
  getAddress,
  isAddress,
  parseEther,
  parseUnits,
} = require("ethers");

const EXPECTED_CHAIN_ID = 1337;
const AMOUNT_ETH = "10";
const deploymentPath = path.join(__dirname, "..", "frontend", "public", "deployment.json");

function loadProjectEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
  }
}

function requireLocalGanacheUrl(rpcUrl) {
  const url = new URL(rpcUrl);
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname)) {
    throw new Error(`Refusing to send ETH through non-local RPC ${rpcUrl}.`);
  }
}

async function getLiveEthBalance(provider, address) {
  return BigInt(await provider.send("eth_getBalance", [address, "latest"]));
}

async function main() {
  loadProjectEnv();
  const args = process.argv.slice(2);
  const verifyOnly = args.includes("--verify-only");
  const rawRecipients = args.filter((arg) => arg !== "--verify-only");
  if (
    rawRecipients.length === 0 ||
    rawRecipients.some((address) => !isAddress(address) || address.toLowerCase() === ZeroAddress)
  ) {
    throw new Error(
      "Usage: node scripts/fund-eth-wallet.cjs <full-0x-address-1> [full-0x-address-2 ...] [--verify-only]",
    );
  }

  const recipients = rawRecipients.map(getAddress);
  const uniqueRecipients = new Set(recipients.map((address) => address.toLowerCase()));
  if (uniqueRecipients.size !== recipients.length) throw new Error("Recipient addresses must be unique.");

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const rpcUrl = process.env.GANACHE_RPC_URL || deployment.rpcUrl;
  const configuredChainId = Number(process.env.GANACHE_CHAIN_ID || deployment.chainId);
  requireLocalGanacheUrl(rpcUrl);
  if (configuredChainId !== EXPECTED_CHAIN_ID || Number(deployment.chainId) !== EXPECTED_CHAIN_ID) {
    throw new Error(`Expected local Ganache Chain ID ${EXPECTED_CHAIN_ID}; found ${configuredChainId}/${deployment.chainId}.`);
  }

  const provider = new JsonRpcProvider(rpcUrl, EXPECTED_CHAIN_ID);
  try {
    const network = await provider.getNetwork();
    const networkId = await provider.send("net_version", []);
    if (Number(network.chainId) !== EXPECTED_CHAIN_ID) {
      throw new Error(`RPC ${rpcUrl} returned Chain ID ${network.chainId}; expected ${EXPECTED_CHAIN_ID}.`);
    }

    const accounts = await provider.send("eth_accounts", []);
    if (!accounts.length) throw new Error("Ganache eth_accounts returned no unlocked sender accounts.");
    const contractAddresses = [
      deployment.tokens?.tokenA?.address,
      deployment.tokens?.tokenB?.address,
      deployment.pool?.address,
    ];
    if (contractAddresses.some((address) => !isAddress(address))) {
      throw new Error("deployment.json is missing a valid TKA, TKB, or LiquidityPool address.");
    }
    const code = await Promise.all(contractAddresses.map((address) => provider.getCode(address)));
    if (code.some((bytecode) => bytecode === "0x")) {
      throw new Error("TKA, TKB, or LiquidityPool has no bytecode on the configured local RPC.");
    }

    const tokenA = new Contract(deployment.tokens.tokenA.address, deployment.tokens.tokenA.abi, provider);
    const tokenB = new Contract(deployment.tokens.tokenB.address, deployment.tokens.tokenB.abi, provider);
    const [decimalsA, decimalsB] = await Promise.all([tokenA.decimals(), tokenB.decimals()]);
    const amount = parseEther(AMOUNT_ETH);
    const balances = await Promise.all(
      recipients.map(async (recipient) => {
        const [eth, tokenAAmount, tokenBAmount] = await Promise.all([
          getLiveEthBalance(provider, recipient),
          tokenA.balanceOf(recipient),
          tokenB.balanceOf(recipient),
        ]);
        return {
          recipient,
          eth,
          TKA: formatUnits(tokenAAmount, decimalsA),
          TKB: formatUnits(tokenBAmount, decimalsB),
        };
      }),
    );

    if (verifyOnly) {
      console.log("Read-only local Ganache balance verification:");
      console.log(JSON.stringify({
        rpcUrl,
        chainId: Number(network.chainId),
        networkId,
        block: await provider.getBlockNumber(),
        recipients: balances.map(({ recipient, eth, TKA, TKB }) => ({
          address: recipient,
          ETH: formatEther(eth),
          TKA,
          TKB,
        })),
      }, null, 2));
      return;
    }

    const feeData = await provider.getFeeData();
    const maxGasPrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? parseUnits("2", "gwei");
    const gasReserve = maxGasPrice * 21_000n * BigInt(recipients.length);
    const totalValue = amount * BigInt(recipients.length);
    const senderCandidates = await Promise.all(
      accounts
        .filter((address) => !uniqueRecipients.has(address.toLowerCase()))
        .map(async (address) => ({ address: getAddress(address), balance: await provider.getBalance(address) })),
    );
    senderCandidates.sort((left, right) => (left.balance > right.balance ? -1 : left.balance < right.balance ? 1 : 0));
    const sender = senderCandidates.find(({ balance }) => balance >= totalValue + gasReserve);
    if (!sender) {
      throw new Error(`No unlocked Ganache account has enough ETH for ${AMOUNT_ETH} ETH × ${recipients.length} plus gas.`);
    }

    console.log("Verified local funding source and full recipients:");
    console.log(JSON.stringify({
      rpcUrl,
      chainId: Number(network.chainId),
      networkId,
      blockBefore: await provider.getBlockNumber(),
      sender: sender.address,
      senderEthBefore: formatEther(sender.balance),
      amountEach: AMOUNT_ETH,
      recipients: balances.map(({ recipient, eth, TKA, TKB }) => ({
        address: recipient,
        ethBefore: formatEther(eth),
        TKA,
        TKB,
      })),
      contracts: {
        TKA: contractAddresses[0],
        TKB: contractAddresses[1],
        LiquidityPool: contractAddresses[2],
      },
    }, null, 2));

    const signer = await provider.getSigner(sender.address);
    const confirmed = [];
    for (const before of balances) {
      const transaction = await signer.sendTransaction({ to: before.recipient, value: amount });
      console.log(`Funding transaction submitted for ${before.recipient}: ${transaction.hash}`);
      const receipt = await transaction.wait();
      if (!receipt || receipt.status !== 1) {
        throw new Error(`ETH transaction ${transaction.hash} for ${before.recipient} did not succeed.`);
      }
      const after = await getLiveEthBalance(provider, before.recipient);
      if (after !== before.eth + amount) {
        throw new Error(`ETH receipt succeeded, but ${before.recipient} did not gain exactly ${AMOUNT_ETH} ETH.`);
      }
      confirmed.push({
        address: before.recipient,
        ethBefore: formatEther(before.eth),
        ethTransferred: AMOUNT_ETH,
        ethAfter: formatEther(after),
        tokenBalancesUnchanged: { TKA: before.TKA, TKB: before.TKB },
        transactionHash: transaction.hash,
        receiptStatus: receipt.status,
        blockNumber: receipt.blockNumber,
        gasUsedBySender: receipt.gasUsed.toString(),
      });
    }

    console.log("Funding confirmed from live eth_getBalance:");
    console.log(JSON.stringify({
      rpcUrl,
      chainId: Number(network.chainId),
      networkId,
      sender: sender.address,
      recipients: confirmed,
    }, null, 2));
  } finally {
    await provider.destroy();
  }
}

main().catch((error) => {
  console.error("ETH funding failed:", error.shortMessage || error.message);
  process.exitCode = 1;
});
