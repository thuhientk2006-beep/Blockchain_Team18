// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";

/// @title NEXSWAP Liquidity Pool
/// @notice A two-token x*y=k AMM with proportional LP shares and a 0.30% swap fee.
/// @dev Intended for ordinary ERC-20 tokens without rebasing or transfer taxes.
contract LiquidityPool is ERC20, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant FEE_NUMERATOR = 997;
    uint256 public constant FEE_DENOMINATOR = 1000;
    uint256 public constant MINIMUM_LIQUIDITY = 1000;
    address public constant LOCKED_LIQUIDITY = address(0x000000000000000000000000000000000000dEaD);

    IERC20 public immutable tokenA;
    IERC20 public immutable tokenB;
    uint256 public reserveA;
    uint256 public reserveB;

    event Sync(uint256 reserveA, uint256 reserveB);
    event LiquidityAdded(address indexed provider, address indexed recipient, uint256 amountA, uint256 amountB, uint256 liquidity);
    event LiquidityRemoved(address indexed provider, address indexed recipient, uint256 amountA, uint256 amountB, uint256 liquidity);
    event Swap(
        address indexed sender,
        address indexed recipient,
        address indexed tokenIn,
        uint256 amountIn,
        uint256 amountOut,
        uint256 feeAmount,
        uint256 priceImpactBps
    );

    modifier beforeDeadline(uint256 deadline) {
        require(block.timestamp <= deadline, "LiquidityPool: expired");
        _;
    }

    constructor(address tokenA_, address tokenB_) ERC20("NEXSWAP Liquidity", "NLP") {
        require(tokenA_ != address(0) && tokenB_ != address(0), "LiquidityPool: zero token");
        require(tokenA_ != tokenB_, "LiquidityPool: identical tokens");
        require(tokenA_.code.length > 0 && tokenB_.code.length > 0, "LiquidityPool: token has no code");
        tokenA = IERC20(tokenA_);
        tokenB = IERC20(tokenB_);
    }

    /// @notice Return both current token reserves in TKA, TKB order.
    function getReserves() external view returns (uint256 reserveA_, uint256 reserveB_) {
        return (reserveA, reserveB);
    }

    /// @notice Deposit assets at the current pool ratio and mint LP shares to `to`.
    function addLiquidity(
        uint256 amountADesired,
        uint256 amountBDesired,
        uint256 amountAMin,
        uint256 amountBMin,
        address to,
        uint256 deadline
    ) external nonReentrant beforeDeadline(deadline) returns (uint256 amountA, uint256 amountB, uint256 liquidity) {
        require(to != address(0) && to != address(this), "LiquidityPool: invalid recipient");
        require(amountADesired > 0 && amountBDesired > 0, "LiquidityPool: zero deposit");

        uint256 supply = totalSupply();
        uint256 currentA = reserveA;
        uint256 currentB = reserveB;
        if (supply == 0) {
            amountA = amountADesired;
            amountB = amountBDesired;
        } else {
            require(currentA > 0 && currentB > 0, "LiquidityPool: invalid reserves");
            uint256 amountBOptimal = (amountADesired * currentB) / currentA;
            if (amountBOptimal <= amountBDesired) {
                amountA = amountADesired;  
                amountB = amountBOptimal;
            } else {
                amountA = (amountBDesired * currentA) / currentB;
                amountB = amountBDesired;
            }
        }

        require(amountA >= amountAMin && amountB >= amountBMin, "LiquidityPool: slippage");
        _transferInExact(tokenA, amountA);
        _transferInExact(tokenB, amountB);

        if (supply == 0) {
            uint256 root = Math.sqrt(amountA * amountB);
            require(root > MINIMUM_LIQUIDITY, "LiquidityPool: liquidity too small");
            _mint(LOCKED_LIQUIDITY, MINIMUM_LIQUIDITY);
            liquidity = root - MINIMUM_LIQUIDITY;
        } else {
            liquidity = Math.min((amountA * supply) / currentA, (amountB * supply) / currentB);
        }
        require(liquidity > 0, "LiquidityPool: insufficient liquidity minted");
        _mint(to, liquidity);
        _updateReserves();
        emit LiquidityAdded(msg.sender, to, amountA, amountB, liquidity);
    }

    /// @notice Burn the caller's LP shares and return their pro-rata reserve share.
    function removeLiquidity(uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountA, uint256 amountB)
    {
        require(to != address(0) && to != address(this), "LiquidityPool: invalid recipient");
        require(liquidity > 0, "LiquidityPool: zero liquidity");
        uint256 supply = totalSupply();
        require(supply > 0, "LiquidityPool: no supply");
        amountA = (liquidity * reserveA) / supply;
        amountB = (liquidity * reserveB) / supply;
        require(amountA >= amountAMin && amountB >= amountBMin, "LiquidityPool: slippage");
        require(amountA > 0 && amountB > 0, "LiquidityPool: insufficient amounts");

        _burn(msg.sender, liquidity);
        tokenA.safeTransfer(to, amountA);
        tokenB.safeTransfer(to, amountB);
        _updateReserves();
        emit LiquidityRemoved(msg.sender, to, amountA, amountB, liquidity);
    }

    function swapAforB(uint256 amountAIn, uint256 amountBOutMin, address to, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountBOut)
    {
        return _swap(tokenA, tokenB, amountAIn, amountBOutMin, to);
    }

    function swapBforA(uint256 amountBIn, uint256 amountAOutMin, address to, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountAOut)
    {
        return _swap(tokenB, tokenA, amountBIn, amountAOutMin, to);
    }

    /// @notice Backwards-compatible aliases for existing clients.
    function swapAForB(uint256 amountAIn, uint256 amountBOutMin, address to, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountBOut)
    {
        return _swap(tokenA, tokenB, amountAIn, amountBOutMin, to);
    }

    function swapBForA(uint256 amountBIn, uint256 amountAOutMin, address to, uint256 deadline)
        external nonReentrant beforeDeadline(deadline) returns (uint256 amountAOut)
    {
        return _swap(tokenB, tokenA, amountBIn, amountAOutMin, to);
    }

    /// @notice Quote exact-input output for the selected direction (true means TKA to TKB).
    function getAmountOut(uint256 amountIn, bool aForB) public view returns (uint256 amountOut) {
        require(amountIn > 0, "LiquidityPool: zero input");
        uint256 reserveIn = aForB ? reserveA : reserveB;
        uint256 reserveOut = aForB ? reserveB : reserveA;
        require(reserveIn > 0 && reserveOut > 0, "LiquidityPool: empty pool");
        uint256 amountInWithFee = amountIn * FEE_NUMERATOR;
        amountOut = (amountInWithFee * reserveOut) / (reserveIn * FEE_DENOMINATOR + amountInWithFee);
        require(amountOut > 0, "LiquidityPool: zero output");
    }

    /// @notice Return price impact in basis points, including the 0.30% fee.
    function getPriceImpact(uint256 amountIn, bool aForB) external view returns (uint256) {
        return _getPriceImpactBps(amountIn, aForB);
    }

    /// @notice Backwards-compatible alias for existing clients.
    function getPriceImpactBps(uint256 amountIn, bool aForB) external view returns (uint256) {
        return _getPriceImpactBps(amountIn, aForB);
    }

    function _getPriceImpactBps(uint256 amountIn, bool aForB) private view returns (uint256) {
        uint256 amountOut = getAmountOut(amountIn, aForB);
        uint256 reserveIn = aForB ? reserveA : reserveB;
        uint256 reserveOut = aForB ? reserveB : reserveA;
        uint256 spotOutput = (amountIn * reserveOut) / reserveIn;
        if (spotOutput <= amountOut) return 0;
        return ((spotOutput - amountOut) * 10_000) / spotOutput;
    }

    function _swap(IERC20 input, IERC20 output, uint256 amountIn, uint256 amountOutMin, address to)
        private returns (uint256 amountOut)
    {
        require(amountIn > 0, "LiquidityPool: zero input");
        require(to != address(0) && to != address(this), "LiquidityPool: invalid recipient");
        bool aForB = address(input) == address(tokenA);
        require(aForB || address(input) == address(tokenB), "LiquidityPool: invalid token");
        uint256 reserveIn = aForB ? reserveA : reserveB;
        uint256 reserveOut = aForB ? reserveB : reserveA;
        require(reserveIn > 0 && reserveOut > 0, "LiquidityPool: empty pool");

        _transferInExact(input, amountIn);
        uint256 amountInWithFee = amountIn * FEE_NUMERATOR;
        amountOut = (amountInWithFee * reserveOut) / (reserveIn * FEE_DENOMINATOR + amountInWithFee);
        require(amountOut > 0, "LiquidityPool: zero output");
        require(amountOut >= amountOutMin, "LiquidityPool: slippage");
        require(amountOut < reserveOut, "LiquidityPool: insufficient reserve");

        uint256 spotOutput = (amountIn * reserveOut) / reserveIn;
        uint256 impactBps = spotOutput > amountOut ? ((spotOutput - amountOut) * 10_000) / spotOutput : 0;
        uint256 feeAmount = (amountIn * (FEE_DENOMINATOR - FEE_NUMERATOR)) / FEE_DENOMINATOR;
        output.safeTransfer(to, amountOut);
        _updateReserves();
        emit Swap(msg.sender, to, address(input), amountIn, amountOut, feeAmount, impactBps);
    }

    function _transferInExact(IERC20 token, uint256 amount) private {
        uint256 beforeBalance = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        require(token.balanceOf(address(this)) - beforeBalance == amount, "LiquidityPool: unsupported token");
    }

    function _updateReserves() private {
        reserveA = tokenA.balanceOf(address(this));
        reserveB = tokenB.balanceOf(address(this));
        emit Sync(reserveA, reserveB);
    }
}
