# T001: Độ lại visual system, thêm màu/nhãn môn học và pomodoro

- **Status:** REVIEW
- **Branch:** `feat/t001-ui-refresh-pomodoro` **Profile:** service (Vite web app bọc Capacitor) **Depends:** none
- **Agent scope:** push branch và mở PR; merge là việc của người dùng (law 10)
- **PR:** <https://github.com/Duzng510/kronium/pull/1>

## Goal

Người dùng nhìn ra môn nào thuộc nhóm nào và đang làm gì mà không phải mở từng mục: lịch theo thứ thành
timeline có màu và nhãn nhóm, kèm một bộ hẹn giờ tập trung chạy được cả khi app bị đóng.

## Out of scope

- Màn hình tuần dạng lưới, Material You / dynamic color, light theme.
- Độ dài phiên tự do, chuỗi notify lặp lại, âm thanh hay rung, xuất thống kê ra file.
- Thay đổi vị trí, nhãn hay hành vi của bất kỳ control nào đã tồn tại.

## Plan

1. `src/types.ts`, `src/store.ts` — schema v2 (`colorId` 0–7, `group` ≤ 24 ký tự), key `kronium:v2:items`,
   migration một chiều từ `kronium:v1:items` không xoá key cũ, export `version: 2`, import dung thứ cả file v1.
2. `src/theme.ts`, `src/index.css` — bảng màu 8 màu phát dưới dạng class Tailwind tĩnh (`bg-cN/10`,
   `border-cN/45`, `stroke-cN`) để JIT sinh được, token màu `--color-c0..c7`, spring cho sheet,
   keyframe `kronium-rise`/`kronium-pop` và khối `prefers-reduced-motion`.
3. `src/components/` — `NowCard.tsx` thay `FocusCard.tsx` (vòng tiến độ + việc sắp tới), `ItemRow.tsx`
   thành dòng timeline có trục/chấm màu/stagger, `GroupChips.tsx` lọc theo nhãn, `ItemSheet.tsx` thêm ô
   chọn màu + input nhãn có datalist.
4. `src/pomodoro.ts` — engine thuần theo wall-clock (`endsAt`), `rollForward` bù pha khi mở lại,
   `completeNow` ghi phần phút thực chạy, stats theo ngày cắt 60 ngày, parse dữ liệu rác về mặc định.
5. `src/notifications.ts` — báo hiệu hết pha trên khoá `950`, nằm dưới dải `>= 1000` mà `syncNotifications`
   quét, nên lịch trình không bao giờ xoá nhầm thông báo pomodoro.
6. `src/App.tsx` — tick 1 s, effect `rollForward`, toast migration, panel pomodoro, đầu trang hiện đồng hồ.

## Risk and rollback

- **Irreversible steps:** migration `kronium:v1:items` → `kronium:v2:items` trên máy người dùng. Nó chỉ ghi
  thêm key mới, không xoá và không viết lại key v1, nên `slotNumber` và mọi notification ID dẫn xuất giữ nguyên.
- **Undo:** sau merge thì `git revert -m 1 <merge sha>`. Trên máy, bản cũ đọc lại `kronium:v1:items` nguyên
  vẹn nên lịch và báo thức còn; mất mát tối đa là `colorId`/`group` của mục tạo hoặc sửa trên bản v2, cộng
  thống kê pomodoro trong `kronium:v1:pomodoro` (muốn xoá trắng thì remove chính key đó).
- **New dependency, secret or ADR needed:** none — `@capacitor/local-notifications` đã có từ bootstrap.

## Evidence

- **Gate:** `npx tsc --noEmit` exit 0; `npm run build` exit 0. Chạy lại trên bản clone sạch + `npm ci`
  (law 6): exit 0, hash artifact trùng khớp bản cục bộ (`index-Dz_2f45y.css`, `index-C-oeet2J.js`) nên
  không có phụ thuộc mồ côi. CSS build ra đủ cả ba nhóm utility cho **cả 8** màu — kiểm tra ở lớp sản phẩm
  cuối, không tin vào khai báo trong source.
- **RED trước GREEN (law 4):** script 77 assertion thuần (migration, clamp preset, chuỗi 4 phiên
  short/short/short/long, bù 2 giờ đóng app, pause/resume, hoàn tất sớm, parse dữ liệu rác, cắt 60 ngày,
  hệ số tương phản WCAG). Ép `slotNumber: 0` khi migration và xoá key v1 ⇒ **PASS=74 FAIL=3**, đúng ba case
  bảo toàn `slotNumber`/key cũ, exit 1. Khôi phục từ bản sao ⇒ **PASS=77 FAIL=0**, exit 0.
- **Bug RED tìm ra:** `completeNow` trả `committed: 0` dù vừa ghi nhận một phiên vì nó spread kết quả
  `rollForward`; sửa thành `rolled.committed + 1`.
- **Manual check (trình duyệt):** toast migration và key v1 vẫn còn; chip `Tất cả · 4 / Chính quy · 2 /
  Thể dục · 1`, bấm chip thì danh sách còn đúng mục mang nhãn và tiêu đề thành `Lịch T6 · 1 mục · Chính quy`,
  bấm lại trở lại 2 dòng. Sheet có 8 ô màu (min-height 44 px, 4 cột), ô đang chọn khớp `colorId`, datalist
  lấy từ nhãn đã dùng, `maxLength = 24`; đổi Cam → Tím và đổi nhãn rồi lưu thì localStorage nhận
  `colorId: 1`, `group: "Cá nhân"`, `slotNumber: 2` không đổi và row đổi sang `border-c1/45 bg-c1/10`.
  Pomodoro: chọn preset 15 lưu thành preset, bắt đầu tạo `phase: "work"`, tua wall-clock qua `endsAt` thì
  `cycle 0 → 1` + stats `2026-12-18: 1 phiên/15 phút` + toast "Xong phiên tập trung"; "Hoàn tất sớm" ra toast
  "Đã ghi nhận phiên"; nghỉ dài kết thúc reset `cycle 4 → 0`, `session: null` kèm toast "Hết giờ nghỉ" và
  thông báo mô phỏng id 950 "Xong giờ nghỉ".
- **Chưa kiểm chứng được ở máy này:** thông báo nền thật lúc hết phiên và cảm giác hình ảnh ở viewport thật
  (môi trường headless trả `clientWidth = 0` nên chỉ so được computed style: `min-height 44px`, FAB 56 px,
  switch 44×56 px). Cần xác nhận trên máy sau khi cài APK.

## Done when

Gate xanh trên clone sạch đã có; còn thiếu hàng `DONE` trỏ `main` @ `<merge sha>` sau khi người dùng merge,
branch xoá theo law 16, và người dùng xác nhận thông báo nền + hình ảnh trên điện thoại.
