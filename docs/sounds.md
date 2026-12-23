# Âm thanh

Mỗi hành động có một slot. Không có file thì app dùng âm tự tạo (Web Audio).
Muốn thay: đặt file vào `public/sounds/` với tên `<slot>.mp3` (hoặc `.ogg`, `.wav`, `.m4a`), rồi `npm run deploy`.

| Slot | Khi nào |
|---|---|
| roll | Làm mới shop |
| buy | Mua tướng |
| sell | Bán tướng |
| buy_xp | Mua XP (không lên level) |
| level_up | Lên level |
| target_seen | Tướng mục tiêu xuất hiện trong shop |
| error | Thao tác bị chặn (thiếu vàng, hàng chờ đầy…) |
| countdown / go | Mỗi giây đếm ngược / lúc bắt đầu |
| time_warning | Mỗi giây trong 5 giây cuối |
| end | Kết thúc buổi luyện |
| drag / drop | Nhấc / đặt unit |
| hover | Rê chuột qua thẻ shop |
| click | Chọn unit |

File nên ngắn (dưới 1 giây, riêng upgrade/end có thể dài hơn) và đã cắt khoảng lặng ở đầu.
Kiểm tra file: `npm run sounds:check` (báo file HTML/rỗng/sai định dạng/sai tên).

Nguồn tự do: kenney.nl (CC0), freesound.org (lọc CC0), sfxr.me (tự tạo).
