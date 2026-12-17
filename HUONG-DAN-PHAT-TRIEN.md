# THỰC CHIẾN HÀNG HOÁ: hướng dẫn phát triển

Tài liệu này dành cho người cùng phát triển web, và cho Claude của họ. Đọc hết trước khi sửa.


> **Bắt buộc trước khi sửa và trước khi đẩy:** `git fetch && git rebase origin/main`, rồi sửa trên file vừa lấy về. Không chép đè `index.html` bằng bản tải trước đó. Ngày 17/12/2026 một lần chép đè đã làm mất toàn bộ phần Cần chăm, dải tiến độ và Quản trị. Trước khi đẩy chạy `git diff --stat origin/main`, nếu số dòng xoá lớn bất thường thì dừng lại.

## Web gồm những gì

- Một trang duy nhất `index.html` (HTML + CSS + JavaScript, không có bước build), chạy trên GitHub Pages: https://anhthonee.github.io/hanghoa/
- `ptkt.html`: trang Lộ trình phân tích kỹ thuật, mở trong mục Kiến thức.
- `apple-touch-icon.png`: logo TN khi thêm ra màn hình điện thoại.
- Dữ liệu và đăng nhập: Supabase (dự án `so-quan-ly-kinh-doanh`, mã `sphbrpvfdpxzepkktzgc`, vùng Singapore). Trong `index.html` chỉ có khoá công khai (publishable key). **Không bao giờ** đưa khoá `service_role` hay mật khẩu vào repo.
- Repo đang **công khai**: không commit dữ liệu khách, số điện thoại, bảng phí nội bộ hay quy chế lương. Những phần nội bộ nằm trong bảng `shared` của Supabase và chỉ tải về sau khi đăng nhập bằng tài khoản nhân viên đã được duyệt.

## Vai trò người dùng

Bảng `app_users` (tự tạo khi đăng ký):

- `approved`: quản trị viên đã duyệt chưa. Chưa duyệt thì chỉ thấy màn hình "Đang chờ duyệt".
- `kind`: `staff` (nhân viên, dùng sổ) hoặc `client` (khách, chỉ thấy cổng khách).
- `is_admin`: được duyệt, từ chối, khoá và cấp quyền cho người khác.
- `rejected`: đã từ chối hoặc khoá.

## Bảng dữ liệu (Supabase, đều bật RLS)

| Bảng | Nội dung | Ai đọc / ghi |
|---|---|---|
| `docs` | Mọi dữ liệu sổ, dạng (user_id, coll, id, data jsonb). coll: `customers`, `ledger`, `settings`, `daily`, `staff`, `reports`, `sim`. Sổ nhân viên nhập tay dùng tiền tố `st_<id>.` trước coll | Chủ sổ, và trưởng phòng được nhân viên đồng ý (`team_links`) |
| `team_links` | Trưởng phòng ↔ nhân viên, `pending`/`active` | Hai bên |
| `client_links` | Chuyên viên ↔ tài khoản khách ↔ id khách trong sổ (`cid`) | Hai bên |
| `posts` | Bản tin cho khách. `status` draft/published, `source` manual/claude, `vip` | Tác giả ghi; khách liên kết đọc bài đã đăng |
| `signals` | Tín hiệu giao dịch (nhóm, mã, chiều, entry, TP1–3, SL, trạng thái, giá đóng) | Tác giả ghi; khách liên kết đọc |
| `shared` | Nội dung nội bộ: `fee` (bảng phí theo mã: trả Sở, HCT thu, tổng phí), `luong` (tóm tắt quy chế lương) | Nhân viên đã duyệt đọc; quản trị ghi |
| Storage `lenh` | Ảnh chụp lệnh, đường dẫn `<broker_id>/<cid>/<file>` | Chuyên viên và khách được liên kết |

Hàm phía máy chủ (security definer): `is_approved`, `is_admin`, `is_staff`, `can_manage`, `request_link`, `client_link_request`, `client_accounts` (khách chỉ đọc phần tài khoản, không thấy ghi chú nội bộ), `client_write` (khách ghi NAV, nạp/rút, vị thế, giá, có gắn `by:'khach'`).

## Cấu trúc code trong index.html

