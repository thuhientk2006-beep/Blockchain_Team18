# Báo cáo đồ án NEXSWAP

## Project 12 — Simple Decentralized Exchange (Token Swap), Team 18

**Ngày xác minh:** 06/12/2026  
**Mạng demo:** Ganache local, RPC http://127.0.0.1:7545, Chain ID 1337  
**Stack:** Solidity 0.8.26, Hardhat, Ganache, React, ethers.js v6 và MetaMask

## Tóm tắt

NEXSWAP là một sàn giao dịch phi tập trung thu nhỏ để minh họa việc đổi token bằng automated market maker (AMM). Hệ thống có hai token ERC-20 thử nghiệm, TKA và TKB, cùng một pool constant-product. Người dùng có thể nạp hai token theo tỷ lệ pool, nhận token LP, rút tài sản theo phần sở hữu và đổi token theo cả hai chiều. Pool thu phí 0,3% trên đầu vào; phí ở lại dự trữ của pool. Giao diện cũng so sánh báo giá cho giao dịch nhỏ và lớn để làm rõ tác động giá.

Các hợp đồng được viết bằng Solidity 0.8.26 và triển khai lên Ganache. React/Vite cùng ethers.js đọc dữ liệu và gửi giao dịch đã ký qua MetaMask. Kiểm thử Hardhat chạy riêng trên EVM in-process, đạt 26/26 test trong lần chạy ngày 06/12/2026. Gas được đo từ receipt đã mine cho các thao tác chính. Đây là đồ án học tập; hợp đồng chưa được kiểm toán và không dành cho tài sản thật.

## 1. Mục tiêu và phạm vi

Mục tiêu là minh họa trọn luồng một ứng dụng DeFi nhỏ: người dùng giữ khóa trong ví, cấp allowance cho pool, gửi giao dịch đã ký, rồi đọc số dư và dự trữ mới từ blockchain. Dự án tập trung vào một cặp token duy nhất và một pool. Không có sổ lệnh, oracle giá, cầu nối, token ngoài dự án hoặc mạng công khai.

TokenA và TokenB có 18 decimals, mỗi token phát hành ban đầu 1.000.000 đơn vị cho deployer. Chủ sở hữu token có thể mint thêm để phục vụ kiểm thử quyền truy cập và demo; người khác không thể gọi mint. LiquidityPool cũng là ERC-20: NLP đại diện phần sở hữu của nhà cung cấp thanh khoản. Hợp đồng không có vai trò quản trị vì pool này không cần quyền owner để vận hành.

## 2. Kiến trúc hệ thống

| Thành phần | Vai trò |
|---|---|
| TokenA và TokenB | ERC-20 dùng trong demo; phát hành nguồn cung ban đầu và giới hạn mint bổ sung cho owner. |
| LiquidityPool | Giữ reserve TKA/TKB, phát hành và đốt NLP, tính swap, kiểm tra deadline và mức đầu ra tối thiểu. |
| React/Vite | Giao diện dashboard, swap, thêm/rút thanh khoản và mô phỏng price impact. |
| ethers.js và MetaMask | Định dạng số theo decimals, đọc trạng thái qua RPC và yêu cầu người dùng ký giao dịch. |
| Ganache và Hardhat | Ganache chạy chain local để demo; Hardhat chạy test biệt lập và ghi receipt gas. |

### Sơ đồ hợp đồng và luồng dữ liệu

| Luồng | Kết nối |
|---|---|
| Người dùng → Frontend | Nhập thao tác, xem báo giá và kết nối MetaMask. |
| Frontend → Ganache | ethers.js đọc reserve, balance và event qua JSON-RPC; MetaMask ký giao dịch ghi. |
| Người dùng → TokenA/TokenB | Approve LiquidityPool trước khi nạp thanh khoản hoặc swap. |
| TokenA/TokenB → LiquidityPool | Pool nhận token bằng transferFrom và chuyển token ra khi swap/rút. |
| LiquidityPool → người dùng | Cấp NLP khi add liquidity; đốt NLP khi remove; phát event sau thao tác. |

Giao dịch ghi thay đổi token và reserve trực tiếp trên Ganache. Sync ghi reserve sau mỗi cập nhật; LiquidityAdded, LiquidityRemoved và Swap mô tả thao tác tương ứng. ERC-20 chuẩn phát Transfer và Approval, còn hai token phát thêm Mint khi owner mint. Frontend tải ABI và địa chỉ từ frontend/public/deployment.json, tệp này được tạo bởi script deploy và thay đổi khi triển khai lại.

## 3. Thiết kế AMM và hợp đồng

### Constant product và phí swap

Pool giữ hai reserve x và y với tích dự trữ k = x × y. Với swap đầu vào chính xác, hợp đồng tính output theo công thức:

