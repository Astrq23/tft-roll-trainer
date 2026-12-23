# Mẫu pack cho một mùa

1. Copy thư mục này thành `packs-src/<tên-mùa>/`.
2. Sửa `pack.json`: `id` (chữ thường, số, `-`), `name`, `version`. Chỉnh `rulesetOverrides` theo mùa (tổng tỉ lệ mỗi level = 100), hoặc xóa khối đó để dùng ruleset mặc định.
3. Điền `traits.csv`, mỗi dòng một tộc/hệ:
   `Ironroot,#7a9a4a,ironroot.png,2;4;6`
4. Điền `champions.csv`, mỗi dòng một tướng, tộc/hệ cách nhau bằng `;`:
   `brannik,Brannik,1,Ironroot;Vanguard,brannik.png`
5. Bỏ ảnh portrait và icon vào `images/` (png/jpg/webp), đúng tên file đã ghi trong CSV. Cột ảnh để trống thì app dùng ảnh tạo tự động.
6. Chạy `npm run pack -- packs-src/<tên-mùa>` rồi nạp `public/packs/<id>/pack.json` ở màn Setup.

Chỉ đóng gói tên và hình ảnh mà bạn có quyền sử dụng. Định dạng chi tiết: `docs/pack-format.md`.