- Đầu file: CSS, giao diện trắng / xanh lá cà phê / đỏ trái cà / đen, font Be Vietnam Pro.
- `SPEC`: 45 mã hợp đồng MXV [mã, tên, nhóm, sàn, ký quỹ ban đầu, tiền tệ, đơn vị giá, giá trị 1 đơn vị giá].
- `FEE`: trên GitHub là `{}`, được nạp từ `shared.fee` sau khi đăng nhập.
- `calc(c)`: lãi lỗ, ký quỹ, tỷ lệ ký quỹ của một tài khoản khách.
- `salary()`: tính lương, hoa hồng theo vai trò.
- Giao diện (từ 12/2026): khối `V2` cuối file. Điều hướng bằng `go(route)`: `hub` (trang chủ), `qt` (Quản trị: Cá nhân = việc hằng ngày `renderTodo`, KPI, ghi doanh số; Phòng ban = `renderQl`), `crm` (khách hàng 7 bước × tiềm năng, `renderCrm`, form "Đã chăm" `chamForm`), `act` (khách active, dự phóng lãi lỗ, `renderAct`), `tc` (Biểu phí `renderPhi` theo nhóm, Kiến thức), `io` (Nhập / Xuất, điền form báo cáo `fillForm` bằng ExcelJS), `mine` (Sổ của tôi · KPI và lương), `ngay` (Kế hoạch tuần), `cong` (Cổng khách).
- Khách: `c.step` (1–7: Mới nhận thông tin, Đã liên lạc, Tư vấn thị trường, HD thao tác GD, Mở tài khoản, Nạp tiền, Đang giao dịch; 3–5 = "Đang chăm"), `c.pot4` (tn/ng/tm/kh = Tiềm năng/Nguội/Tạm ngưng/Không tiềm năng), `c.next` (ngày hẹn), `c.log` (lịch sử chăm). `c.group` cũ vẫn giữ để tương thích (`groupFor`).
- Việc hằng ngày: `docs` coll `daily`, id `todo-YYYY-MM-DD`; mẫu lặp lại id `todo-tpl`.
- Đọc ảnh (doanh số, lịch sử giao dịch, NAV, CRM, tin nhắn): Tesseract.js chạy trên máy người dùng (`ocrImgs`), luôn có bảng xem trước để sửa trước khi lưu.
- Nhắc việc: chuông (`openBell`), thông báo trình duyệt qua `sw.js` khi web đang mở, file lịch `.ics`.
- Điều hành, Lead, Kèm 1:1 (trong Quản trị, chỉ hiện khi chức danh là Trưởng phòng hoặc Giám đốc KD): khối `QUẢN TRỊ` trước khối `V2`, hàm bắt đầu bằng `qt`, vẽ bằng `renderDh`, `renderLead`, `renderKem`, mở bằng `go('qt',{qt:'dh'|'lead'|'kem'})`. Dữ liệu đọc từ Google Sheet của phòng qua `google-sheet/Code.gs` (cách cài ghi ở đầu file) hoặc file Excel tải lên. Lưu ở `docs`: coll `qt` (id `cfg`, `leads`, `script`, `daily`, `over`), `kem` (phiếu kèm), `viec` (việc giao); số ngày nằm ở `reports/<tháng>` trường `d`. Không ghi link sheet, mã khoá hay kịch bản nội bộ vào repo.
- Cổng khách phía khách: `startPortal`, `renderPortal`.
- “Đây là tôi” (`meMerge`, `meForm`): gộp nhân viên nhập tay vào sổ chủ (`self`): báo cáo, lead, việc, khách, doanh số, kế hoạch ngày; đặt `SET.myName` để lần nhập sau tự khớp; bản lưu trước khi gộp ở coll `qt`, id `gop-…`.
- Trang Khách hàng (`renderCrm`): mặc định là khung Cần chăm và các dải tiến độ (`crmBands`, `BANDS`), mỗi dải chia khung theo nguồn (`bySrc`, `cbox`), trạng thái mở/gọn ở `CR.op`, `CR.need`, `CR.bx`. Xem theo Hẹn chăm hoặc Nguồn lead: `CR.gate` = hen / src.
- Sổ chi tiết khách (`drawDetail`): thẻ Hồ sơ `profHTML` thu gọn được, thẻ Nhật ký & hẹn chăm `careHTML`, tab Tài khoản chỉ hiện với khách active hoặc từ bước 6. Trường: `email`, `memo` = ghi chú nội bộ, `goal` = nội dung chăm tiếp, `next` = ngày hẹn, `pot4` = ng (thấp, mặc định) / tn / rt (rất tiềm năng) / tm / kh.
- Thêm khách tay: `custForm` (chỉ lưu khi bấm Lưu, chặn trùng SĐT). Nhận diện khách dùng chung cho ảnh, Excel, chữ dán: `crmOdoo` (màn hình chi tiết CRM công ty, nhãn khai trong `OD`), `crmWords` (ảnh danh sách, dựng bảng theo toạ độ chữ), `crmGrid` (bảng, tiêu đề khai trong `COLS`), `crmText` (chữ dán), `crmState` (trạng thái → bước 1–7 và tiềm năng), `findCust` (khớp SĐT, hoặc trùng tên khi một bên thiếu SĐT; 4 số cuối lưu ở `tail`).
- Nhập file: `importCustomers`, `importLedger`, `importBC` (mẫu BC tuần PKD), `importDaily` (Mục tiêu CV đầu ngày), `importSignals`.
- Xuất file: `exportXlsx` (SheetJS), `exportPptx` (pptxgenjs), tải từ cdn.jsdelivr.net.