amountInWithFee = amountIn × 997  
amountOut = amountInWithFee × reserveOut / (reserveIn × 1000 + amountInWithFee)

Hệ số 997/1000 thu phí 0,3% trên đầu vào. Phần phí còn lại trong pool làm tích dự trữ sau swap không giảm. Hợp đồng tính output, kiểm tra amountOutMin, chuyển output, cập nhật reserve và phát Swap cùng phí và price impact. Frontend ước tính mức nhận tối thiểu theo slippage tolerance; hợp đồng từ chối giao dịch nếu output thấp hơn ngưỡng đó.

Price impact được báo theo basis point bằng cách so output thực tế sau phí với output spot theo tỷ lệ reserve trước giao dịch. Vì vậy con số này bao gồm cả phí và tác động của đường cong AMM. Giao dịch càng lớn so với reserve thì mức chênh lệch càng cao. Trang Price Impact chỉ gọi hàm đọc và không gửi giao dịch.

### Cung cấp và rút thanh khoản

Lần nạp đầu xác lập tỷ lệ giá ban đầu. Số NLP phát hành bằng căn bậc hai của tích hai khoản nạp trừ lượng thanh khoản tối thiểu 1.000 NLP được khóa tại địa chỉ dead. Các lần nạp tiếp theo dùng tỷ lệ reserve hiện có; pool chỉ nhận lượng cân bằng theo tỷ lệ và phát hành NLP theo tỷ phần trong tổng supply. Khi rút, pool đốt NLP của người gọi và trả hai tài sản theo tỷ lệ với tổng LP supply.

Các thao tác add/remove có minimum amounts và deadline. Add yêu cầu người dùng approve cả hai token. Remove đốt LP do chính người gọi nắm giữ, vì vậy không cần approve NLP cho pool. Hợp đồng dùng SafeERC20, ReentrancyGuard, kiểm tra recipient và yêu cầu số dư token thực nhận khớp lượng input; token có transfer tax hoặc rebasing nằm ngoài phạm vi hỗ trợ.

## 4. Frontend và trải nghiệm giao dịch

Dashboard hiển thị địa chỉ ví, chain, ETH, TKA/TKB, NLP, reserve và một số event gần đây sau khi kết nối. Trang Swap hỗ trợ hai chiều, hiển thị output, tỷ lệ, phí, price impact và minimum received. Trước giao dịch, giao diện kiểm tra số lượng, balance và allowance; nếu allowance thiếu, MetaMask yêu cầu approve và frontend chờ receipt trước khi gửi swap.

Trang Add Liquidity tính khoản nạp còn lại theo reserve để người dùng không gửi token thừa. Trang Remove Liquidity hỗ trợ chọn 25%, 50%, 75% hoặc 100% LP balance và xem trước hai khoản nhận. Trang Price Impact so sánh nhiều quy mô giao dịch trên reserve hiện tại. Dữ liệu đọc được phân biệt với báo giá mô phỏng; giao dịch chỉ hoàn tất sau khi người dùng xác nhận trong MetaMask và receipt thành công.

## 5. Bảo mật và giới hạn

| Rủi ro hoặc điều kiện | Xử lý trong dự án | Giới hạn còn lại |
|---|---|---|
| Mint token không được phép | Ownable giới hạn mint ở owner; test xác nhận ví khác bị từ chối. | Owner vẫn có thể tăng nguồn cung trên token demo. |
| Reentrancy và chuyển token không chuẩn | Pool dùng ReentrancyGuard, SafeERC20 và kiểm tra lượng token thực nhận. | Không hỗ trợ token rebasing, transfer tax hoặc hành vi tùy biến khác. |
| Output thấp hơn kỳ vọng | amountOutMin và deadline được kiểm tra trong giao dịch. | Người dùng vẫn phải đặt slippage phù hợp với tình trạng pool. |
| Giao dịch sai địa chỉ hoặc trạng thái | Constructor từ chối địa chỉ token zero/giống nhau; hàm ghi kiểm tra recipient, reserve và lượng input. | Không có pause, upgrade, oracle hay cơ chế cứu tài sản quản trị. |
| Giá mở đầu và giao dịch lớn | Giao diện thể hiện price impact; AMM tính output theo reserve. | Nhà cung cấp đầu tiên quyết định tỷ lệ ban đầu; không có oracle bảo vệ giá thị trường. |

Ganache dùng tài khoản và mnemonic thử nghiệm; không đưa khóa đó vào ví chứa tài sản thật. Mã nguồn chưa trải qua audit độc lập. Kiểm thử xác nhận hành vi đã nêu trong phạm vi test nhưng không chứng minh không còn lỗi. Dự án nên tiếp tục được rà soát và kiểm thử trước khi dùng trên bất kỳ mạng hoặc tài sản thực nào.

## 6. Kiểm thử và kết quả

