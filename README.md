# AffStudio AI — Studio Tự Động Dựng Video Affiliate 9:16 Tối Ưu Chi Phí

Ứng dụng Web trọn gói **2-trong-1** thay thế quy trình bot Telegram thô bằng giao diện Studio trực quan 60fps — chạy **miễn phí 100% không cần thẻ Visa/Mastercard**.

## Tính năng nổi bật

1. **Trạm 1 · Kho Sản Phẩm & AI Bóc Tách Kịch Bản**
   - Quản lý danh sách sản phẩm TikTok Shop (ID sản phẩm, giá deal, hoa hồng %, ảnh chính + ảnh PiP, link video mẫu).
   - Nhập hàng loạt từ file **CSV** hoặc gửi tự động từ **iPhone (iOS Shortcut Webhook)**.
   - Tự động sinh **3 biến thể kịch bản bán hàng** (Tạp Hóa gần gũi / Đánh trúng nỗi đau / Flash Sale 15s) bằng **Gemini 2.5 Flash Free Tier** (lấy key miễn phí tại `aistudio.google.com`, không cần thẻ) hoặc bộ công thức bán hàng nội bộ 0đ.

2. **Trạm 2 · Studio Dựng Video Lai 9:16 (Xem trước 60fps)**
   - **5 Template chuyên nghiệp đổi trong 1 click:** *Tạp Hóa PiP Pro* (nâng cấp từ phong cách clip mẫu), *Split-Screen So Sánh*, *Flash Sale Cao Cấp*, *Review UGC Tự Nhiên*, *Hybrid AI Hook (Veo)*.
   - **Khung Picture-in-Picture (PiP)** bo góc đổ bóng mượt, chọn vị trí, nhãn chú thích và thay ảnh/clip bất kỳ.
   - **Phụ đề động Karaoke TikTok** (tô sáng từng chữ khi đọc) với 4 kiểu chữ + nút bật **Khung An Toàn TikTok** để không bao giờ bị icon/caption TikTok che mất nội dung.
   - **Kho Nhân Vật (Character Bank)** & tùy chọn gọi **Google Veo AI** chỉ cho cảnh Hook 5s để giảm 80%+ chi phí.
   - **Xuất video trực tiếp ngay trên trình duyệt bằng GPU (0đ server)** kèm nhạc nền Web Audio không bản quyền & giọng đọc tiếng Việt.

3. **Trạm 3 · Xưởng Render Hàng Loạt & Nhân Bản Biến Thể**
   - Chọn 1 sản phẩm → tự sinh 1–6 biến thể xoay vòng Hook, Template, Màu phụ đề & vị trí PiP chống trùng lặp.
   - Hiển thị chi phí thực tế từng video và tự động gửi báo cáo về **Telegram Bot** khi xong lô.

4. **Trạm 4 · Kho Kênh TikTok & Backend FFmpeg / Edge-TTS**
   - Theo dõi số video sẵn sàng / đã đăng của từng kênh + copy trọn bộ `Caption + Hashtag + ID SP`.
   - Khi chạy kèm Backend (Render Free / máy cá nhân): mở khóa **giọng đọc tiếng Việt Neural miễn phí (`vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural`)** + **đóng gói MP4 H.264/AAC bằng FFmpeg**.

---

## Cách đẩy lên Web 100% Miễn phí (KHÔNG cần thẻ tín dụng)

### Cách 1: Thuần Web trên Vercel / Cloudflare Pages (Nhanh nhất, chạy 24/7, 0đ)
👉 **[Bấm để Deploy 1-Click lên Vercel (Miễn phí, không cần thẻ)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fhaibanhvinhtuy1111%2Faffstudio-ai)**

1. Đăng nhập Vercel (hoặc Cloudflare Pages) bằng **GitHub**.
2. Bấm **Create / Deploy** — sau ~40 giây là có ngay link web HTTPS chạy live!
3. Dựng & xuất video 9:16 trực tiếp bằng GPU trình duyệt, **0đ server, không ngủ server**.

### Cách 2: Full Web + Backend FFmpeg & Giọng Việt Edge-TTS trên Render Free (0đ, không cần thẻ)
👉 **[Bấm để Deploy 1-Click lên Render Free (Kèm FFmpeg + Edge-TTS)](https://render.com/deploy?repo=https://github.com/haibanhvinhtuy1111/affstudio-ai)**

1. Đăng nhập Render bằng **GitHub**, chọn gói **Free** → bấm **Apply / Deploy**.
2. Sau ~3 phút bạn có ngay link web tích hợp đầy đủ **giọng đọc Neural tiếng Việt miễn phí (`Hoài My` / `Nam Minh`) + xuất MP4 H.264 FFmpeg + iOS Shortcut Webhook**!

### Cách 3: Chạy ngay trên máy tính cá nhân (Mạnh nhất, không giới hạn)
```bash
npm install
npm run build
npm start
# Mở trình duyệt tại http://localhost:8787
```
