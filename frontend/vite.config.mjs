import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { Contract, JsonRpcProvider, ZeroAddress, formatEther, formatUnits, isAddress, parseEther, parseUnits } from "ethers";
import { defineConfig, loadEnv } from "vite";

const frontendRoot = fileURLToPath(new URL(".", import.meta.url));
const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const deploymentPath = fileURLToPath(new URL("./public/deployment.json", import.meta.url));

const tokenAbi = [
  "function owner() view returns (address)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
];
const poolAbi = [
  "function tokenA() view returns (address)",
  "function tokenB() view returns (address)",
];
const MIN_NATIVE_GAS_BALANCE = parseEther("1");
const TARGET_NATIVE_BALANCE = parseEther("10");

function sendJson(response, statusCode, payload) {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) throw new Error("Request body is too large.");
  }
  return JSON.parse(body || "{}");
}

function createLocalTools({ rpcUrl, chainId }) {
  const inFlightRecipients = new Set();
  const inFlightSigners = new Set();
  return {
    name: "nexswap-local-tools",
    configureServer(server) {
      server.middlewares.use("/api/nonce-status", async (request, response) => {
        if (request.method !== "GET") {
          response.setHeader("Allow", "GET");
          sendJson(response, 405, { error: "Only GET requests are accepted." });
          return;
        }

        let provider;
        try {
          const query = new URL(request.url, "http://127.0.0.1");
          const address = query.searchParams.get("address") || "";
          if (!isAddress(address) || address.toLowerCase() === ZeroAddress) {
            sendJson(response, 400, { error: "The connected wallet address is invalid." });
            return;
          }

          const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
          const activeRpcUrl = rpcUrl || deployment.rpcUrl;
          const parsedRpcUrl = new URL(activeRpcUrl);
          if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsedRpcUrl.hostname)) {
            sendJson(response, 403, { error: "Wallet nonce checks only run against local Ganache." });
            return;
          }
          if (Number(deployment.chainId) !== chainId) {
            sendJson(response, 503, { error: `deployment.json uses chain ID ${deployment.chainId}; configured Ganache uses chain ID ${chainId}.` });
            return;
          }

          provider = new JsonRpcProvider(activeRpcUrl, chainId);
          const network = await provider.getNetwork();
          if (Number(network.chainId) !== chainId) {
            sendJson(response, 503, { error: `RPC chain ID ${network.chainId} does not match ${chainId}.` });
            return;
          }

          const [networkId, genesisBlock] = await Promise.all([
            provider.send("net_version", []),
            provider.getBlock(0),
          ]);
          if (!genesisBlock?.hash) throw new Error("Ganache did not return its genesis block hash.");

          const [latestNonce, pendingNonce] = await Promise.all([
            provider.getTransactionCount(address, "latest"),
            provider.getTransactionCount(address, "pending"),
          ]);
          let txpoolAvailable = false;
          let pendingTransactions = [];
          let queuedTransactions = [];
          try {
            const rpcResponse = await fetch(activeRpcUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ jsonrpc: "2.0", id: "nexswap-txpool", method: "txpool_content", params: [] }),
            });
            const rpcResult = await rpcResponse.json();
            const normalizedAddress = address.toLowerCase();
            if (rpcResponse.ok && rpcResult?.result) {
              txpoolAvailable = true;
              pendingTransactions = Object.values(rpcResult.result.pending?.[normalizedAddress] || {}).map((transaction) => ({
                hash: transaction.hash,
                nonce: Number(BigInt(transaction.nonce)),
              }));
              queuedTransactions = Object.values(rpcResult.result.queued?.[normalizedAddress] || {}).map((transaction) => ({
                hash: transaction.hash,
                nonce: Number(BigInt(transaction.nonce)),
              }));
            }
          } catch {
            // Some compatible local RPCs do not expose txpool_content; nonce counts remain available.
          }

          sendJson(response, 200, {
            chainId: Number(network.chainId),
            networkId: String(networkId),
            genesisHash: genesisBlock.hash,
            latestNonce,
            pendingNonce,
            txpoolAvailable,
            pendingTransactions,
            queuedTransactions,
          });
        } catch (error) {
          sendJson(response, 500, { error: error?.shortMessage || error?.message || "Could not verify Ganache wallet nonces." });
        } finally {
          await provider?.destroy();
        }
      });

      server.middlewares.use("/api/network-status", async (request, response) => {
        if (request.method !== "GET") {
          response.setHeader("Allow", "GET");
          sendJson(response, 405, { error: "Only GET requests are accepted." });
          return;
        }

        let provider;
        try {
          const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
          const activeRpcUrl = rpcUrl || deployment.rpcUrl;
          const parsedRpcUrl = new URL(activeRpcUrl);
          if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsedRpcUrl.hostname)) {
            sendJson(response, 403, { error: "Network identity checks only run against local Ganache." });
            return;
          }
          provider = new JsonRpcProvider(activeRpcUrl, chainId);
          const [network, networkId, genesisBlock, blockNumber] = await Promise.all([
            provider.getNetwork(),
            provider.send("net_version", []),
            provider.getBlock(0),
            provider.getBlockNumber(),
          ]);
          if (Number(network.chainId) !== chainId || Number(deployment.chainId) !== chainId) {
            sendJson(response, 503, { error: `Ganache chain ID ${network.chainId} does not match configured chain ID ${chainId}.` });
            return;
          }
          if (!genesisBlock?.hash) throw new Error("Ganache did not return its genesis block hash.");
          sendJson(response, 200, {
            rpcUrl: activeRpcUrl,
            chainId: Number(network.chainId),
            networkId: String(networkId),
            genesisHash: genesisBlock.hash,
            blockNumber,
          });
        } catch (error) {
          sendJson(response, 500, { error: error?.shortMessage || error?.message || "Could not verify Ganache network identity." });
        } finally {
          await provider?.destroy();
        }
      });

      server.middlewares.use("/api/faucet", async (request, response) => {
        if (request.method !== "POST") {
          response.setHeader("Allow", "POST");
          sendJson(response, 405, { error: "Only POST requests are accepted." });
          return;
        }

        let provider;
        let recipientKey;
        let recipientLockAcquired = false;
        let signerKey;
        let signerLockAcquired = false;
        try {
          const body = await readJsonBody(request);
          const recipient = String(body.address || "").trim();
          if (!isAddress(recipient) || recipient.toLowerCase() === ZeroAddress) {
            sendJson(response, 400, { error: "The connected wallet address is invalid." });
            return;
          }
          recipientKey = recipient.toLowerCase();
          if (inFlightRecipients.has(recipientKey)) {
            sendJson(response, 409, { error: "A test-token request for this wallet is already processing." });
            return;
          }
          inFlightRecipients.add(recipientKey);
          recipientLockAcquired = true;

          const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
          const activeRpcUrl = rpcUrl || deployment.rpcUrl;
          const parsedRpcUrl = new URL(activeRpcUrl);
          if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsedRpcUrl.hostname)) {
            sendJson(response, 403, { error: "The test-token faucet only works with local Ganache." });
            return;
          }
          if (Number(deployment.chainId) !== chainId) {
            sendJson(response, 503, { error: `deployment.json uses chain ID ${deployment.chainId}; the configured Ganache chain ID is ${chainId}.` });
            return;
          }

          provider = new JsonRpcProvider(activeRpcUrl, chainId);
          const network = await provider.getNetwork();
          if (Number(network.chainId) !== chainId) {
            sendJson(response, 503, { error: `RPC chain ID ${network.chainId} does not match ${chainId}.` });
            return;
          }

          const { tokenA, tokenB } = deployment.tokens || {};
          const poolAddress = deployment.pool?.address;
          if (!tokenA?.address || !tokenB?.address || !poolAddress) {
            sendJson(response, 503, { error: "deployment.json is missing contract addresses." });
            return;
          }
          const [codeA, codeB, codePool] = await Promise.all([
            provider.getCode(tokenA.address),
            provider.getCode(tokenB.address),
            provider.getCode(poolAddress),
          ]);
          if ([codeA, codeB, codePool].some((code) => code === "0x")) {
            sendJson(response, 503, { error: "One or more configured contracts are not deployed on this Ganache." });
            return;
          }

          const readA = new Contract(tokenA.address, tokenAbi, provider);
          const readB = new Contract(tokenB.address, tokenAbi, provider);
          const pool = new Contract(poolAddress, poolAbi, provider);
          const [ownerA, ownerB, symbolA, symbolB, decimalsA, decimalsB, poolTokenA, poolTokenB] = await Promise.all([
            readA.owner(),
            readB.owner(),
            readA.symbol(),
            readB.symbol(),
            readA.decimals(),
            readB.decimals(),
            pool.tokenA(),
            pool.tokenB(),
          ]);
          if (
            symbolA !== "TKA" ||
            symbolB !== "TKB" ||
            poolTokenA.toLowerCase() !== tokenA.address.toLowerCase() ||
            poolTokenB.toLowerCase() !== tokenB.address.toLowerCase()
          ) {
            sendJson(response, 503, { error: "Token symbols or pool pair do not match deployment.json." });
            return;
          }
          if (ownerA.toLowerCase() !== ownerB.toLowerCase()) {
            sendJson(response, 503, { error: "TKA and TKB have different owners; no safe faucet signer was found." });
            return;
          }

          const unlockedAccounts = (await provider.send("eth_accounts", [])).map((address) => address.toLowerCase());
          if (!unlockedAccounts.includes(ownerA.toLowerCase())) {
            sendJson(response, 503, {
              error: `Token owner ${ownerA} is not unlocked by this Ganache RPC; no transfer was sent.`,
            });
            return;
          }
          signerKey = ownerA.toLowerCase();
          if (inFlightSigners.has(signerKey)) {
            sendJson(response, 409, { error: "The Ganache faucet signer is already submitting a test-token request. Wait for it to finish." });
            return;
          }
          inFlightSigners.add(signerKey);
          signerLockAcquired = true;

          const signer = await provider.getSigner(ownerA);
          const writeA = readA.connect(signer);
          const writeB = readB.connect(signer);
          const amountA = parseUnits("10000", decimalsA);
          const amountB = parseUnits("10000", decimalsB);
          const [balanceABefore, balanceBBefore, recipientABefore, recipientBBefore, recipientNativeBefore] = await Promise.all([
            readA.balanceOf(ownerA),
            readB.balanceOf(ownerB),
            readA.balanceOf(recipient),
            readB.balanceOf(recipient),
            provider.send("eth_getBalance", [recipient, "latest"]).then(BigInt),
          ]);
          if (balanceABefore < amountA || balanceBBefore < amountB) {
            sendJson(response, 503, {
              error: `Owner ${ownerA} does not hold enough tokens to fund 10,000 of each.`,
            });
            return;
          }

          console.log("[Simple DEX faucet]", JSON.stringify({
            recipient,
            chainId,
            rpcUrl: activeRpcUrl,
            tokenA: tokenA.address,
            tokenB: tokenB.address,
            pool: poolAddress,
            owner: ownerA,
            recipientBefore: {
              TKA: formatUnits(recipientABefore, decimalsA),
              TKB: formatUnits(recipientBBefore, decimalsB),
              ETH: formatEther(recipientNativeBefore),
            },
          }));

          let nativeFunding = {
            funded: false,
            balanceBefore: formatEther(recipientNativeBefore),
            balanceAfter: formatEther(recipientNativeBefore),
            amount: "0",
            hash: null,
            blockNumber: null,
            status: null,
          };
          if (recipientNativeBefore < MIN_NATIVE_GAS_BALANCE) {
            const nativeAmount = TARGET_NATIVE_BALANCE - recipientNativeBefore;
            const ownerNativeBalance = await provider.getBalance(ownerA);
            const feeData = await provider.getFeeData();
            const maxGasPrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? parseEther("0.000000002");
            const gasReserve = maxGasPrice * 21_000n;
            if (ownerNativeBalance < nativeAmount + gasReserve) {
              sendJson(response, 503, { error: `Ganache sponsor ${ownerA} does not have enough ETH to fund gas.` });
              return;
            }

            const ethTx = await signer.sendTransaction({ to: recipient, value: nativeAmount });
            const ethReceipt = await ethTx.wait();
            if (ethReceipt?.status !== 1) throw new Error(`ETH gas funding failed in transaction ${ethTx.hash}.`);
            const recipientNativeAfter = BigInt(await provider.send("eth_getBalance", [recipient, "latest"]));
            if (recipientNativeAfter !== recipientNativeBefore + nativeAmount) {
              throw new Error("ETH funding was confirmed, but the live wallet balance did not match the transfer.");
            }
            nativeFunding = {
              funded: true,
              balanceBefore: formatEther(recipientNativeBefore),
              balanceAfter: formatEther(recipientNativeAfter),
              amount: formatEther(nativeAmount),
              hash: ethTx.hash,
              blockNumber: ethReceipt.blockNumber,
              status: ethReceipt.status,
            };
          }

          const txA = await writeA.transfer(recipient, amountA);
          const receiptA = await txA.wait();
          if (receiptA?.status !== 1) throw new Error(`TKA transfer failed in transaction ${txA.hash}.`);
          const txB = await writeB.transfer(recipient, amountB);
          const receiptB = await txB.wait();
          if (receiptB?.status !== 1) throw new Error(`TKB transfer failed in transaction ${txB.hash}.`);

          const [recipientAAfter, recipientBAfter] = await Promise.all([
            readA.balanceOf(recipient),
            readB.balanceOf(recipient),
          ]);
          if (recipientAAfter < recipientABefore + amountA || recipientBAfter < recipientBBefore + amountB) {
            throw new Error("Token transfers were confirmed, but live TKA/TKB balances did not increase as expected.");
          }
          sendJson(response, 200, {
            address: recipient,
            amount: "10000",
            native: nativeFunding,
            tokenA: {
              symbol: symbolA,
              hash: txA.hash,
              blockNumber: receiptA.blockNumber,
              status: receiptA.status,
              balanceBefore: formatUnits(recipientABefore, decimalsA),
              balanceAfter: formatUnits(recipientAAfter, decimalsA),
            },
            tokenB: {
              symbol: symbolB,
              hash: txB.hash,
              blockNumber: receiptB.blockNumber,
              status: receiptB.status,
              balanceBefore: formatUnits(recipientBBefore, decimalsB),
              balanceAfter: formatUnits(recipientBAfter, decimalsB),
            },
          });
        } catch (error) {
          sendJson(response, 500, {
            error: error?.shortMessage || error?.message || "Could not send test tokens.",
          });
        } finally {
          if (recipientLockAcquired) inFlightRecipients.delete(recipientKey);
          if (signerLockAcquired) inFlightSigners.delete(signerKey);
          await provider?.destroy();
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, "");
  const rpcUrl = process.env.GANACHE_RPC_URL || env.GANACHE_RPC_URL || "http://127.0.0.1:7545";
  const chainId = Number(process.env.GANACHE_CHAIN_ID || env.GANACHE_CHAIN_ID || 1337);

  return {
    root: frontendRoot,
    server: { host: "127.0.0.1", port: 5173, strictPort: true },
    plugins: [createLocalTools({ rpcUrl, chainId })],
    define: {
      __NEXSWAP_CHAIN_ID__: JSON.stringify(chainId),
      __NEXSWAP_RPC_URL__: JSON.stringify(rpcUrl),
    },
    build: { outDir: "dist", emptyOutDir: true },
  };
});
