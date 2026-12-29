# Vòng Phố — Hà Nội (Native PC Edition)

Game đua xe **lái tự do toàn phố Hà Nội (Free-Roam 4 bánh)** chạy thuần **Native PC (Godot 4.4.1 · Vulkan / DirectX 12 · Jolt Physics 120 Hz)** — không cần trình duyệt, tải về giải nén là chơi ngay.

---

## Cách tải về & Chơi ngay (Windows 64-bit)

### Cách 1 — Tải toàn bộ repo này xuống là chơi được luôn
1. Bấm nút **Code → Download ZIP** (hoặc chạy `git clone https://github.com/linhcoi1559/game-ua-xe.git`).
2. Giải nén thư mục vừa tải.
3. Bấm đúp **`CHOI-GAME.bat`** (hoặc mở trực tiếp **`play/VongPhoHaNoi.exe`**) để vào game ngay!

### Cách 2 — Tải 1 file `.exe` duy nhất (Releases)
- Vào mục **[Releases](https://github.com/linhcoi1559/game-ua-xe/releases)** của repo này và tải file **`VongPhoHaNoi.exe`** (~125 MB, đã đóng gói gộp sẵn mọi tài nguyên vào 1 file duy nhất) rồi bấm mở trực tiếp.

> Yêu cầu: Windows 10/11 64-bit, card đồ họa hỗ trợ Vulkan / DirectX 12 (chạy mượt **60–100 FPS** trên GTX 1650 trở lên).

---

## Tính năng nổi bật

- **Vật lý 4 bánh lái tự do (Jolt Physics 120 Hz)**: Hệ thống treo độc lập 4 bánh (`RayCast3D`), rẽ tự do mọi ngã tư, quay đầu, leo dốc cầu, trượt ngang bằng phanh tay (`Space`), tính điểm **Drift Combo**, khói lốp và hộp số 6 cấp (tự động hoặc số tay `Z`/`X`).
- **3 Siêu xe 3D High-Poly**: `Corsa 6S` (518 HP cân bằng), `Falco R` (702 HP V10 tốc độ đỉnh), `Strale 82` (362 HP nhẹ chuyên Drift) — đổi xe nóng bằng phím `1` / `2` / `3`, tùy biến 8 màu sơn Clearcoat và độ công suất `100%–160%`.
- **Bản đồ Hà Nội liền mạch từ dữ liệu OpenStreetMap thật**:
  - **399 tuyến phố Hoàn Kiếm & Phố Cổ** + **1.636 tòa nhà có va chạm thật** (Đinh Tiên Hoàng, Lê Thái Tổ, Tràng Tiền, Nhà Hát Lớn, Hàng Khay, Hai Bà Trưng, Tượng đài Lý Thái Tổ, Nhà Bát Giác, Tháp Rùa, Cầu Thê Húc...).
  - **Mở rộng Đường Thanh Niên – Hồ Tây & Hồ Trúc Bạch**: Chùa Trấn Quốc 11 tầng trên bán đảo, Đền Quán Thánh, đại lộ ven hồ tốc độ cao.
  - **Cầu Long Biên bắc qua Sông Hồng**: Đường dẫn dốc 3D leo lên độ cao `8,2 m` chạy xuyên qua 5 nhịp giàn thép lịch sử sang Long Biên.
- **24 xe AI giao thông tự do**: Chạy tuần hoàn trên mạng lưới phố Hoàn Kiếm, Hồ Tây và Cầu Long Biên, tự bật đèn pha/đèn phanh và giảm tốc né xe bạn.
- **Chế độ Đua AI (4 xe)**: Nhấn **`V`** (hoặc chọn trong Garage) để đua 2 vòng với 3 tay lái đối thủ AI qua cổng sáng Checkpoint 3D trên vòng **Hồ Gươm** hoặc **Hồ Tây · Thanh Niên**.
- **4 Chế độ Thời tiết & Ánh sáng (`T`)**: Hoàng hôn, Đêm phố (phản chiếu SSR & đèn đường), Trời mưa (mưa 3D + mặt đường ướt bóng), Ban ngày.

---

## Phím điều khiển

| Phím | Chức năng |
| --- | --- |
| `W` / `S` hoặc `↑` / `↓` | Ga / Phanh 4 bánh (giữ `S` khi dừng để lùi) |
| `A` / `D` hoặc `←` / `→` | Đánh lái tự do |
| `SPACE` | Phanh tay Drift |
| `SHIFT` | Nitro tăng tốc |
| `V` | Bắt đầu Đua AI 4 xe (vòng gần nhất) |
| `1` / `2` / `3` | Đổi nhanh siêu xe |
| `C` | Đổi góc nhìn Camera (4 góc) |
| `Q` / `E` / `B` | Liếc trái / Liếc phải / Nhìn phía sau |
| `T` | Đổi thời tiết (Hoàng hôn / Đêm / Mưa / Ngày) |
| `Z` / `X` | Về số / Lên số (khi bật Hộp số tay) |
| `G` hoặc `ESC` | Mở Garage, Độ xe, Đua AI, Đồ họa & Dịch chuyển nhanh |
| `R` | Đưa xe về lại đường |
| `M` | Tắt / Bật âm thanh động cơ |
| `F11` | Chế độ Toàn màn hình |

---

## Cấu trúc mã nguồn

- [`play/`](play/) — Bản game PC đã đóng gói sẵn (`VongPhoHaNoi.exe` + `VongPhoHaNoi.pck`), chạy trực tiếp qua `CHOI-GAME.bat`.
- [`godot-native/`](godot-native/) — Toàn bộ mã nguồn dự án **Godot 4.4.1 Native PC** (GDScript, shader, tài nguyên `.glb`, bản đồ OSM Hà Nội).
- [`src/`](src/) & [`electron/`](electron/) — Phiên bản Web / Electron gốc của dự án (tham khảo & nguồn xuất tài nguyên).
- [`tools/export-godot-assets.mjs`](tools/export-godot-assets.mjs) — Script chuyển đổi model `.car` sang `.glb` PBR cho Godot.
