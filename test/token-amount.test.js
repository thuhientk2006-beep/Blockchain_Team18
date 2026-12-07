const { expect } = require("chai");

describe("Frontend token amount parsing", function () {
  let parseTokenAmount;
  let formatTokenInput;
  let fmt;
  let amountAtPercent;
  let invertFixed;
  let formatExchangeRate;

  before(async function () {
    ({ parseTokenAmount, formatTokenInput, fmt, amountAtPercent, invertFixed, formatExchangeRate } = await import("../frontend/src/utils.js"));
  });

  it("parses decimal input exactly instead of treating three decimals as grouping", function () {
    expect(parseTokenAmount("1.234", 18)).to.equal(1_234_000_000_000_000_000n);
    expect(parseTokenAmount("1,234", 18)).to.equal(1_234_000_000_000_000_000n);
  });

  it("uses the token's on-chain decimals and rejects excess precision", function () {
    expect(parseTokenAmount("1.2345", 6)).to.equal(1_234_500n);
    expect(() => parseTokenAmount("1.2345678", 6)).to.throw();
  });

  it("rejects ambiguous thousands separators instead of silently changing the amount", function () {
    expect(() => parseTokenAmount("1,234.56", 18)).to.throw("Do not use thousands separators");
  });

  it("formats and displays large LP Token values without Number precision loss", function () {
    const balance = 12_345_678_901_234_567_890_123_456_789_012_345n;
    expect(formatTokenInput(balance, 18)).to.equal("12345678901234567.890123456789012345");
    expect(fmt(balance, 6, 18)).to.equal("12,345,678,901,234,567.890123");
  });

  it("calculates 25%, 50%, 75%, and 100% of a large LP Token balance exactly", function () {
    const balance = 1_000_000_000_000_000_003n;
    expect(amountAtPercent(balance, 25)).to.equal(250_000_000_000_000_000n);
    expect(amountAtPercent(balance, 50)).to.equal(500_000_000_000_000_001n);
    expect(amountAtPercent(balance, 75)).to.equal(750_000_000_000_000_002n);
    expect(amountAtPercent(balance, 100)).to.equal(balance);
  });

  it("inverts a fixed-point pool price without converting token values to Number", function () {
    expect(invertFixed(500_000_000_000_000_000n)).to.equal(2_000_000_000_000_000_000n);
    expect(invertFixed(0n)).to.equal(0n);
  });

  it("formats the spot exchange rate using both tokens' decimals", function () {
    expect(formatExchangeRate(2_000_000n, 1_000_000n, 6, 6)).to.equal("2");
    expect(formatExchangeRate(2_000_000n, 1_000_000_000_000_000_000n, 18, 6)).to.equal("2");
    expect(formatExchangeRate(0n, 1n, 18, 18)).to.equal("—");
  });
});
