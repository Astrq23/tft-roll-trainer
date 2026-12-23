# Roll Trainer

Ứng dụng luyện roll shop cho game auto-battler (Standard Mode), triển khai theo `plan.md`.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests: engine, opportunity, analytics, upgrade preview
npm run build
```

## Cấu trúc
- `src/domain/game` — engine thuần TS: commands, shop (seeded), economy, inventory, upgrade, selectors (ViewModel + upgrade preview)
- `src/domain/opportunity` — vòng đời Opportunity (per-slot): OPEN/BLOCKED/PURCHASED/MISSED/EXPIRED/CLOSED_BLOCKED
- `src/domain/analytics` — báo cáo kết quả (miss rate, latency, breakdown)
- `src/data` — ruleset có version và champion pack (roster gốc mặc định)
- `src/features` — các màn hình React (home, setup, game, results) + Zustand store
- `src/infrastructure` — PRNG mulberry32, persistence localStorage (khôi phục bằng replay command log)

## Champion pack tùy chỉnh
Ở màn Setup → "Nạp champion pack (JSON)". Pack được kiểm tra bằng Zod; `portraitUrl` hiển thị trên shop/bench/board.
Chỉ nạp dữ liệu và hình ảnh bạn có quyền sử dụng.

## Quyết định đã chốt (plan §14)
- Ruleset: training ruleset độc lập, đánh dấu "rút gọn" trong UI (không có lãi/chuỗi/thu nhập theo vòng/combat).
- Granularity: per slot; báo cáo thêm view gộp theo tướng/shop.
- Wrong purchase: chỉ ghi event + đếm riêng, không tính vào Miss.
- Expired: báo riêng. Refresh khi cơ hội đang bị chặn → `CLOSED_BLOCKED` (không phải Miss).
- Pause: tùy chọn theo scenario; đồng hồ và thời gian của opportunity cùng dừng.
- Persistence: local-first. Board: chỉ quản lý unit/capacity, không có trait synergy.
