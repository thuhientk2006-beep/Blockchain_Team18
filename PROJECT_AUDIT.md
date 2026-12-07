# NEXSWAP Team 18 — Project 12 Audit

**Ngày audit:** 07-12-2026 (Asia/Saigon)<br>
**Đối tượng:** workspace hiện tại của Blockchain_Team18, branch main<br>
**Phạm vi:** đối chiếu mã nguồn, test, tài liệu và cấu hình với Project 12 – Simple Decentralized Exchange.<br>
**Giới hạn:** trong giai đoạn audit ban đầu không push GitHub; không chạy/sửa/tạo docs/DEMO_SCRIPT.md; không xóa file. Sau audit, người dùng yêu cầu cập nhật repository GitHub. Trạng thái runtime Ganache hiện tại không được suy ra từ tài liệu.

## File inventory đã rà soát

| Thư mục | File được kiểm kê |
|---|---|
| contracts | LiquidityPool.sol, TokenA.sol, TokenB.sol |
| frontend | index.html, public/deployment.example.json, public/gas-report.json, public/test-results.json, src/App.jsx, src/main.jsx, src/ProjectPages.jsx, src/styles.css, src/utils.js, vite.config.mjs |
| test | gas-report.test.js, LiquidityPool.test.js, token-amount.test.js |
| scripts | deploy.js, fund-eth-wallet.cjs, fund-wallet.js, seed-demo.js, test-results-reporter.js |
| docs | ARCHITECTURE.md, DEMO_SCRIPT.md, NEXSWAP_Project_Report.docx, PRESENTATION_QA.md, PROJECT_REPORT.md |
| reports | deployment-gas.json, gas-report.json, gas-report.md, test-results.json, test-results.md |
| Root deliverables | NEXSWAP_Team18.docx (được thêm trên remote commit 2f1a673) |

Các file root có liên quan được đối chiếu: README.md, SECURITY.md, GAS_ANALYSIS.md, TEST_RESULTS.md, package.json, hardhat.config.js, .gitignore, PROJECT_COMPLETION_CHECKLIST.md và NEXSWAP_Team18.docx. deployment.json là cấu hình local bị ignore, không phải deployment record đã xác minh.

## Bảng đối chiếu yêu cầu

