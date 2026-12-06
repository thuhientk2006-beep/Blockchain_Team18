# Sơ đồ kiến trúc NEXSWAP

## Thành phần

- Giao diện React/Vite đọc trạng thái, reserve, số dư và event từ địa chỉ hợp đồng cùng ABI trong frontend/public/deployment.json.
- ethers.js v6 định dạng số ERC-20 theo decimals. Kết nối đọc dùng RPC Ganache. Giao dịch dùng signer MetaMask để người dùng xem và xác nhận.
- Ganache Quickstart cung cấp EVM local, JSON-RPC tại 127.0.0.1:7545, Chain ID 1337 và Network ID 5777.
- TokenA và TokenB là ERC-20. LiquidityPool phát hành NLP, giữ reserve và xử lý thêm/rút thanh khoản cùng hai hướng swap.
- Hardhat chạy bộ test trên EVM riêng; reporter ghi test-results và gas-report thực tế để frontend hiển thị.

## Sơ đồ

    Người dùng
        │ nhập lệnh và xem số liệu
        ▼
    React + Vite
        │ ethers.js v6
        ├── đọc trạng thái qua JSON-RPC ───────────────┐
        │                                               │
        └── yêu cầu MetaMask ký giao dịch               ▼
                                                Ganache Local
                                                chain ID 1337
                                                     │
                                  ┌──────────────────┴─────────────────┐
                                  ▼                                    ▼
                             TokenA / TKA                        TokenB / TKB
                                  └──────────────────┬─────────────────┘
                                                     ▼
                                   LiquidityPool / NLP
                                                     │
                                  reserves, quotes, events, receipts

## Luồng swap

1. Frontend đọc reserve và số dư từ chain, sau đó tính báo giá, phí, price impact và minimum received.
2. Người dùng xác nhận kết nối ví và đúng chain. Frontend kiểm tra số lượng dương, số dư và allowance.
3. Nếu allowance thấp, MetaMask yêu cầu ký approve đúng số lượng cần dùng. Frontend chờ approve mine trước khi tiếp tục.
4. MetaMask yêu cầu xác nhận swap. Hợp đồng kiểm tra deadline và minimum output, nhận token đầu vào, chuyển đầu ra, cập nhật reserve và phát event.
5. Sau khi receipt thành công, giao diện đọc lại số dư và reserve; lịch sử được tổng hợp từ event trên chain.

Trang simulator chỉ tính trên reserve hiện đọc được, không gửi giao dịch. Báo cáo test/gas là dữ liệu của lần chạy Hardhat được ghi trong JSON, không phải receipt từ giao dịch người dùng.

## Sơ đồ hợp đồng

    Người dùng
       │ approve TKA/TKB; gửi giao dịch add, remove hoặc swap
       ▼
    LiquidityPool (ERC-20 NLP, ReentrancyGuard)
       ├── immutable tokenA ──► TokenA (ERC-20, Ownable)
       ├── immutable tokenB ──► TokenB (ERC-20, Ownable)
       ├── giữ reserveA và reserveB; tính phí swap 0,3%
       └── phát NLP; ghi LiquidityAdded / LiquidityRemoved / Swap / Sync

TokenA và TokenB cấp nguồn cung ban đầu khi deploy; owner của bản source hiện tại có thể mint thêm. Pool gọi `transferFrom` để nhận token đã approve và `transfer` để trả token khi swap hoặc rút thanh khoản. NLP là token LP của pool.
