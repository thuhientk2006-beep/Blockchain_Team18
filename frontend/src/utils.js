import { parseUnits } from "ethers";

export function shortAddress(address) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "—";
}

export function fmt(value, places = 4, decimals = 18) {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "bigint") {
    const decimalPlaces = Math.max(0, Math.min(Math.trunc(places), Math.trunc(decimals)));
    const decimalCount = Math.trunc(decimals);
    if (!Number.isFinite(decimalPlaces) || !Number.isFinite(decimalCount) || decimalCount < 0 || decimalCount > 255) {
      return "—";
    }
    const raw = value < 0n ? -value : value;
    const unit = 10n ** BigInt(decimalCount);
    const scale = 10n ** BigInt(decimalPlaces);
    const rounded = (raw * scale + unit / 2n) / unit;
    const whole = (rounded / scale).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const fraction = decimalPlaces
      ? (rounded % scale).toString().padStart(decimalPlaces, "0").replace(/0+$/, "")
      : "";
    return `${value < 0n ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return number.toLocaleString("en-US", { maximumFractionDigits: places });
}

export function formatTokenInput(value, decimals = 18, places = decimals) {
  if (value === undefined || value === null) return "";
  const amount = BigInt(value);
  const decimalCount = Math.trunc(decimals);
  const displayPlaces = Math.max(0, Math.min(Math.trunc(places), decimalCount));
  if (decimalCount < 0 || decimalCount > 255) throw new Error("Token decimals are out of range.");
  const unit = 10n ** BigInt(decimalCount);
  const absolute = amount < 0n ? -amount : amount;
  const whole = (absolute / unit).toString();
  const fraction = decimalCount
    ? (absolute % unit).toString().padStart(decimalCount, "0").slice(0, displayPlaces).replace(/0+$/, "")
    : "";
  return `${amount < 0n ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

export function amountAtPercent(balance, percent) {
  const amount = BigInt(balance);
  const percentage = BigInt(percent);
  if (amount < 0n || percentage < 0n || percentage > 100n) {
    throw new Error("Balance must be non-negative and percentage must be between 0 and 100.");
  }
  return (amount * percentage) / 100n;
}

export function invertFixed(value, decimals = 18) {
  const amount = BigInt(value);
  const decimalCount = Math.trunc(decimals);
  if (decimalCount < 0 || decimalCount > 255) throw new Error("Fixed-point decimals are out of range.");
  if (amount <= 0n) return 0n;
  const scale = 10n ** BigInt(decimalCount);
  return (scale * scale) / amount;
}

/** Format a pool spot price as output-token units per input-token unit. */
export function formatExchangeRate(reserveOut, reserveIn, inputDecimals = 18, outputDecimals = 18, places = 6) {
  const numerator = BigInt(reserveOut ?? 0n);
  const denominator = BigInt(reserveIn ?? 0n);
  const inputScale = Math.trunc(inputDecimals);
  const outputScale = Math.trunc(outputDecimals);
  const precision = Math.max(0, Math.min(Math.trunc(places), 18));
  if (
    numerator <= 0n || denominator <= 0n ||
    !Number.isFinite(inputScale) || !Number.isFinite(outputScale) ||
    inputScale < 0 || inputScale > 255 || outputScale < 0 || outputScale > 255
  ) return "—";

  const scaledNumerator = numerator * (10n ** BigInt(inputScale + precision));
  const scaledDenominator = denominator * (10n ** BigInt(outputScale));
  return fmt(scaledNumerator / scaledDenominator, precision, precision);
}

function normalizeAmount(value) {
  const input = String(value ?? "").trim();
  if (!input) throw new Error("Enter a token amount greater than zero.");
  if ((input.match(/[.,]/g) || []).length > 1) {
    throw new Error("Do not use thousands separators in token amounts.");
  }
  if (!/^\d*(?:[.,]\d*)?$/.test(input) || !/\d/.test(input)) {
    throw new Error("Enter a number using digits and one decimal separator.");
  }

  // A single dot or comma always means a decimal separator. In particular,
  // `1.234` must remain 1.234 instead of being guessed to mean 1,234.
  const normalized = input.replace(",", ".");
  if (normalized.startsWith(".")) return `0${normalized}`;
  if (normalized.endsWith(".")) return normalized.slice(0, -1);
  return normalized;
}

export function parseTokenAmount(value, decimals = 18) {
  const normalized = normalizeAmount(value);
  const amount = parseUnits(normalized, decimals);
  if (amount <= 0n) throw new Error("Enter a token amount greater than zero.");
  return amount;
}

export function parseSlippageBps(value) {
  const input = String(value ?? "").trim().replace(",", ".");
  const percentage = Number(input);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 50) {
    throw new Error("Slippage must be between 0% and 50%.");
  }
  return BigInt(Math.round(percentage * 100));
}

export function integerSqrt(value) {
  if (value < 0n) throw new Error("Square root of a negative value");
  if (value < 2n) return value;
  let x0 = value / 2n;
  let x1 = (x0 + value / x0) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) / 2n;
  }
  return x0;
}

export function quoteLiquidity(amountA, amountB, reserveA, reserveB, supply) {
  if (!amountA || !amountB || amountA <= 0n || amountB <= 0n) {
    return { amountA: 0n, amountB: 0n, lp: 0n };
  }
  if (!supply || supply === 0n) {
    const root = integerSqrt(amountA * amountB);
    return { amountA, amountB, lp: root > 1000n ? root - 1000n : 0n };
  }
  if (!reserveA || !reserveB || reserveA === 0n || reserveB === 0n) {
    return { amountA: 0n, amountB: 0n, lp: 0n };
  }
  const optimalB = (amountA * reserveB) / reserveA;
  const usedA = optimalB <= amountB ? amountA : (amountB * reserveA) / reserveB;
  const usedB = optimalB <= amountB ? optimalB : amountB;
  const lp = [((usedA * supply) / reserveA), ((usedB * supply) / reserveB)].reduce((x, y) => (x < y ? x : y));
  return { amountA: usedA, amountB: usedB, lp };
}

export function quoteSwap(amountIn, reserveIn, reserveOut) {
  if (!amountIn || !reserveIn || !reserveOut || amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) {
    return { amountOut: 0n, impactBps: 0n };
  }
  const amountInWithFee = amountIn * 997n;
  const amountOut = (amountInWithFee * reserveOut) / (reserveIn * 1000n + amountInWithFee);
  const spotOutput = (amountIn * reserveOut) / reserveIn;
  const impactBps = spotOutput > amountOut ? ((spotOutput - amountOut) * 10_000n) / spotOutput : 0n;
  return { amountOut, impactBps };
}
