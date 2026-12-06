# Kịch bản demo NEXSWAP trong 10 phút

## Chuẩn bị trước giờ trình bày

Giữ Ganache Quickstart chạy trên RPC 127.0.0.1:7545, Chain ID 1337 (`net_version` 5777). Hợp đồng đã được triển khai và địa chỉ/ABI nằm trong `frontend/public/deployment.json`; pool hiện có thanh khoản demo. Khởi chạy frontend bằng `npm.cmd run frontend` trong PowerShell và mở http://127.0.0.1:5173. Kết nối MetaMask vào Ganache Local. Không mở ví thật. Giao dịch MetaMask phải do người trình bày xác nhận.

Trước demo, chọn tài khoản Ganache đã có ETH, TKA và TKB. Kịch bản tập trung vào swap, thanh khoản và price impact; nếu dùng chain mới, chạy lệnh deploy và seed theo README trước khi mở frontend.

## Kịch bản theo phút

| Thời gian | Bước | Thao tác và mục đích | Kết quả mong đợi |
|---|---|---|---|
| 0:00–0:45 | 1 Kết nối ví | Mở Dashboard, kết nối MetaMask và xác nhận Ganache Local. | Địa chỉ ví và trạng thái chain hiển thị. |
| 0:45–1:30 | 2 Kiểm tra số dư | Xem ETH, TKA, TKB, NLP, reserve và tỷ giá đọc từ hợp đồng. | Các giá trị tải từ chain; ví chưa kết nối được biểu diễn là chưa có dữ liệu. |
| 1:30–3:00 | 3 Thêm thanh khoản | Mở Add Liquidity, nhập số lượng nhỏ phù hợp reserve và xem lượng thực nạp. | Giao diện tính theo tỷ lệ pool và LP dự kiến. MetaMask yêu cầu approve nếu allowance chưa đủ, sau đó xác nhận add. |
| 3:00–3:30 | 4 Kiểm tra LP | Xem vị thế trên Dashboard hoặc Add Liquidity. | NLP balance và tỷ lệ sở hữu được đọc lại sau receipt thành công. |
| 3:30–5:00 | 5 Swap | Vào Swap, nhập lượng nhỏ, xem fee, price impact, minimum received và xác nhận giao dịch. | MetaMask hiện approve khi cần rồi hiện giao dịch swap; reserve cập nhật sau mine. |
| 5:00–6:15 | 6 Tác động giá | Mở Price Impact, so sánh lượng nhỏ/vừa/lớn theo reserve hiện tại. | Giao dịch lớn có price impact cao hơn. Simulator chỉ tính báo giá, không gửi giao dịch. |
| 6:15–7:30 | 7 Rút thanh khoản | Mở Remove Liquidity, chọn 25% hoặc lượng LP nhỏ, kiểm tra TKA/TKB dự kiến nhận, xác nhận. | LP giảm; reserve và token balance được làm mới. |
| 7:30–8:30 | 8 Kiểm tra kết quả | Quay lại Dashboard, xem reserve, số dư và giao dịch gần đây. | Các giá trị được đọc lại từ Ganache sau receipt. |
| 8:30–9:30 | 9 Test và gas | Tại terminal, chạy hoặc mở kết quả `npm.cmd test` và `npm.cmd run test:gas`; đối chiếu báo cáo gas. | Trình bày 26 test passed và gas receipt từ Hardhat. |
| 9:30–10:00 | Kết luận | Tóm tắt AMM, LP token, phí 0,3% và giới hạn bảo mật. | Nêu rõ đây là ứng dụng học tập chạy trên Ganache local. |

## Lời dẫn ngắn

NEXSWAP dùng hai token ERC-20, TKA và TKB. Pool giữ hai reserve và dùng công thức x × y = k để tính giao dịch. Người cung cấp thanh khoản nhận NLP đại diện cho phần sở hữu. Phí 0,3% làm đầu ra thấp hơn giá spot và được giữ trong pool. Mọi thao tác ghi cần người dùng ký bằng MetaMask.

Dashboard, số dư, reserves và giao dịch gần đây đọc dữ liệu thật trên chain local. Price Impact chỉ mô phỏng báo giá theo reserve hiện tại. Kết quả kiểm thử và gas được trình bày từ báo cáo Hardhat trong repository. Người dùng tự xác nhận mọi giao dịch trong MetaMask.
