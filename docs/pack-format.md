# Champion pack — định dạng v2

Pack mô tả bể tướng của một mùa: tướng, tộc/hệ và (tùy chọn) các thông số ruleset riêng của mùa đó.
App nạp pack ở màn **Setup → Nạp champion pack (JSON)**. Pack v1 (chỉ `champions` + `traitColors`) vẫn dùng được.

> Chỉ đóng gói tên và hình ảnh mà bạn có quyền sử dụng.

## Cách 1 — dùng script đóng gói (khuyên dùng)

Chuẩn bị một thư mục (xem mẫu `packs-src/example/`):

```
packs-src/<mùa>/
├── pack.json        # metadata + rulesetOverrides (tùy chọn)
├── champions.csv    # id,name,cost,traits,portrait[,enabled]
├── traits.csv       # name,color,icon,breakpoints   (tùy chọn)
└── images/          # ảnh portrait và icon tộc/hệ
```

- `traits` trong `champions.csv` phân tách bằng `;` (ví dụ `Ironroot;Vanguard`).
- `portrait` / `icon`: tên file trong `images/` (sẽ được copy) hoặc URL `https://…`.
- `breakpoints`: các mốc kích hoạt, phân tách `;` (ví dụ `2;4;6`).
- `enabled`: để trống = bật; `0`/`false` = loại khỏi bể tướng.

Chạy:

```bash
npm run pack -- packs-src/<mùa>
```

Kết quả: `public/packs/<id>/pack.json` và ảnh trong `public/packs/<id>/img/`. Ảnh được tham chiếu dạng `/packs/<id>/img/...`
nên app (dev và build) hiển thị trực tiếp. Script báo lỗi theo dòng CSV (thiếu ảnh, cost sai, tộc/hệ chưa khai báo, trùng id)
và không ghi file nếu còn lỗi.

## Cách 2 — viết JSON trực tiếp

```json
{
  "format": "roll-trainer-pack",
  "formatVersion": 2,
  "id": "my-season",
  "name": "My Season",
  "version": "1.0.0",
  "traits": [
    { "name": "Ironroot", "color": "#7a9a4a", "iconUrl": "/packs/my-season/img/ironroot.png", "breakpoints": [2, 4, 6] }
  ],
  "rulesetOverrides": {
    "poolSizeByCost": { "1": 29, "2": 22, "3": 18, "4": 12, "5": 10 },
    "shopOdds": { "8": [16, 20, 35, 25, 4] }
  },
  "champions": [
    { "id": "brannik", "name": "Brannik", "cost": 1, "traits": ["Ironroot"], "portraitUrl": "/packs/my-season/img/brannik.png" }
  ]
}
```

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `id` | ✓ | chữ, số, `-`, `_`; không dùng `default` |
| `name` | ✓ | tên hiển thị của pack |
| `champions[]` | ✓ | ≥ 5 tướng; `id` duy nhất; `cost` 1–5; tối đa 6 tộc/hệ |
| `champions[].portraitUrl` | | http(s), `data:image/…` hoặc đường dẫn bắt đầu bằng `/` |
| `traits[]` | | nếu có, mọi tộc/hệ của tướng phải được khai báo ở đây |
| `rulesetOverrides` | | ghi đè ruleset gốc cho mùa này: `shopOdds` (mỗi level đủ 5 số, tổng 100), `poolSizeByCost` (phải có mọi cost mà pack dùng), `rollCost`, `xpCost`, `xpPerPurchase`, `xpToNext`, `benchSize`, `maxLevel`, `boardCapacityByLevel` |

Khi pack có `rulesetOverrides`, phiên bản ruleset của session đổi thành `<gốc>+<packId>@<version>`;
replay ghi bằng số liệu khác sẽ được nhận diện là không tương thích.
