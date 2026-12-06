# Đánh giá bảo mật NEXSWAP

## Phạm vi

Đây là review mã nguồn phục vụ đồ án học tập, không phải kiểm toán bảo mật. Hợp đồng được biên dịch bằng Solidity 0.8.26 và OpenZeppelin Contracts 5.0.2. Hệ thống chạy trên Ganache local, chain ID 1337.

## Kiểm soát trong mã nguồn

TokenA và TokenB dùng ERC-20 của OpenZeppelin. Mỗi token phát hành 1.000.000 token ban đầu cho deployer. Mã nguồn hiện tại kế thừa Ownable; hàm mint chỉ gọi được bởi owner. Việc kiểm tra ở frontend chỉ giúp trình bày đúng trạng thái. Ràng buộc bảo mật thực tế nằm ở modifier onlyOwner trong hợp đồng.

LiquidityPool dùng SafeERC20, ReentrancyGuard, và kiểm tra số lượng token thực nhận đúng bằng đầu vào yêu cầu. Token có transfer tax hoặc cơ chế rebase không được hỗ trợ. Thao tác thêm, rút và swap kiểm tra người nhận, số lượng dương, lượng tối thiểu, deadline, trạng thái reserve, LP balance và phép chuyển ERC-20. Phí swap là 0,3%; phép tính quote áp dụng tỷ lệ 997/1000.

## Rủi ro và giới hạn

- Owner có thể mint thêm token ở bản mã nguồn hiện tại, làm thay đổi tổng cung. Chỉ dùng chức năng này trên chain thử nghiệm.
- LP đầu tiên quyết định tỷ lệ ban đầu và vì vậy có thể đặt giá mở đầu bất kỳ.
- Hợp đồng không có oracle, pause, timelock, nâng cấp hoặc cơ chế cứu tài sản. Sai sót khi nạp/rút có thể không khôi phục được.
- Price impact trong hợp đồng so sánh đầu ra thực nhận với giá spot và bao gồm phí. Đây không phải oracle hay bảo đảm giá.
- Hợp đồng chưa được kiểm toán độc lập. Test đạt không chứng minh an toàn trước mọi kiểu token hoặc tấn công.
- Script Ganache dùng mnemonic kiểm thử xác định. Tài khoản và ETH từ chain local không có bảo mật để giữ tài sản thật.

## Trạng thái triển khai đang chạy

frontend/public/deployment.json trỏ tới hợp đồng trên Ganache local. ABI TokenA/TokenB đang triển khai không có owner() và mint(); đây là bản fixed-supply cũ. Mã nguồn hiện tại đã bổ sung mint có phân quyền, nhưng sửa source không thay bytecode đã triển khai. Frontend khóa Faucet khi ABI thiếu chức năng. Muốn thử mint cần một Ganache mới và một lần deploy được chủ động chấp nhận; thao tác đó đổi địa chỉ và trạng thái chain.

Không chia sẻ private key, không nhập ví thật, và không dùng NEXSWAP với tiền thật.