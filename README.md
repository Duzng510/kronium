# Kronium

Thời gian biểu lặp theo thứ trong tuần kèm bộ hẹn giờ Pomodoro, chạy hoàn toàn ngoại tuyến trên Android.
Dữ liệu nằm trong `localStorage` của máy, báo thức do hệ thống Android bắn nên vẫn chạy khi app bị đóng.

- `appName = Kronium`, `appId = com.duzng.kronium`
- Notification channel: `kronium-alerts`
- Stack: Vite + React + TypeScript + Tailwind v4, bọc bằng Capacitor (`@capacitor/local-notifications`)

## Chạy trên trình duyệt

```bash
npm ci
npm run dev
```

Trên trình duyệt không có quyền thông báo thật: app chạy chế độ web preview và mô phỏng thông báo bằng
toast ngay trên màn hình.

## Chạy trên điện thoại

```bash
npm run build          # tạo dist/
npx cap sync android   # chép dist/ vào android/app/src/main/assets/public
cd android && ./gradlew assembleDebug
```

Cần Android SDK (Android Studio hoặc `cmdline-tools`). Nếu không muốn cài SDK, dùng workflow CI bên dưới.

## Build APK bằng GitHub Actions

`.github/workflows/build-apk.yml` chạy mỗi lần push vào `main` (và chạy tay được qua
*Actions → Build APK → Run workflow*):

`npm ci` → `npm run build` → `npx cap sync android` → `./gradlew assembleDebug` → upload artifact
`tên: kronium-apk`.

Tải `app-debug.apk` từ mục **Artifacts** của run, cài trực tiếp lên máy.

## Sau khi cài lên máy

1. **Thông tin ứng dụng → Pin → Không hạn chế.** Bỏ qua bước này thì Android có thể hoãn báo thức khi app
   chạy nền.
2. Cấp quyền **thông báo**, và quyền **báo thức chính xác / Alarms & reminders** nếu máy hỏi.
3. Mở app, vào **Cài đặt / Báo thức** → bấm **Test thông báo sau 5 giây** để xác nhận, rồi
   **Đồng bộ lại báo thức**.

## Dữ liệu

Key `kronium:v2:items`. Mỗi mục gồm `id`, `slotNumber` (duy nhất, sinh notification ID
`1000 + slotNumber * 10 + thứ`), `title`, `daysOfWeek` (0 = CN … 6 = T7), `startTime`, `endTime`,
`remindBeforeMinutes` (0–1439), `note`, `enabled`, `colorId` (0–7, index vào bảng màu cố định),
`group` (nhãn tự do, tối đa 24 ký tự, rỗng = chưa phân loại).

Lần mở app đầu tiên trên bản mới, dữ liệu đọc từ `kronium:v1:items`, điền `colorId = 0` / `group = ""`
rồi ghi sang key v2; **key v1 vẫn giữ nguyên** nên `slotNumber` — và toàn bộ lịch báo thức — không đổi.

Export/Import JSON mang `version: 2`; mở file `version: 1` vẫn chạy, thiếu `slotNumber` hoặc trùng số thì
gán lại. Ba mục mẫu chỉ được nạp khi cả hai key chưa từng tồn tại; xoá hết lịch thì app không tự nạp lại.

Khoá thông báo: `999` cho nút test, `950` cho pomodoro, `>= 1000` cho lịch trình.

## Pomodoro

Key riêng `kronium:v1:pomodoro`, không chung với lịch trình. Phiên chạy theo đồng hồ wall-clock
(`endsAt`), nên đồng hồ vẫn đúng khi app bị đóng và tự bù sang pha nghỉ khi mở lại. Preset cố định
15/25/50 phút, nghỉ ngắn 5 phút, nghỉ dài 15 phút sau mỗi 4 phiên; kết thúc nghỉ là về trạng thái rảnh.
Thống kê số phiên và số phút theo ngày của máy, giữ 60 ngày gần nhất. Hết phiên hoặc hết giờ nghỉ, app
bắn thông báo `950` — trên Android thì chạy cả khi app bị đóng.

## Kiểm tra

```bash
npx tsc --noEmit
npm run build
npx cap sync android
```
