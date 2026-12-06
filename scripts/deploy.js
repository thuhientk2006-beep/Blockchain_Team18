const fs = require("node:fs");
const path = require("node:path");
const { ethers, network, artifacts } = require("hardhat");

async function main() {
  if (network.name !== "ganache") {
    throw new Error(`Refusing deployment on ${network.name}; use --network ganache.`);
  }

  const [deployer] = await ethers.getSigners();
  const TokenA = await ethers.getContractFactory("TokenA");
  const tokenA = await TokenA.deploy();
  const receiptA = await tokenA.deploymentTransaction().wait();
  const TokenB = await ethers.getContractFactory("TokenB");
  const tokenB = await TokenB.deploy();
  const receiptB = await tokenB.deploymentTransaction().wait();
  const Pool = await ethers.getContractFactory("LiquidityPool");
  const pool = await Pool.deploy(await tokenA.getAddress(), await tokenB.getAddress());
  const receiptPool = await pool.deploymentTransaction().wait();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  const tokenAArtifact = await artifacts.readArtifact("TokenA");
  const tokenBArtifact = await artifacts.readArtifact("TokenB");
  const poolArtifact = await artifacts.readArtifact("LiquidityPool");
  const deployment = {
    network: "ganache",
    chainId,
    rpcUrl: process.env.GANACHE_RPC_URL || "http://127.0.0.1:7545",
    deployer: deployer.address,
    deploymentBlock: Math.min(receiptA.blockNumber, receiptB.blockNumber, receiptPool.blockNumber),
    tokens: {
      tokenA: { name: "TokenA", symbol: "TKA", address: await tokenA.getAddress(), decimals: 18, abi: tokenAArtifact.abi },
      tokenB: { name: "TokenB", symbol: "TKB", address: await tokenB.getAddress(), decimals: 18, abi: tokenBArtifact.abi }
    },
    pool: { name: "NEXSWAP Liquidity", symbol: "NLP", address: await pool.getAddress(), abi: poolArtifact.abi }
  };

  const frontendConfigPath = path.join(__dirname, "..", "frontend", "public", "deployment.json");
  fs.mkdirSync(path.dirname(frontendConfigPath), { recursive: true });
  fs.writeFileSync(frontendConfigPath, `${JSON.stringify(deployment, null, 2)}\n`);

  const deploymentGas = {
    network: network.name,
    chainId,
    compiler: "solc 0.8.26",
    optimizer: "enabled, 200 runs",
    gasUsed: {
      tokenA: receiptA.gasUsed.toString(),
      tokenB: receiptB.gasUsed.toString(),
      liquidityPool: receiptPool.gasUsed.toString()
    }
  };
  const reportPath = path.join(__dirname, "..", "reports", "deployment-gas.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(deploymentGas, null, 2)}\n`);

  console.log("Deployed NEXSWAP contracts to Ganache:");
  console.log(JSON.stringify({
    chainId,
    deployer: deployer.address,
    tokenA: deployment.tokens.tokenA.address,
    tokenB: deployment.tokens.tokenB.address,
    liquidityPool: deployment.pool.address
  }, null, 2));
  console.log("Deployment gas used:", JSON.stringify(deploymentGas.gasUsed));
  console.log(`Wrote frontend ABI and addresses to ${frontendConfigPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
