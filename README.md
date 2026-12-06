# NEXSWAP Project 12 Team 18

NEXSWAP là đồ án sàn giao dịch phi tập trung tối giản. Hai ERC-20 token TKA và TKB được hoán đổi qua pool thanh khoản dùng AMM x × y = k, thu phí 0,3% trên đầu vào. Frontend React/Vite đọc dữ liệu hợp đồng bằng ethers v6; giao dịch được ký trong MetaMask và gửi tới Ganache.

## Trạng thái hiện tại

Ganache Quickstart được xác nhận tại RPC http://127.0.0.1:7545: `eth_chainId` trả `0x539` (Chain ID 1337), `net_version` trả 5777, và Genesis Hash là `0x5cd8e9a6eeb0ec0ad3730b9b8690e279b3c10a93e1224991f94508ed6a59dc69`. File deployment trước đó trỏ tới RPC 8545; các địa chỉ cũ không có bytecode trên Quickstart. Hash Genesis cũ chưa được lưu để đối chiếu. NEXSWAP đã được triển khai lại trên Quickstart; `frontend/public/deployment.json` có địa chỉ và ABI mới. Block hiện tại thay đổi theo giao dịch Ganache.

TokenA và TokenB được cấp nguồn cung ban đầu khi triển khai. Hợp đồng có owner-only mint trong mã nguồn để phục vụ kiểm thử quyền truy cập; giao diện tập trung vào các thao tác AMM cốt lõi.

## Công nghệ

- Solidity 0.8.26, OpenZeppelin Contracts 5.0.2
- Hardhat 2.29.2, Ganache 7.9.2
- React 19.3.1, Vite 8.3.8, ethers 6.17.0
- Node.js 22.12 trở lên hoặc 20.19 trở lên theo package.json

## Cài đặt

Cài Node.js phù hợp, mở PowerShell tại thư mục dự án rồi chạy:

    npm.cmd ci

Trong Command Prompt có thể dùng `npm ci`. Nếu npm ci thất bại do lockfile chưa đồng bộ với package.json, dùng `npm.cmd install` trong PowerShell và kiểm tra phần thay đổi trong package-lock.json.

## Chạy website với chain hiện có

Giữ cửa sổ Ganache đang chạy. Trong terminal thứ hai:

    npm.cmd run frontend

Mở http://127.0.0.1:5173. Kết nối MetaMask và chọn Ganache Local. Website đọc địa chỉ và ABI từ frontend/public/deployment.json. Thêm mạng MetaMask với RPC http://127.0.0.1:7545, Chain ID 1337, đơn vị tiền tệ ETH. Dùng một tài khoản thử nghiệm của Ganache Quickstart; chỉ dùng tài khoản local.

Với chain Quickstart hiện tại đã có contract, chạy `npm.cmd run frontend` rồi mở http://127.0.0.1:5173. Tệp `frontend/public/deployment.json` là cấu hình local bị loại khỏi Git; nếu tệp chưa có, hoặc chuyển sang chain mới/reset Ganache, chạy `npm.cmd run compile`, rồi `npm.cmd run deploy:ganache` một lần trước khi khởi chạy frontend. Lệnh deploy ghi địa chỉ và ABI vào deployment.json. Không chạy `npm.cmd run ganache` cùng lúc với Quickstart vì cả hai cùng dùng cổng 7545.

## Tạo một chain Ganache mới

Chỉ làm bước này khi chủ động muốn bắt đầu lại trạng thái local. Dừng chain cũ sẽ xóa trạng thái đang giữ trong bộ nhớ. Trên terminal riêng chạy:

    npm.cmd run ganache

Sau khi RPC mới sẵn sàng, tại terminal dự án:

    npm.cmd run compile
    npm.cmd run deploy:ganache
    npm.cmd run seed:demo

Lệnh deploy tạo hợp đồng mới và cập nhật frontend/public/deployment.json. Lệnh seed tạo thanh khoản demo nếu pool còn rỗng. Không dùng mnemonic hoặc private key Ganache cho tài sản thật.

## Chạy kiểm thử và build

    npm.cmd run compile
    npm.cmd test
    npm.cmd run build:frontend

Bộ Hardhat test chạy trên EVM riêng, không sửa dữ liệu Ganache đang hoạt động. Kết quả có thật được ghi vào reports/test-results.md, reports/test-results.json và frontend/public/test-results.json. Gas được lấy từ transaction receipt trong EVM kiểm thử và ghi vào reports/gas-report.md, reports/gas-report.json và frontend/public/gas-report.json.

## Các trang

Giao diện tập trung vào năm trang: Dashboard, Swap, Add Liquidity, Remove Liquidity và Price Impact. Các deliverable về test, gas, báo cáo và demo nằm trong tài liệu và kết quả chạy lệnh, không tạo thêm trang điều hướng.

## Tài liệu

- [Kết quả kiểm thử](TEST_RESULTS.md)
- [Phân tích gas](GAS_ANALYSIS.md)
- [Đánh giá bảo mật](SECURITY.md)
- [Sơ đồ kiến trúc](docs/ARCHITECTURE.md)
- [Báo cáo đồ án](docs/PROJECT_REPORT.md)
- [Kịch bản demo 10 phút](docs/DEMO_SCRIPT.md)
- [Nội dung thuyết trình và câu hỏi phản biện](docs/PRESENTATION_QA.md)

NEXSWAP là đồ án học tập trên blockchain local, chưa được kiểm toán và không dành cho tài sản thật.