## Quy tắc chung cho mọi Claude cùng làm

- **GitHub là bản gốc.** Trước khi sửa luôn lấy bản mới nhất (`git pull`), sửa xong đẩy lên ngay, để không ghi đè việc của người khác.
- Mỗi người làm trên nhánh của mình (`tho`, `hung`), chỉ Thơ gộp vào `main`.
- Không đưa dữ liệu khách, bảng phí nội bộ, quy chế lương vào repo (repo công khai).
- Kiểm tra cả máy tính và điện thoại (rộng 390px) trước khi đẩy.

## Quy trình sửa

1. Tạo nhánh mới, sửa `index.html`.
2. Kiểm tra cú pháp: `node -e "const s=require('fs').readFileSync('index.html','utf8');[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach(x=>new Function(x[1]))"`
3. Thay đổi cơ sở dữ liệu thì viết thành migration SQL, luôn bật RLS, kiểm tra lại bằng cách giả lập vai trò `authenticated`.
4. Mở Pull Request để người kia xem rồi mới gộp vào `main`. GitHub Pages tự cập nhật sau 1–2 phút.
5. Giữ nguyên quy tắc: không đưa dữ liệu khách hay tài liệu nội bộ vào repo.

## Nhánh và link web

| Nhánh | Ai phát triển | Link web |
|---|---|---|
| `main` | Bản tổng, Thơ quản trị | https://anhthonee.github.io/hanghoa/ |
| `tho` | Thơ | https://anhthonee.github.io/hanghoa/tho/ |
| `hung` | Hùng | https://anhthonee.github.io/hanghoa/hung/ |

Cả ba bản dùng chung Supabase, nên chung tài khoản đăng nhập và chung dữ liệu. Bản nhánh có nhãn đỏ "Bản nhánh: … · đang phát triển" dưới tiêu đề. Mỗi lần đẩy code lên một trong ba nhánh, GitHub Actions dựng lại cả ba link (file `.github/workflows/pages.yml`).

Cách làm việc:
- Mỗi người sửa trên nhánh của mình, đẩy lên và thử ở link nhánh.
- Tính năng ổn thì mở Pull Request từ nhánh vào `main`. Thơ duyệt và gộp vào bản tổng.
- Lấy tính năng mới của bản tổng về nhánh mình: `git checkout tho && git merge main` (hoặc `hung`).
- Chỉ lấy một tính năng của người kia: `git cherry-pick <mã commit>`.
- Thay đổi cơ sở dữ liệu ảnh hưởng cả ba bản, vì dùng chung Supabase. Chỉ đổi theo kiểu thêm vào (thêm cột, thêm bảng), không xoá hay đổi tên thứ bản khác đang dùng.
