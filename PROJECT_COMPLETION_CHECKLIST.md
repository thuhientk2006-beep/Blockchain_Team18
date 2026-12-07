# NEXSWAP Team 18 — Project Completion Checklist

**Ngày kiểm tra:** 07-12-2026 (Asia/Saigon)<br>
**Evidence basis:** source hiện tại, kết quả compile/test/build và các báo cáo được sinh trong working tree. PASS chỉ áp dụng cho phần đã có bằng chứng được ghi bên dưới.

| Requirement | Status | Evidence |
|---|---|---|
| ERC-20 Tokens | PASS | contracts/TokenA.sol và TokenB.sol dùng ERC20/Ownable, symbol TKA/TKB, 18 decimals; compile và test deploy/owner mint thành công. |
| Liquidity Pool | PASS | contracts/LiquidityPool.sol triển khai cặp token, reserves, quote/sync; test pool và invariant thành công. |
| LP Tokens | PASS | NLP là share ERC-20 của pool; test mint, transfer, proportional issuance và burn khi rút. |
| Add Liquidity | PASS | Test initial/proportional deposit và kiểm tra insufficient balance/allowance, minimum, deadline. |
| Remove Liquidity | PASS | Test trả hai token theo tỷ lệ, burn LP và revert nếu caller không đủ LP. |
| Token Swap | PASS | Có TKA→TKB và TKB→TKA; cả hai hướng được automated test. |
| 0.3% Fee | PASS | Công thức 997/1000; test xác nhận fee được tính/giữ lại và báo qua Swap event. |
| Price Impact | PASS | Frontend dùng reserve snapshot/quote, hiển thị spot price trước/sau và so sánh trade size; test lớn hơn reserve ratio gây impact cao hơn; build frontend thành công. Live RPC hiện chưa xác minh. |
| Automated Tests | PASS | Lần chạy npm.cmd test: 29 passed, 0 failed, 0 pending; Mocha 1,514 ms; báo cáo tạo 2026-12-07T15:13:21.777Z. |
| Three Failure Cases | PASS | Expected revert được xác nhận: thiếu balance khi add liquidity; zero swap input; amountOutMin cao hơn output. |
| Gas Analysis | PASS | reports/gas-report.json/GAS_ANALYSIS.md lấy gasUsed, status, gas price từ mined transaction receipts trong Hardhat in-process EVM. |
| Security | FAIL | SafeERC20, ReentrancyGuard, Ownable, slippage/deadline và validation có trong source/test; tuy vậy commit công khai đầu tiên chứa mnemonic Ganache cố định. Không coi lịch sử credential đã xử lý. |
| README | PASS | README có overview, team, architecture, contract/token/AMM, cài đặt, Ganache, MetaMask, deploy, frontend, test, gas và project structure; lệnh đã đối chiếu package scripts. |
| 4–6 Page Report | FAIL | docs/PROJECT_REPORT.md có 2,277 từ nhưng chưa render/xác minh. docs/NEXSWAP_Project_Report.docx có 2,018 từ, thiếu mã thành viên và số liệu cũ; NEXSWAP_Team18.docx có 2,075 từ, metadata Word ghi 7 trang và còn số liệu test/gas cũ. |
| Contract Diagrams | PASS | docs/ARCHITECTURE.md có sáu sơ đồ Mermaid đúng nhóm yêu cầu; chưa kiểm tra render trực quan. |
| Team Members | PASS | README.md, docs/PROJECT_REPORT.md, docs/PRESENTATION_QA.md đều ghi đúng tên và mã: Nguyễn Thị Thu Hiền — 30201456491; Nguyễn Thị Thanh Thảo — 30201456500. |
| Solidity Compile | PASS | npm.cmd run compile thành công với solc 0.8.26. |
| Frontend Build | PASS | npm.cmd run build:frontend thành công; có cảnh báo bundle >500 kB và use-client directives. |
| Live Ganache / Deployment Addresses | NOT VERIFIED | RPC http://127.0.0.1:7545 từ chối kết nối; địa chỉ trong ignored deployment.json chưa thể đối chiếu bytecode/pool pair. |
| Git Secret Hygiene | FAIL | Working tree hiện không có match dạng private key trong tracked source theo kiểm tra path-only; hai instance Ganache 7.9.2 mới sinh tài khoản đầu tiên khác nhau khi không truyền seed; lịch sử public vẫn giữ mnemonic cố định của commit đầu tiên. |
| 10-minute Demo Rehearsal | NOT VERIFIED | docs/DEMO_SCRIPT.md không bị sửa và không được chạy theo chỉ dẫn; chưa có rehearsal runtime. |

## Gas usage từ receipt

Mọi receipt dưới đây có status 1 trong lần chạy gas test mới nhất:

| Function | Gas Used | Transaction Status |
|---|---:|---|
| Deploy TokenA | 694,157 | success (1) |
| Deploy TokenB | 694,157 | success (1) |
| Deploy LiquidityPool | 1,913,863 | success (1) |
| Add Liquidity | 221,616 | success (1) |
| Remove Liquidity | 87,367 | success (1) |
| Swap TKA → TKB | 79,258 | success (1) |
| Swap TKB → TKA | 79,391 | success (1) |

Nguồn: GAS_ANALYSIS.md và reports/gas-report.json; môi trường là Hardhat in-process EVM. reports/deployment-gas.json còn giữ số deployment Ganache cũ và chưa có receipt/hash để đối chiếu.

## Phần còn thiếu và thứ tự ưu tiên

1. **P0 — Xử lý mnemonic lịch sử:** coi tài khoản dẫn xuất là bị lộ/test-only; không tái sử dụng. Lịch sử GitHub chưa được rewrite/push.
2. **P0 — Xác minh deployment thực:** bật Ganache, kiểm tra chainId=1337, code cho TokenA/TokenB/Pool, liên kết pool token pair, rồi smoke test frontend và MetaMask.
3. **P1 — Render báo cáo:** xác nhận 4–6 trang, đồng bộ DOCX cũ với Markdown hiện tại và kiểm tra trực quan sơ đồ.
4. **P1 — Cập nhật deployment-gas.json:** chỉ ghi lại từ deployment receipt mới; không suy diễn từ test gas.
5. **P2 — Rehearsal demo:** nhóm tự rehearsal kịch bản 10 phút trên môi trường đích; file kịch bản được giữ nguyên trong lần làm việc này.

Các thay đổi được xuất bản lên GitHub theo yêu cầu cập nhật tiếp theo của người dùng. Không tạo/sửa/chạy docs/DEMO_SCRIPT.md.
