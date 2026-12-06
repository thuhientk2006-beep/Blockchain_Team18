# Phân tích gas NEXSWAP

## Phương pháp

Gas đo trong test Hardhat ngày 06/12/2026. Mỗi giá trị gasUsed và gasPrice lấy từ receipt giao dịch đã mine trong Hardhat in-process EVM. Chi phí được tính theo costWei của receipt rồi đổi sang ETH. Giá gas của môi trường kiểm thử thay đổi giữa các giao dịch; bảng không đại diện giá phí của một mạng công khai hay giao dịch tương lai. Báo cáo receipt chi tiết được sinh tại [reports/gas-report.md](reports/gas-report.md).

| Hoạt động | Gas Used | Gas Price thực tế | Chi phí ETH |
|---|---:|---:|---:|
| Deploy TokenA | 694,157 | 1.875000000 Gwei | 0.001301544375 |
| Deploy TokenB | 694,157 | 1.768155781 Gwei | 0.001227377712 |
| Deploy LiquidityPool | 1,906,811 | 1.674358062 Gwei | 0.003192684371 |
| Mint TKA | 55,036 | 1.595421110 Gwei | 0.000087805596 |
| Approve TKA | 46,406 | 1.521130012 Gwei | 0.000070589559 |
| Approve TKB | 46,406 | 1.456089526 Gwei | 0.000067571291 |
| Approve trước Swap A sang B | 46,394 | 1.349639299 Gwei | 0.000062615166 |
| Swap A sang B | 79,258 | 1.306001975 Gwei | 0.000103511105 |
| Approve trước Swap B sang A | 46,394 | 1.267852783 Gwei | 0.000058820762 |
| Swap B sang A | 79,391 | 1.234422964 Gwei | 0.000098002074 |
| Add Liquidity | 221,616 | 1.399166524 Gwei | 0.000310077688 |
| Remove Liquidity | 87,367 | 1.205197640 Gwei | 0.000105294502 |

Tổng chi phí của các transaction đã đo trong lần chạy là 0.006685894200440733 ETH, bao gồm deploy, approve và các thao tác token/pool của fixture đo gas. Dữ liệu chi tiết theo wei nằm trong [reports/gas-report.json](reports/gas-report.json); báo cáo Markdown được test sinh tại [reports/gas-report.md](reports/gas-report.md).

## Quyết định tối ưu gas

Pool khai báo địa chỉ hai token là immutable, lưu reserve trong biến cục bộ khi tính toán một thao tác và dùng chung hàm cập nhật reserve. Các lựa chọn này tránh đọc lặp một số storage slot và giữ đường cập nhật reserve nhất quán. Chưa có baseline build riêng trước tối ưu nên báo cáo không gán phần trăm tiết kiệm hoặc tuyên bố chênh lệch trước/sau.

Chạy npm.cmd run test:gas trong PowerShell để chạy lại toàn bộ suite, ghi receipt gas mới và cập nhật đồng thời báo cáo test/gas. Trong shell khác có thể dùng npm run test:gas. Gas price và chi phí sẽ phản ánh EVM kiểm thử ở lần chạy đó.
