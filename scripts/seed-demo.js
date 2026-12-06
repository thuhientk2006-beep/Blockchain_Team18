const fs = require("node:fs");
const path = require("node:path");
const { ethers, network } = require("hardhat");

async function main() {
  if (network.name !== "ganache") {
    throw new Error(`Refusing to seed ${network.name}; use --network ganache.`);
  }

  const deploymentPath = path.join(__dirname, "..", "frontend", "public", "deployment.json");
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== 1337 || deployment.chainId !== chainId) {
    throw new Error(`Refusing to seed chain ${chainId}; expected local Ganache chain 1337.`);
  }

  const [deployer] = await ethers.getSigners();
  if (deployer.address.toLowerCase() !== deployment.deployer.toLowerCase()) {
    throw new Error("The configured Ganache deployer does not match deployment.json.");
  }

  const tokenA = await ethers.getContractAt("TokenA", deployment.tokens.tokenA.address, deployer);
  const tokenB = await ethers.getContractAt("TokenB", deployment.tokens.tokenB.address, deployer);
  const pool = await ethers.getContractAt("LiquidityPool", deployment.pool.address, deployer);
  const amount = ethers.parseUnits("1000", 18);
  const demoWallet = process.env.DEMO_WALLET;

  if (demoWallet) {
    if (!ethers.isAddress(demoWallet)) throw new Error("DEMO_WALLET must be a valid address.");
    const ethTarget = ethers.parseEther("1");
    const currentEth = await ethers.provider.getBalance(demoWallet);
    if (currentEth < ethTarget) {
      await (await deployer.sendTransaction({ to: demoWallet, value: ethTarget - currentEth })).wait();
    }

    for (const token of [tokenA, tokenB]) {
      const current = await token.balanceOf(demoWallet);
      if (current < amount) await (await token.transfer(demoWallet, amount - current)).wait();
    }
  }

  const [reserveA, reserveB] = await pool.getReserves();
  if (reserveA === 0n && reserveB === 0n) {
    await (await tokenA.approve(deployment.pool.address, amount)).wait();
    await (await tokenB.approve(deployment.pool.address, amount)).wait();
    const block = await ethers.provider.getBlock("latest");
    const deadline = block.timestamp + 3600;
    await (
      await pool.addLiquidity(amount, amount, amount, amount, deployer.address, deadline)
    ).wait();
  } else if (reserveA === 0n || reserveB === 0n) {
    throw new Error("Pool has one-sided reserves; refusing to change its price automatically.");
  }

  const [finalA, finalB] = await pool.getReserves();
  const result = {
    chainId,
    pool: deployment.pool.address,
    reserveA: ethers.formatUnits(finalA, 18),
    reserveB: ethers.formatUnits(finalB, 18),
  };
  if (demoWallet) {
    const [ethBalance, balanceA, balanceB] = await Promise.all([
      ethers.provider.getBalance(demoWallet),
      tokenA.balanceOf(demoWallet),
      tokenB.balanceOf(demoWallet),
    ]);
    Object.assign(result, {
      demoWallet,
      demoEth: ethers.formatEther(ethBalance),
      demoTKA: ethers.formatUnits(balanceA, 18),
      demoTKB: ethers.formatUnits(balanceB, 18),
    });
  }
  console.log("Local Ganache demo ready:");
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
