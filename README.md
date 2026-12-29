# Vòng Phố — Hà Nội (2 Phiên Bản: PC Native & Web Edition)

Dự án đua xe đường phố Hà Nội được **tách rõ làm 2 phiên bản độc lập** để bạn tự chọn bản phù hợp để tải về chơi ngay hoặc phát triển tiếp:

| Phiên bản | Công nghệ | Điểm mạnh | Cách tải & chơi ngay |
| --- | --- | --- | --- |
| **1. Bản PC Native** *(Khuyên dùng)* | **Godot 4.4.1 · Vulkan/DX12 · Jolt 120 Hz** | Chạy thuần card rời **60–100 FPS**, **lái tự do 4 bánh toàn phố**, 399 phố Hoàn Kiếm + **Hồ Tây (Chùa Trấn Quốc)** + **Cầu Long Biên (Sông Hồng)**, **24 xe AI giao thông**, **Đua AI 4 xe**, mưa SSR, khói lốp & vệt phanh | Tải `VongPhoHaNoi-PC-Native-v1.0.1.exe` tại **[Releases](https://github.com/linhcoi1559/game-ua-xe/releases)** hoặc giải nén repo → chạy **`CHOI-BAN-PC-NATIVE.bat`** |
| **2. Bản Web / Desktop** | **Three.js · Vite · Electron** | Chơi được trên trình duyệt (hoặc app Desktop offline), có **Garage mua/độ xe bằng VNĐ**, **Biển số 3D tùy chỉnh**, **Ghost Replay**, **6 Nhiệm vụ Hà Nội**, Vòng Hồ Gươm & Hồ Tây | Tải `VongPhoHaNoi-Web-Desktop-v1.0.1.exe` hoặc `VongPhoHaNoi-Web-Static-v1.0.1.zip` tại **[Releases](https://github.com/linhcoi1559/game-ua-xe/releases)**, hoặc giải nén repo → chạy **`CHOI-BAN-WEB.bat`** |

---

## Cách tải về & Chơi ngay (Không cần cài đặt)

### Tùy chọn A — Chọn đúng bản cần tải ở mục Releases *(Nhanh nhất)*
Vào **[https://github.com/linhcoi1559/game-ua-xe/releases](https://github.com/linhcoi1559/game-ua-xe/releases)** và tải file bạn muốn:
1. **`VongPhoHaNoi-PC-Native-v1.0.1.exe`** — Bản **PC Native 1 file duy nhất** (Windows 64-bit, mở là chơi).
2. **`VongPhoHaNoi-Web-Desktop-v1.0.1.exe`** — Bản **Web đóng gói Desktop Portable** (Windows 64-bit, mở là chơi, tự lưu save ra `%APPDATA%\VongPho-HaNoi\`).
3. **`VongPhoHaNoi-Web-Static-v1.0.1.zip`** — Bản **Web tĩnh (`dist/`)** để đẩy thẳng lên Cloudflare Pages / Vercel / Netlify chơi trên web.

### Tùy chọn B — Tải nguyên kho Git (`Download ZIP` hoặc `git clone`)
1. Bấm **Code → Download ZIP** (hoặc `git clone https://github.com/linhcoi1559/game-ua-xe.git`) rồi giải nén.
2. Chọn bản bạn muốn chơi:
   - Bấm đúp **`CHOI-BAN-PC-NATIVE.bat`** → chơi ngay **Bản PC Native** (`pc-native/play/VongPhoHaNoi.exe`).
   - Bấm đúp **`CHOI-BAN-WEB.bat`** → tự bật server nội bộ (không cần Node.js) và mở **Bản Web** (`web-edition/dist/`).

---

## Phím điều khiển (Bản PC Native)

| Phím | Chức năng |
| --- | --- |
| `W` / `S` hoặc `↑` / `↓` | Ga / Phanh 4 bánh (giữ `S` khi dừng để lùi) |
| `A` / `D` hoặc `←` / `→` | Đánh lái tự do |
| `SPACE` | Phanh tay Drift (để lại vệt phanh & khói lốp) |
| `SHIFT` | Nitro tăng tốc |
| `V` | Bắt đầu Đua AI 4 xe (vòng Hồ Gươm / Hồ Tây) |
| `1` / `2` / `3` | Đổi nhanh 3 siêu xe (`Corsa 6S`, `Falco R`, `Strale 82`) |
| `C` | Đổi góc nhìn Camera (4 góc) |
| `Q` / `E` / `B` | Liếc trái / Liếc phải / Nhìn phía sau |
| `T` | Đổi thời tiết (Hoàng hôn / Đêm phố / Trời mưa / Ban ngày) |
| `Z` / `X` | Về số / Lên số (khi bật Hộp số tay) |
| `G` hoặc `ESC` | Mở Garage, Độ xe, Đua AI, Đồ họa & Dịch chuyển nhanh |
| `R` | Đưa xe về lại đường |
| `M` | Tắt / Bật âm thanh động cơ |
| `F11` | Toàn màn hình |

---

## Cấu trúc thư mục phát triển độc lập

```text
game-ua-xe/
├── CHOI-BAN-PC-NATIVE.bat       # Mở nhanh Bản PC Native
├── CHOI-BAN-WEB.bat             # Mở nhanh Bản Web (không cần cài Node.js)
├── pc-native/                   # Toàn bộ dự án Bản PC Native (Godot 4.4.1)
│   ├── play/                    #   Bản build sẵn: VongPhoHaNoi.exe + VongPhoHaNoi.pck
│   ├── project.godot            #   Mở trực tiếp bằng Godot 4.4.1 để phát triển tiếp
│   ├── scripts/                 #   Vật lý 4 bánh Jolt, giao thông AI, đua AI, Hồ Tây & Cầu Long Biên
│   ├── shaders/                 #   Shader bầu trời hoàng hôn, mặt đường ướt, phố cổ, nước, lá cây
│   └── assets/                  #   3 siêu xe .glb, dữ liệu OSM Hà Nội, PBR & ảnh mặt tiền thật
├── web-edition/                 # Toàn bộ dự án Bản Web & Electron (Three.js + Vite)
│   ├── dist/                    #   Bản Web tĩnh đã build sẵn
│   ├── src/                     #   Mã nguồn Three.js, Garage, Ghost Replay, Nhiệm vụ
│   ├── electron/                #   Vỏ đóng gói Electron Desktop
│   ├── tests/                   #   25 unit test (chạy: cd web-edition && npm test)
│   └── package.json
└── tools/                       # Script chuyển đổi tài nguyên giữa bản Web và Godot Native
```

### Phát triển tiếp từng bản riêng biệt
- **Phát triển Bản PC Native**: mở file `pc-native/project.godot` trong **Godot 4.4.1**, hoặc xuất lại bằng CLI (`--path pc-native --export-release`).
- **Phát triển Bản Web**: chạy `cd web-edition`, sau đó `npm install`, `npm run dev` (hoặc `npm test`, `npm run build`, `npm run electron:build`).
