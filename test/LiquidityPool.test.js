const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("NEXSWAP LiquidityPool", function () {
  async function fixture() {
    const [deployer, alice, bob] = await ethers.getSigners();
    const TokenA = await ethers.getContractFactory("TokenA");
    const tokenA = await TokenA.deploy();
    const TokenB = await ethers.getContractFactory("TokenB");
    const tokenB = await TokenB.deploy();
    const Pool = await ethers.getContractFactory("LiquidityPool");
    const pool = await Pool.deploy(await tokenA.getAddress(), await tokenB.getAddress());

    const walletAmount = ethers.parseUnits("1000", 18);
    await tokenA.transfer(alice.address, walletAmount);
    await tokenB.transfer(alice.address, walletAmount);
    const seed = ethers.parseUnits("10000", 18);
    const poolAddress = await pool.getAddress();
    await tokenA.approve(poolAddress, seed);
    await tokenB.approve(poolAddress, seed);
    await pool.addLiquidity(seed, seed, seed, seed, deployer.address, await deadline());
    return { deployer, alice, bob, tokenA, tokenB, pool, seed, poolAddress };
  }

  async function deadline() {
    const block = await ethers.provider.getBlock("latest");
    return block.timestamp + 3600;
  }

  async function approve(token, signer, pool, amount) {
    await token.connect(signer).approve(await pool.getAddress(), amount);
  }

  it("deploys fixed one-million-token TKA and TKB supplies with 18 decimals", async function () {
    const { deployer, tokenA, tokenB } = await fixture();
    expect(await tokenA.name()).to.equal("TokenA");
    expect(await tokenA.symbol()).to.equal("TKA");
    expect(await tokenA.decimals()).to.equal(18);
    expect(await tokenA.totalSupply()).to.equal(ethers.parseUnits("1000000", 18));
    expect(await tokenB.name()).to.equal("TokenB");
    expect(await tokenB.symbol()).to.equal("TKB");
    expect(await tokenB.decimals()).to.equal(18);
    expect(await tokenB.totalSupply()).to.equal(ethers.parseUnits("1000000", 18));
    expect(await tokenA.balanceOf(deployer.address)).to.equal(ethers.parseUnits("989000", 18));
  });

  it("rejects zero, identical, and non-contract token addresses", async function () {
    const [, alice] = await ethers.getSigners();
    const TokenA = await ethers.getContractFactory("TokenA");
    const tokenA = await TokenA.deploy();
    const TokenB = await ethers.getContractFactory("TokenB");
    const tokenB = await TokenB.deploy();
    const Pool = await ethers.getContractFactory("LiquidityPool");

    await expect(Pool.deploy(ethers.ZeroAddress, await tokenB.getAddress()))
      .to.be.revertedWith("LiquidityPool: zero token");
    await expect(Pool.deploy(await tokenA.getAddress(), await tokenA.getAddress()))
      .to.be.revertedWith("LiquidityPool: identical tokens");
    await expect(Pool.deploy(alice.address, await tokenB.getAddress()))
      .to.be.revertedWith("LiquidityPool: token has no code");
  });

  it("lets the token owner mint demo tokens and emits a Mint event", async function () {
    const { deployer, alice, tokenA } = await fixture();
    const amount = ethers.parseUnits("25", 18);
    await expect(tokenA.mint(alice.address, amount))
      .to.emit(tokenA, "Mint")
      .withArgs(alice.address, amount);
    expect(await tokenA.balanceOf(alice.address)).to.equal(ethers.parseUnits("1025", 18));
    expect(await tokenA.totalSupply()).to.equal(ethers.parseUnits("1000025", 18));
    expect(await tokenA.owner()).to.equal(deployer.address);
  });

  it("rejects minting by a non-owner", async function () {
    const { alice, bob, tokenB } = await fixture();
    await expect(tokenB.connect(alice).mint(bob.address, 1n))
      .to.be.revertedWithCustomError(tokenB, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
  });

  it("emits standard ERC-20 Transfer and Approval events", async function () {
    const { deployer, alice, tokenA, poolAddress } = await fixture();
    await expect(tokenA.transfer(alice.address, 1n))
      .to.emit(tokenA, "Transfer")
      .withArgs(deployer.address, alice.address, 1n);
    await expect(tokenA.approve(poolAddress, 25n))
      .to.emit(tokenA, "Approval")
      .withArgs(deployer.address, poolAddress, 25n);
  });

  it("adds initial liquidity and mints transferable NLP shares", async function () {
    const { deployer, pool, seed } = await fixture();
    expect(await pool.reserveA()).to.equal(seed);
    expect(await pool.reserveB()).to.equal(seed);
    expect(await pool.symbol()).to.equal("NLP");
    expect(await pool.balanceOf(deployer.address)).to.equal(seed - 1000n);
    expect(await pool.balanceOf(await pool.LOCKED_LIQUIDITY())).to.equal(1000n);
  });

  it("returns reserves and price impact through the specified view methods", async function () {
    const { pool, seed } = await fixture();
    const amountIn = ethers.parseUnits("10", 18);
    const reserves = await pool.getReserves();
    expect(reserves[0]).to.equal(seed);
    expect(reserves[1]).to.equal(seed);
    expect(await pool.getPriceImpact(amountIn, true)).to.equal(
      await pool.getPriceImpactBps(amountIn, true)
    );
  });

  it("adds later deposits at the reserve ratio and mints proportional shares", async function () {
    const { alice, tokenA, tokenB, pool } = await fixture();
    const amount = ethers.parseUnits("100", 18);
    await approve(tokenA, alice, pool, amount);
    await approve(tokenB, alice, pool, amount);
    await expect(pool.connect(alice).addLiquidity(amount, amount, amount, amount, alice.address, await deadline()))
      .to.emit(pool, "LiquidityAdded").withArgs(alice.address, alice.address, amount, amount, amount);
    expect(await pool.balanceOf(alice.address)).to.equal(amount);
  });

  it("swaps TKA for TKB using the 997/1000 formula and updates reserves", async function () {
    const { alice, tokenA, tokenB, pool, seed } = await fixture();
    const amountIn = ethers.parseUnits("10", 18);
    const expectedOut = amountIn * 997n * seed / (seed * 1000n + amountIn * 997n);
    await approve(tokenA, alice, pool, amountIn);
    await expect(pool.connect(alice).swapAforB(amountIn, expectedOut, alice.address, await deadline()))
      .to.emit(pool, "Swap")
      .withArgs(alice.address, alice.address, await tokenA.getAddress(), amountIn, expectedOut, amountIn * 3n / 1000n, await pool.getPriceImpactBps(amountIn, true));
    expect(await tokenB.balanceOf(alice.address)).to.equal(ethers.parseUnits("1000", 18) + expectedOut);
    expect(await pool.reserveA()).to.equal(seed + amountIn);
    expect(await pool.reserveB()).to.equal(seed - expectedOut);
    expect(await pool.reserveA() * await pool.reserveB()).to.be.gte(seed * seed);
  });

  it("swaps TKB for TKA", async function () {
    const { alice, tokenA, tokenB, pool, seed } = await fixture();
    const amountIn = ethers.parseUnits("17", 18);
    const expectedOut = amountIn * 997n * seed / (seed * 1000n + amountIn * 997n);
    await approve(tokenB, alice, pool, amountIn);
    await expect(pool.connect(alice).swapBforA(amountIn, expectedOut, alice.address, await deadline()))
      .to.emit(pool, "Swap").withArgs(alice.address, alice.address, await tokenB.getAddress(), amountIn, expectedOut, amountIn * 3n / 1000n, await pool.getPriceImpactBps(amountIn, false));
    expect(await tokenA.balanceOf(alice.address)).to.equal(ethers.parseUnits("1000", 18) + expectedOut);
    expect(await pool.reserveA()).to.equal(seed - expectedOut);
    expect(await pool.reserveB()).to.equal(seed + amountIn);
  });

  it("burns the caller's LP Tokens and returns both assets pro-rata without LP approval", async function () {
    const { deployer, tokenA, tokenB, pool } = await fixture();
    const poolAddress = await pool.getAddress();
    const [reserveA, reserveB, supply, lpBalance, walletA, walletB] = await Promise.all([
      pool.reserveA(),
      pool.reserveB(),
      pool.totalSupply(),
      pool.balanceOf(deployer.address),
      tokenA.balanceOf(deployer.address),
      tokenB.balanceOf(deployer.address),
    ]);
    const liquidity = lpBalance / 4n;
    const expectedA = liquidity * reserveA / supply;
    const expectedB = liquidity * reserveB / supply;
    expect(await pool.allowance(deployer.address, poolAddress)).to.equal(0n);
    await expect(pool.removeLiquidity(liquidity, expectedA, expectedB, deployer.address, await deadline()))
      .to.emit(pool, "LiquidityRemoved").withArgs(deployer.address, deployer.address, expectedA, expectedB, liquidity);
    expect(await tokenA.balanceOf(deployer.address)).to.equal(walletA + expectedA);
    expect(await tokenB.balanceOf(deployer.address)).to.equal(walletB + expectedB);
    expect(await pool.reserveA()).to.equal(reserveA - expectedA);
    expect(await pool.reserveB()).to.equal(reserveB - expectedB);
    expect(await pool.totalSupply()).to.equal(supply - liquidity);
    expect(await pool.balanceOf(deployer.address)).to.equal(lpBalance - liquidity);
  });

  it("keeps the 0.3% fee in the pool and reports it in the swap event", async function () {
    const { alice, tokenA, pool, seed } = await fixture();
    const amountIn = ethers.parseUnits("25", 18);
    const fee = amountIn * 3n / 1000n;
    const expectedOut = amountIn * 997n * seed / (seed * 1000n + amountIn * 997n);
    await approve(tokenA, alice, pool, amountIn);
    await expect(pool.connect(alice).swapAforB(amountIn, expectedOut, alice.address, await deadline()))
      .to.emit(pool, "Swap").withArgs(alice.address, alice.address, await tokenA.getAddress(), amountIn, expectedOut, fee, await pool.getPriceImpactBps(amountIn, true));
    expect(await pool.reserveA()).to.equal(seed + amountIn);
  });

  it("quotes output and price impact, with larger swaps causing more impact", async function () {
    const { pool, seed } = await fixture();
    const small = ethers.parseUnits("1", 18);
    const large = ethers.parseUnits("500", 18);
    const smallOut = await pool.getAmountOut(small, true);
    const largeOut = await pool.getAmountOut(large, true);
    expect(smallOut).to.equal(small * 997n * seed / (seed * 1000n + small * 997n));
    expect(await pool.getPriceImpactBps(large, true)).to.be.gt(await pool.getPriceImpactBps(small, true));
    expect(await pool.getPriceImpactBps(large, true)).to.be.gt(300n);
  });

  it("reverts when the wallet balance is insufficient", async function () {
    const { bob, tokenA, pool } = await fixture();
    const amount = ethers.parseUnits("1", 18);
    await approve(tokenA, bob, pool, amount);
    await expect(pool.connect(bob).swapAforB(amount, 0, bob.address, await deadline()))
      .to.be.revertedWithCustomError(tokenA, "ERC20InsufficientBalance");
  });

  it("reverts add liquidity when the wallet does not hold enough of either token", async function () {
    const { alice, tokenA, tokenB, pool } = await fixture();
    const amount = ethers.parseUnits("1001", 18);
    await approve(tokenA, alice, pool, amount);
    await approve(tokenB, alice, pool, amount);

    await expect(pool.connect(alice).addLiquidity(
      amount, amount, amount, amount, alice.address, await deadline()
    )).to.be.revertedWithCustomError(tokenA, "ERC20InsufficientBalance");
    expect(await tokenA.balanceOf(alice.address)).to.equal(ethers.parseUnits("1000", 18));
    expect(await pool.reserveA()).to.equal(ethers.parseUnits("10000", 18));
  });

  it("reverts when the user has not approved the pool", async function () {
    const { alice, tokenA, pool } = await fixture();
    const amount = ethers.parseUnits("1", 18);
    await expect(pool.connect(alice).swapAforB(amount, 0, alice.address, await deadline()))
      .to.be.revertedWithCustomError(tokenA, "ERC20InsufficientAllowance");
  });

  it("reverts when the pool has no reserves", async function () {
    const { tokenA, tokenB } = await fixture();
    const Pool = await ethers.getContractFactory("LiquidityPool");
    const emptyPool = await Pool.deploy(await tokenA.getAddress(), await tokenB.getAddress());
    await expect(emptyPool.getAmountOut(1, true)).to.be.revertedWith("LiquidityPool: empty pool");
    await expect(emptyPool.swapAforB(1, 0, (await ethers.getSigners())[0].address, await deadline()))
      .to.be.revertedWith("LiquidityPool: empty pool");
  });

  it("reverts when slippage exceeds the minimum output", async function () {
    const { alice, tokenA, pool } = await fixture();
    const amount = ethers.parseUnits("1", 18);
    await approve(tokenA, alice, pool, amount);
    await expect(pool.connect(alice).swapAforB(amount, amount, alice.address, await deadline()))
      .to.be.revertedWith("LiquidityPool: slippage");
  });

  it("reverts when a swap amount is zero", async function () {
    const { alice, pool } = await fixture();
    await expect(pool.connect(alice).swapAforB(0, 0, alice.address, await deadline()))
      .to.be.revertedWith("LiquidityPool: zero input");
  });

  it("reverts if a wallet tries to burn LP shares it does not own", async function () {
    const { alice, pool } = await fixture();
    await expect(pool.connect(alice).removeLiquidity(ethers.parseUnits("1", 18), 0, 0, alice.address, await deadline()))
      .to.be.revertedWithCustomError(pool, "ERC20InsufficientBalance");
  });

  it("reverts after a transaction deadline has expired", async function () {
    const { alice, tokenA, pool } = await fixture();
    const amount = ethers.parseUnits("1", 18);
    await approve(tokenA, alice, pool, amount);
    await expect(pool.connect(alice).swapAforB(amount, 0, alice.address, 1))
      .to.be.revertedWith("LiquidityPool: expired");
  });
});