| Requirement | File liên quan | Status | Evidence | Required Action |
|---|---|---|---|---|
| Kiểm kê contracts, frontend, test, scripts, docs, reports | Các file được liệt kê trong File inventory | PASS | Đã liệt kê từng file hiện có trong sáu thư mục yêu cầu và kiểm tra các file cấu hình/báo cáo liên quan. | Tiếp tục cập nhật inventory nếu thêm file sau audit. |
| Solidity 0.8.x, ERC-20 TKA/TKB | contracts/TokenA.sol, contracts/TokenB.sol, test/LiquidityPool.test.js | PASS | Hai contract dùng OpenZeppelin ERC20/Ownable, symbol TKA/TKB, 18 decimals và mint supply ban đầu; compile thành công với solc 0.8.26; test kiểm tra deploy và quyền mint. | Không còn thiếu chức năng theo yêu cầu; giữ ABI/deployment đồng bộ khi deploy. |
| LP Token, phân bổ theo đóng góp và burn khi rút | contracts/LiquidityPool.sol, test/LiquidityPool.test.js | PASS | Pool phát hành NLP; test initial/proportional liquidity, chuyển LP, rút theo tỷ lệ và burn LP. | Không còn thiếu cho luồng đã test. |
| AMM x*y=k và phí swap 0.3% | contracts/LiquidityPool.sol, frontend/src/utils.js, test/LiquidityPool.test.js | PASS | Công thức dùng 997/1000; fee giữ lại trong pool; test cả hướng swap, fee, product/reserves và quote. | Không còn thiếu cho luồng đã test. |
| Add Liquidity và kiểm tra số dư/allowance | contracts/LiquidityPool.sol, frontend/src/App.jsx, frontend/src/ProjectPages.jsx, test/LiquidityPool.test.js | PASS | Contract kiểm tra amount/deadline/minimum và SafeERC20 transfer; test initial và proportional deposit, thiếu balance/allowance. | Chưa xác nhận qua MetaMask trên Ganache đang chạy; xem mục kết nối bên dưới. |
| Remove Liquidity, LP burn, trả tài sản theo tỷ lệ | contracts/LiquidityPool.sol, frontend/src/App.jsx, frontend/src/ProjectPages.jsx, test/LiquidityPool.test.js | PASS | Test xác nhận burn LP và nhận hai tài sản theo tỷ lệ, kể cả trường hợp caller không sở hữu đủ LP bị revert. | Chưa xác nhận qua phiên MetaMask/Ganache hiện tại. |
| Swap hai chiều | contracts/LiquidityPool.sol, frontend/src/App.jsx, test/LiquidityPool.test.js | PASS | Có swapAforB và swapBforA; test cả hai hướng, reserve/balance và event. | Chưa xác nhận bằng giao dịch trên Ganache cấu hình hiện tại. |
| Price Impact, trước/sau, so sánh trade size, dữ liệu reserve | frontend/src/ProjectPages.jsx, frontend/src/utils.js, contracts/LiquidityPool.sol, test/LiquidityPool.test.js | PASS | Simulator nhận snapshot reserve, tính quote/impact cho nhiều tỷ lệ reserve, hiển thị spot price trước/sau và giải thích fee/đường cong; test xác nhận giao dịch lớn gây impact cao hơn. Frontend build thành công. | Live UI chưa được chạy với deployment đang cấu hình; kiểm tra thủ công sau khi Ganache và địa chỉ contract sẵn sàng. |
| Events và state updates | contracts/LiquidityPool.sol, contracts/TokenA.sol, contracts/TokenB.sol, test/LiquidityPool.test.js | PASS | Có LiquidityAdded, LiquidityRemoved, Swap, Sync; test kiểm tra event arguments và ERC-20 Transfer/Approval/Mint. | Không còn thiếu trong test hiện có. |
| Ownable/access control | contracts/TokenA.sol, contracts/TokenB.sol, test/LiquidityPool.test.js | PASS | Mint chỉ owner gọi được; test owner thành công và non-owner bị từ chối. | Lưu ý owner có thể tăng nguồn cung token demo; nêu rõ khi trình bày. |
| SafeERC20 và ReentrancyGuard | contracts/LiquidityPool.sol, test/LiquidityPool.test.js, SECURITY.md | PASS | Pool dùng SafeERC20, ReentrancyGuard và nonReentrant cho add/remove/swap; input transfer kiểm tra balance delta. | Đây không phải đánh giá bảo mật độc lập; không tuyên bố đã audit chuyên nghiệp. |
| Slippage, amountOutMin, deadline, input/address validation | contracts/LiquidityPool.sol, frontend/src/App.jsx, test/LiquidityPool.test.js | PASS | Contract kiểm tra min amount, output tối thiểu, deadline, zero amounts, recipient và token address; test slippage, amount 0, deadline và địa chỉ sai. | Front-running/sandwich vẫn có thể xảy ra trên public chain; min output/deadline chỉ giới hạn tác động. |
| Chạy toàn bộ automated tests | test/*, scripts/test-results-reporter.js, TEST_RESULTS.md, reports/test-results.json | PASS | Lệnh npm.cmd test chạy thực tế: 29 passed, 0 failed, 0 pending; thời lượng Mocha 1,514 ms; sinh báo cáo lúc 2026-12-07T15:13:21.777Z. | Chạy lại sau mọi thay đổi mã tiếp theo. |
| Ba failure cases bắt buộc | test/LiquidityPool.test.js, TEST_RESULTS.md | PASS | Ba test expected-revert đều pass: thiếu token khi add liquidity; swap amount bằng 0; amountOutMin lớn hơn output khả dụng. “Pass” nghĩa là revert mong đợi được xác nhận, không phải test suite có failure. | Không còn thiếu ba tình huống bắt buộc. |
| Compile Solidity | contracts/*, hardhat.config.js | PASS | npm.cmd run compile thành công: 1 Solidity file được compile; solc 0.8.26, optimizer 200 runs. | Không còn thiếu tại lần kiểm tra này. |
| Frontend build | frontend/*, package.json | PASS | npm.cmd run build:frontend thành công. Vite phát cảnh báo bundle JavaScript lớn hơn 500 kB và directive use client từ lucide-react; build vẫn hoàn tất. | Có thể tách/chunk bundle để giảm cảnh báo; không chặn build hiện tại. |
| Gas analysis lấy từ transaction receipts | test/gas-report.test.js, reports/gas-report.json, reports/gas-report.md, GAS_ANALYSIS.md | PASS | Test chờ mined receipts, ghi gasUsed/status/gas price và kiểm tra status=1; báo cáo mới lúc 2026-12-07T15:13:20.842Z. Đây là Hardhat in-process EVM, không phải phí dự đoán trên public chain. | Giữ nguyên provenance và chạy lại gas test nếu code đổi. |
| Gas của deployment-gas.json | scripts/deploy.js, reports/deployment-gas.json | NOT VERIFIED | File hiện lưu số từ deployment Ganache cũ (pool gas 1,906,811); file không có transaction hash/receipt đầy đủ để xác nhận nguồn với deployment hiện tại. Không thay số này bằng số mới suy đoán. | Khi có Ganache hoạt động, deploy lại có chủ đích và lưu số receipt hiện hành; sau đó phân biệt rõ report deployment với fixture gas report. |
| README: install, Ganache, MetaMask, deploy, frontend, tests | README.md, package.json, hardhat.config.js, scripts/deploy.js | PASS | README có các hướng dẫn và lệnh tương ứng package scripts; Ganache hiện tạo wallet mới mặc định. Nội dung lệnh đã đối chiếu với package/config, nhưng chưa chạy toàn bộ hướng dẫn trên máy sạch. | Xác nhận thủ công trên máy nộp bài sau khi có Ganache/MetaMask. |
| Báo cáo: nội dung, bảo mật, test, gas, sơ đồ | docs/PROJECT_REPORT.md, docs/ARCHITECTURE.md | PASS | Markdown hiện có 2,277 từ, các chương theo yêu cầu, bảng test/gas, chú thích hình và sáu khối Mermaid trong ARCHITECTURE.md. | Render cuối cùng để kiểm tra dàn trang và tính hợp lệ trực quan của sơ đồ. |
| Báo cáo 4–6 trang | docs/PROJECT_REPORT.md, docs/NEXSWAP_Project_Report.docx, NEXSWAP_Team18.docx | FAIL | Markdown hiện có 2,277 từ nhưng chưa render để xác nhận số trang. docs/NEXSWAP_Project_Report.docx trích xuất 2,018 từ, thiếu cả hai mã sinh viên và còn test/gas cũ. NEXSWAP_Team18.docx mới có 2,075 từ, Word app metadata ghi 7 trang, có mã thành viên nhưng còn test/gas cũ. Renderer Word thất bại vì thiếu Python dependency pdf2image; không tìm thấy LibreOffice/soffice/pandoc/PDF renderer thay thế. | Render và soát từng trang; đồng bộ tài liệu Word với Markdown hiện tại và chỉnh trong giới hạn 4–6 trang. Không tuyên bố đạt trước khi kiểm tra bản render. |
| Sáu sơ đồ bắt buộc | docs/ARCHITECTURE.md, docs/PROJECT_REPORT.md | PASS | Có đúng sáu sơ đồ Mermaid: kiến trúc hệ thống, quan hệ contract, add, remove, swap, constant-product. | Kiểm tra render trực quan cùng lần render báo cáo. |
| Tên và mã thành viên Team 18 | README.md, docs/PROJECT_REPORT.md, docs/PRESENTATION_QA.md | PASS | Cả ba tài liệu có Nguyễn Thị Thu Hiền — 30201456491 và Nguyễn Thị Thanh Thảo — 30201456500. | Giữ nguyên chính tả/mã sinh viên. |
| Kịch bản Live Demo 10 phút | docs/DEMO_SCRIPT.md | NOT VERIFIED | File có lịch thời gian đến mốc 10:00 theo kiểm tra tài liệu trước đó; theo yêu cầu người dùng, không chạy, không sửa và không tạo lại kịch bản trong lượt này. Chưa có bằng chứng rehearsal thực tế. | Nhóm tự rehearsal trên môi trường mục tiêu khi chủ động cho phép; file hiện không bị sửa. |
| Kết nối frontend/MetaMask, địa chỉ và bytecode deployment | frontend/src/App.jsx, frontend/vite.config.mjs, frontend/public/deployment.json (ignored), .env.example | NOT VERIFIED | RPC cấu hình http://127.0.0.1:7545 trả về không kết nối tại thời điểm audit. deployment.json là file local bị ignore; có ABI/địa chỉ nhưng không thể đọc bytecode hoặc đối chiếu cặp pool/token khi RPC offline. Không có bằng chứng giao dịch UI/MetaMask trên chain này. | Khởi động Ganache, xác minh chain ID 1337, eth_getCode cho cả ba địa chỉ, kiểm tra pool.tokenA/tokenB và chạy smoke test giao diện. Không công bố các địa chỉ là deployment đã xác minh trước bước này. |
| .gitignore và file build/local không được track | .gitignore, frontend/public/deployment.example.json, git ls-files | PASS | Ignore node_modules, artifacts, cache, coverage, .env, local deployment.json và frontend/dist; các đường dẫn này không xuất hiện trong danh sách file tracked. | Tiếp tục giữ deployment local và secrets ngoài Git. |
| Private key/credential trong working tree và lịch sử Git | .gitignore, package.json, Git history | FAIL | Quét path-only hiện tại không phát hiện chuỗi private-key 64 hex/PEM/private_key trong tracked source; nhưng commit công khai đầu tiên 4a477a2 có Ganache mnemonic cố định trong package.json. Bản working tree bỏ mnemonic tĩnh; hai instance Ganache 7.9.2 mới cho địa chỉ đầu tiên khác nhau khi không truyền seed. Lịch sử remote chưa được sửa. | Coi tài khoản tạo từ mnemonic lịch sử là bị lộ/test-only. Xoay mọi tài khoản/tài sản liên quan; xử lý lịch sử GitHub bằng quy trình có thẩm quyền trước khi phân phối, không push/rewrite trong audit này. |
| Không sửa/chạy DEMO_SCRIPT, không xóa file, không rewrite lịch sử | Git status, docs/DEMO_SCRIPT.md, Git history | PASS | docs/DEMO_SCRIPT.md không bị thay đổi hoặc thực thi; không có file bị xóa; lịch sử Git không bị rewrite. Người dùng sau đó đã yêu cầu cập nhật repository GitHub. | Giữ nguyên kịch bản và không rewrite lịch sử trong lần cập nhật này. |

## Gas receipt đã đo

Các số dưới đây được ghi từ receipt thực của test gas mới nhất; mọi transaction trong bảng có status 1:

| Function | Gas Used | Transaction Status |
|---|---:|---|
| Deploy TokenA | 694,157 | success (1) |
| Deploy TokenB | 694,157 | success (1) |
| Deploy LiquidityPool | 1,913,863 | success (1) |
| Add Liquidity | 221,616 | success (1) |
| Remove Liquidity | 87,367 | success (1) |
| Swap TKA → TKB | 79,258 | success (1) |
| Swap TKB → TKA | 79,391 | success (1) |

Nguồn: GAS_ANALYSIS.md và reports/gas-report.json. Đây là receipt từ Hardhat in-process EVM tại lần chạy test ghi trên, không phải benchmark trên Ganache đang hoạt động hoặc dự đoán phí mạng công khai.

## Ưu tiên hoàn thiện còn lại

1. **P0 — Git history hygiene:** mnemonic phát triển đã xuất hiện trong commit công khai; coi các tài khoản dẫn xuất là test-only và xử lý lịch sử/rotation theo quy trình được cho phép.
2. **P0 — Xác minh deployment:** chạy Ganache và đối chiếu chain ID, code tại ba địa chỉ, token pair và frontend/MetaMask. Hiện RPC offline nên kết nối thực tế chưa được chứng minh.
3. **P1 — Báo cáo Word/PDF:** render bản báo cáo, xác nhận 4–6 trang, sửa/sync DOCX cũ (thiếu thành viên và số liệu lỗi thời), kiểm tra trực quan cả sáu sơ đồ.
4. **P1 — Deployment gas artifact:** reports/deployment-gas.json là dữ liệu deployment cũ không có receipt/hash để xác minh; chỉ cập nhật bằng receipt mới.
5. **P2 — Rehearsal:** nhóm tự chạy thử kịch bản 10 phút trên Ganache/MetaMask; tác vụ này không được thực hiện trong lượt audit theo chỉ dẫn.

## Trạng thái công việc

Mã Solidity, Price Impact, test reporter và các tài liệu Markdown được bổ sung/cập nhật; compile, 29 automated tests và frontend build đã chạy thành công. Bản Word, deployment Ganache hiện tại, rehearsal demo và lịch sử mnemonic còn là các hạng mục chưa đóng. Các thay đổi workspace này được xuất bản lên GitHub theo chỉ đạo cập nhật tiếp theo của người dùng; lịch sử commit không bị rewrite.