Lệnh npm test chạy Hardhat và Mocha trên EVM riêng, không reset Ganache demo. Lần chạy xác minh ngày 06/12/2026 hoàn tất trong 1.805 ms: 26 test thành công, 0 thất bại và 0 pending. Reporter ghi thời lượng từng test vào reports/test-results.md và reports/test-results.json.

| Nhóm kiểm tra | Kết quả được xác nhận |
|---|---|
| Token và quyền | Nguồn cung/decimals ban đầu, owner mint, từ chối mint trái quyền, Transfer và Approval. |
| Liquidity | Nạp ban đầu, nạp theo tỷ lệ, phát hành NLP, chuyển LP và rút pro-rata. |
| Swap và báo giá | Hai hướng swap, công thức 997/1000, phí ở lại pool, reserve, output và price impact. |
| Trường hợp revert | Thiếu balance, thiếu allowance, pool rỗng, input zero, slippage, thiếu LP và deadline hết hạn. |
| Số học frontend | Parse decimals, từ chối độ chính xác thừa, định dạng số lớn và tính tỷ lệ rút LP không mất precision. |

Các test revert cung cấp hơn ba tình huống lỗi theo yêu cầu. Bộ test không giả lập mọi token bên thứ ba hoặc mọi điều kiện mạng. Kết quả chi tiết có thể tái tạo bằng npm.cmd test trong PowerShell hoặc npm test trong shell không chặn script PowerShell.

## 7. Gas và quyết định tối ưu

Gas được lấy từ gasUsed và costWei trên receipt giao dịch đã mine trong lần chạy Hardhat. Bảng dưới dùng chính gas price ghi trong từng receipt, không phải một mức giá chung. Cấu hình biên dịch là solc 0.8.26, optimizer bật với 200 runs.

| Thao tác | Gas used | Chi phí receipt (ETH) |
|---|---:|---:|
| Deploy TokenA | 694,157 | 0.001301544375 |
| Deploy TokenB | 694,157 | 0.001227377712 |
| Deploy LiquidityPool | 1,906,811 | 0.003192684371 |
| Mint TKA | 55,036 | 0.000087805596 |
| Approve một token | 46,406 | 0.000070589559 |
| Add Liquidity | 221,616 | 0.000310077688 |
| Remove Liquidity | 87,367 | 0.000105294502 |
| Swap TKA sang TKB | 79,258 | 0.000103511105 |
| Swap TKB sang TKA | 79,391 | 0.000098002074 |

Tổng chi phí của các giao dịch fixture được đo là 0.006685894200440733 ETH, gồm deploy, approve và thao tác pool/token. Giá gas local thay đổi giữa các receipt và không dự báo chi phí của một chain công khai. Chi tiết đầy đủ ở reports/gas-report.md và reports/gas-report.json.

Một tối ưu trong thiết kế là khai báo địa chỉ token immutable; các hàm dùng reserve đã nạp vào biến cục bộ trong phép tính và gọi chung _updateReserves() để cập nhật trạng thái. Cách này tránh một số lần đọc storage lặp lại và giữ logic cập nhật nhất quán. Không có bản baseline trước tối ưu, nên báo cáo không gán phần trăm tiết kiệm.

## 8. Cài đặt và demo Ganache

Trên Windows, mở ba terminal tại thư mục dự án. Chạy Ganache bằng npm.cmd run ganache trên terminal thứ nhất; sau khi RPC sẵn sàng, chạy npm.cmd run compile, npm.cmd run deploy:ganache và npm.cmd run seed:demo. Terminal thứ hai chạy npm.cmd run frontend, sau đó mở http://127.0.0.1:5173. Terminal thứ ba có thể chạy npm.cmd test. Trong MetaMask, thêm Ganache local với RPC http://127.0.0.1:7545, Chain ID 1337 và dùng tài khoản thử nghiệm.

Kịch bản demo 10 phút bắt đầu bằng kết nối ví và dashboard, sau đó add liquidity, swap số lượng nhỏ, so sánh price impact của lệnh lớn, remove một phần LP, rồi trình bày test và gas. Ganache Quickstart đang chạy trong workspace đã có hợp đồng và reserve; khi dùng chain mới, deploy script tạo địa chỉ mới còn seed:demo nạp thanh khoản chỉ khi pool trống. Không chạy thêm Ganache trên cùng cổng 7545 khi Quickstart đang hoạt động.

## Kết luận

NEXSWAP triển khai được vòng đời cơ bản của một DEX AMM hai token: approve, swap, thêm/rút thanh khoản, nhận LP token và theo dõi sự kiện. Kết quả kiểm thử cùng receipt gas cung cấp số liệu có thể tái tạo; frontend cho thấy giao dịch lớn làm price impact tăng. Phạm vi hiện tại phù hợp cho demo trên Ganache, với các giới hạn rõ về oracle, loại token được hỗ trợ và kiểm toán bảo mật.
