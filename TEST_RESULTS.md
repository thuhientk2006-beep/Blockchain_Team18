# Kết quả kiểm thử NEXSWAP

## Lần chạy gần nhất

Hardhat + Mocha hoàn tất ngày 06/12/2026. Có 26 test thành công, 0 thất bại, 0 pending; thời gian báo cáo của Mocha là 1805 ms. Kết quả và thời lượng từng test được ghi từ lần chạy thực tế gần nhất.

Chi tiết từng test và thời lượng nằm trong [reports/test-results.md](reports/test-results.md). Dữ liệu JSON được frontend dùng ở [frontend/public/test-results.json](frontend/public/test-results.json).

## Phạm vi

Bộ test xác nhận token ban đầu có tổng cung 1.000.000 đơn vị và 18 decimals; mint thành công của owner và bị từ chối với ví khác; sự kiện ERC-20 Transfer và Approval; thêm thanh khoản ban đầu và theo tỷ lệ; phát hành LP Token (symbol NLP); đọc reserve và price impact; swap theo cả hai chiều với hệ số phí 997/1000; giữ phí trong pool; rút thanh khoản theo tỷ lệ; và các trường hợp thiếu số dư, thiếu allowance, pool rỗng, đầu vào bằng 0, trượt giá vượt giới hạn, không sở hữu đủ LP và deadline hết hạn. Test frontend còn kiểm tra số nguyên lớn, decimals và các nút rút 25/50/75/100%.

## Cách chạy lại

    npm.cmd test

Báo cáo được tạo lại cùng với test. Test dùng Hardhat in-process EVM độc lập, không reset hay ghi giao dịch lên Ganache demo đang chạy. Trong PowerShell, dùng npm.cmd để tránh chính sách chạy script chặn npm.ps1; trong shell khác có thể dùng npm test. Nếu chạy một bộ test khác hoặc thay đổi code, dùng báo cáo sinh mới thay vì trích dẫn con số cũ.
