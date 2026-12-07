# Nội dung thuyết trình và câu hỏi phản biện

## Thành viên Team 18

| STT | Họ và tên | Mã sinh viên |
|---:|---|---:|
| 1 | Nguyễn Thị Thu Hiền | 30201456491 |
| 2 | Nguyễn Thị Thanh Thảo | 30201456500 |

## Dàn ý thuyết trình

1. Giới thiệu đề tài Project 12 Simple Decentralized Exchange, Team 18 và mục tiêu xây dựng một DEX minh họa trên Ganache.
2. Trình bày kiến trúc React/Vite, ethers.js, MetaMask, Ganache và ba hợp đồng.
3. Giải thích ERC-20, approve/allowance, pool thanh khoản, LP token và vai trò của event.
4. Mô tả AMM x × y = k. Với đầu vào đã trừ phí, hợp đồng tính đầu ra theo tỷ lệ 997/1000. Reserve thay đổi sau mỗi swap nên giao dịch càng lớn so với pool thì giá thực nhận càng bất lợi.
5. Trình diễn add/remove liquidity và swap. MetaMask ký các giao dịch; giao diện chờ receipt rồi đọc lại trạng thái.
6. Mở simulator để so sánh tác động của giao dịch theo reserve hiện có. Nêu rõ kết quả là báo giá mô phỏng.
7. Trình bày kết quả kiểm thử và gas từ báo cáo sinh bởi Hardhat trong repository.
8. Nêu giới hạn: Ganache local, chưa audit, không oracle, token source có owner mint nhưng deployment đang chạy chưa có mint.
9. Kết luận về luồng sử dụng và các điều kiện cần trước khi thử trên mạng mới.

## Câu hỏi phản biện

### DEX là gì?

DEX là ứng dụng trao đổi tài sản mà quy tắc và chuyển token được thực thi bởi smart contract. Người dùng giữ quyền ký giao dịch trong ví của mình.

### ERC-20 là gì và vì sao cần approve?

ERC-20 quy định các hàm và event thông dụng cho token trên EVM. Approve đặt allowance để pool được phép transferFrom số token cụ thể trong một giao dịch sau đó. Pool là spender, không phải địa chỉ ví khác.

### AMM tính giá như thế nào?

Pool duy trì hai reserve. Công thức x × y = k mô tả quan hệ sản phẩm dự trữ trong mô hình đơn giản. Với exact input, hợp đồng áp phí 0,3% rồi tính amountOut theo reserve trước giao dịch. Phí ở lại pool nên tích lũy vào reserve.

### Vì sao swap lớn có price impact cao?

Đầu vào lớn so với reserve làm tỷ lệ dự trữ thay đổi nhiều hơn. Đầu ra biên giảm theo đường cong AMM; phí cũng làm output thấp hơn giá spot. Simulator chỉ ước tính điều này từ dữ liệu reserve vừa đọc.

### NLP thể hiện điều gì?

NLP ghi nhận phần sở hữu tương ứng trong tổng liquidity supply. Khi rút, hợp đồng đốt LP token của người gọi rồi trả phần pro-rata từ hai reserve, với minimum amounts và deadline.

### Slippage tolerance và minimum received làm gì?

Frontend lấy báo giá hiện tại rồi giảm theo slippage để gửi mức tối thiểu. Nếu giá đổi làm output thấp hơn mức đó, hợp đồng revert thay vì hoàn tất với kết quả thấp hơn ngưỡng người dùng chấp nhận.

### Deadline có tác dụng gì?

Deadline giới hạn thời gian một giao dịch được chấp nhận. Giao dịch chờ quá thời hạn sẽ bị từ chối khi thực thi.

### Reentrancy được xử lý ra sao?

Các hàm thay đổi trạng thái thanh khoản và swap dùng ReentrancyGuard. Hợp đồng sử dụng SafeERC20 cho chuyển token.

### Kiểm thử gas đại diện cho chi phí mainnet không?

Không. Gas Used đến từ receipt giao dịch Hardhat local. Chi phí ETH được tính theo gasPrice của các receipt trong lần chạy đó. Mạng khác có thể có gas price và điều kiện thực thi khác; báo cáo không tuyên bố tiết kiệm so với baseline chưa đo.
