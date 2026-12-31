# Vòng Phố — Hà Nội · PC Native v1.0.17 và Web Edition

Dự án đua xe đường phố Hà Nội được **tách rõ làm 2 phiên bản độc lập** để bạn tự chọn bản phù hợp để tải về chơi ngay hoặc phát triển tiếp:

| Phiên bản | Công nghệ | Điểm mạnh | Cách tải & chơi ngay |
| --- | --- | --- | --- |
| **1. Bản PC Native** *(Khuyên dùng)* | **Godot 4.4.1 · Vulkan/DX12 · Jolt 120 Hz** | **Avenue Driver** với buồng lái 3D, ba gương chiếu hậu, **lái tự do 4 bánh toàn phố**, 399 phố Hoàn Kiếm + **Hồ Tây (Chùa Trấn Quốc)** + **Cầu Long Biên (Sông Hồng)**, **24 xe AI giao thông**, **Đua AI 4 xe**, mưa SSR, khói lốp & vệt phanh | Tải `VongPhoHaNoi-PC-Native-v1.0.17.exe` tại **[PC v1.0.17](https://github.com/linhcoi1559/game-ua-xe/releases/tag/v1.0.17)** hoặc giải nén repo → chạy **`CHOI-BAN-PC-NATIVE.bat`** |
| **2. Bản Web / Desktop** | **Three.js · Vite · Electron** | Chơi được trên trình duyệt (hoặc app Desktop offline), có **Garage mua/độ xe bằng VNĐ**, **Biển số 3D tùy chỉnh**, **Ghost Replay**, **6 Nhiệm vụ Hà Nội**, Vòng Hồ Gươm & Hồ Tây | Tải `VongPhoHaNoi-Web-Desktop-v1.0.1.exe` hoặc `VongPhoHaNoi-Web-Static-v1.0.1.zip` tại **[Web v1.0.1](https://github.com/linhcoi1559/game-ua-xe/releases/tag/v1.0.1)**, hoặc giải nén repo → chạy **`CHOI-BAN-WEB.bat`** |

---

## Cách tải về & Chơi ngay (Không cần cài đặt)

### Tùy chọn A — Chọn đúng bản cần tải ở mục Releases *(Nhanh nhất)*
Vào **[https://github.com/linhcoi1559/game-ua-xe/releases](https://github.com/linhcoi1559/game-ua-xe/releases)** và tải file bạn muốn:
1. **`VongPhoHaNoi-PC-Native-v1.0.17.exe`** — Bản **PC Native 1 file duy nhất** (Windows 64-bit, mở là chơi).
2. **`VongPhoHaNoi-Web-Desktop-v1.0.1.exe`** — Bản **Web đóng gói Desktop Portable** (Windows 64-bit, mở là chơi, tự lưu save ra `%APPDATA%\VongPho-HaNoi\`).
3. **`VongPhoHaNoi-Web-Static-v1.0.1.zip`** — Bản **Web tĩnh (`dist/`)** để đẩy thẳng lên Cloudflare Pages / Vercel / Netlify chơi trên web.

### Tùy chọn B — Tải nguyên kho Git (`Download ZIP` hoặc `git clone`)
1. Bấm **Code → Download ZIP** (hoặc `git clone https://github.com/linhcoi1559/game-ua-xe.git`) rồi giải nén.
2. Chọn bản bạn muốn chơi:
   - Bấm đúp **`CHOI-BAN-PC-NATIVE.bat`** → chơi ngay **Bản PC Native** (`pc-native/play/VongPhoHaNoi.exe`).
   - Bấm đúp **`CHOI-BAN-WEB.bat`** → tự bật server nội bộ (không cần Node.js) và mở **Bản Web** (`web-edition/dist/`).

---

## Avenue Driver · PC Native v1.0.17

**Phố lên đèn** · PC Native dùng bộ vẽ biển hiệu và tủ trưng bày từ bản web. Các cửa sổ gần dùng ảnh phòng và rèm từ three-fenestra, thay đổi theo góc nhìn. Đèn tường, đèn lan can và ánh đèn xe phản chiếu trên kính giúp phân biệt các lớp cảnh ban đêm. Hình xe và nhà phản chiếu vẫn được giản lược.

Chạy `node tools/export-shop-signs.mjs` khi cần tạo lại bộ ảnh cửa hàng. Xem phần đầu tệp để cài thư viện vẽ. Tài nguyên phòng và rèm đi kèm [giấy phép MIT](pc-native/assets/avenue/FENESTRA-LICENSE.txt).

**Đèn bên hiên** · Kính ở gần phản chiếu cột và chụp đèn theo tọa độ trên phố. Các ô kính có hạt nước khi mưa. Một số nhà có cửa chớp, bồn cây dưới cửa sổ, gạch hoa và mái hiên viền chỉ. Vỉa hè có rãnh thoát nước và lan can ven hồ có chân đá. Hình phản chiếu dùng hình khối giản lược để hạn chế chi phí dựng hình.

**Sắc hoa ven hồ** · Kính có thêm bóng dưới xe, viền vòm bánh và chi tiết cửa sổ của nhà đối diện. Khi tia phản chiếu gặp xe, bộ dựng hình giới hạn khoảng dò cảnh vật phía sau. Gương hậu bỏ qua chữ nhỏ, bụi hoa và chi tiết phụ ở độ phân giải thấp. Bổ sung giỏ hoa treo trên cột đèn và phối màu cây theo từng cụm.

**Phố soi bóng** · Kính phản chiếu ánh đèn phố và màu ánh sáng cửa hàng theo vị trí trong bản đồ. Ô kính hoa văn, nẹp đồng, biển gỗ ghép và cây rủ tạo điểm nhấn cho mặt tiền. Ghế dài, bồn cây ốp đất nung và hoa văn lan can bổ sung chi tiết ven hồ. Hình xe và công trình phản chiếu dùng mô hình giản lược.

**Qua góc phố** · Xe AI chuyển hướng dần theo làn ở góc cua. Xe giao thông và đối thủ cập nhật vị trí theo bước vật lý 120 Hz. Tia dò bánh xe bỏ qua thân xe khác. Bộ điều khiển giới hạn mức tăng vận tốc bất thường và lưu vị trí có bánh tiếp đất để khôi phục khi xe rơi khỏi đường. Kính phản chiếu thêm cây theo tọa độ và loại cây trong game, các ô cửa có khung và hình xe có tỉ lệ riêng theo mẫu.

Kè hai bờ sông Hồng chặn thân xe và chừa đủ khoảng trống để qua cầu Long Biên. Ranh giới nước đã lùi ra ngoài các tuyến phố được khảo sát.

Chạy ba bài kiểm tra từ thư mục gốc bằng PowerShell với Godot 4.4.1 trên PATH.

```powershell
godot --headless --fixed-fps 60 --path pc-native --script "$PWD/tools/test-corner.gd"
godot --headless --fixed-fps 60 --path pc-native --script "$PWD/tools/test-impact.gd"
godot --headless --fixed-fps 60 --path pc-native --script "$PWD/tools/test-quay.gd"
```

**Phố trong kính** · Kính cửa hàng, cửa ra vào và cửa sổ phản chiếu các lô nhà ở Hoàn Kiếm theo vị trí và chiều cao trong game. Bản đồ lô nhà có độ phân giải 0,5 m mỗi ô, được dựng một lần khi tải cảnh. Trong phạm vi 42 m từ camera tới kính, hình xe người chơi và tối đa 6 xe giao thông gần nhất được cập nhật theo vị trí, hướng, sơn và đèn. Kính dùng hình khối giản lược, không tái hiện đầy đủ mẫu xe, biển hiệu hay cây xanh.

**Gương phố** · Nhà cao tầng có thêm khung đứng, nẹp sàn và viền mái. Một số tòa văn phòng dùng vách kính rộng. Kính đổi sắc theo góc nhìn, mây, nắng và thời tiết. Hình phố đối diện trên kính được mô phỏng bằng shader để tiết kiệm chi phí dựng hình, nên không khớp chính xác từng tòa nhà và xe đang chạy. Chế độ SSR mặc định ban đêm dùng ít bước dò hơn và bỏ lượt làm mờ theo độ nhám. Chọn **Luôn bật** để dùng đủ các bước và bộ lọc gốc.

**Sắc phố Hà Nội** · Các căn liền kề dùng màu sơn và bề mặt khác nhau, có thêm gạch nung, đá ốp, mái giật cấp và lan can sân thượng. Mái che theo từng ô cửa, biển gỗ và khung viền giúp phân biệt các cửa hàng. Dọc hồ có giỏ cây trên lan can và các bồn lá cao thấp xen kẽ.

**Mùa hoa Hà Nội** · Tán cây có độ cao, độ rộng và sắc lá khác nhau, xen các cụm hoa đỏ cam và tím. Dọc vỉa hè có hàng đá lát so le, bồn cây dây leo và ô đất viền đá ở những chỗ đủ rộng. Một số nhà có thêm ban công sắt, thanh đỡ mái, trụ và ô chớp dưới sân thượng.

**Dọc hồ Gươm** · Lái dọc Đinh Tiên Hoàng và Lê Thái Tổ để xem hàng rào ven hồ, đèn lồng đường phố, bồn hoa, dây leo và sân thượng. Cửa kính dài có khung chia ô và bệ cửa tạo bóng. Cây bụi được chia theo ô 48 m để loại phần ngoài vùng nhìn. Các xe giao thông dùng chung bảng độ dài tích lũy trên mỗi tuyến.

**Phố cửa hàng** · Các căn nhà cùng phía đường chọn kiểu cửa sổ, màu biển, vị trí cửa và ngành hàng dựa trên các mặt tiền gần đó trong phạm vi 18 m. Quầy cà phê, tiệm vải, nhà sách và quán ăn có cách trưng bày riêng. Vật dụng nhỏ được gom theo cụm và chỉ dựng gần xe. Bài đo tự động ghi thêm thời gian khung hình chậm nhất khi xe chạy từ 115 km/h.

**Mặt tiền phố Hà Nội** · Nhà thấp tầng có thêm phào chỉ, trụ có rãnh, khóa vòm và ô kính hình quạt. Các cửa hàng có cửa gỗ hai cánh, nẹp biển hiệu và chân trụ ốp đá. Vật liệu vữa dùng bản đồ màu, pháp tuyến và độ nhám cùng tỉ lệ theo mét giữa các căn nhà. Chi tiết cửa chớp giảm dần ở xa để hạn chế nhấp nháy.

Nhấn **T** đến chế độ **Ban ngày**. Nắng xiên qua tán cây, lá trong bóng râm sẫm hơn phần ngọn. Trên các tuyến phố quanh hồ, một số ban công có thêm bồn cây và giá đỡ. Màu sơn, rèm và độ sáng của kính thay đổi giữa các căn nhà.

Chuyển sang **Đêm phố** bằng phím **T**. Dọc Đinh Tiên Hoàng, Lê Thái Tổ và Tràng Tiền, cửa hàng có thêm đèn treo và ánh sáng dưới biển hiệu. Độ sáng trong phòng thay đổi theo vị trí cửa sổ và rèm. Mặt đường kết hợp phản chiếu màn hình (SSR) với bản đồ ánh sáng từ mặt tiền và cột đèn. Hàng cột và cửa chính Nhà hát Lớn được chiếu sáng khi trời tối.

Nhấn **T** để chuyển thời tiết. Khi khởi động, game dựng trước cảnh mưa trong vài khung hình để tránh khựng ở lần bật mưa đầu tiên. Vệt mưa thay đổi theo vận tốc xe, nước bắn sau lốp mỏng hơn và đèn đường phản chiếu trên mặt đường ướt. Gương dùng bản dựng đơn giản hơn, còn màn hình chính giữ cấu hình phản chiếu trong Garage.

Nhấn **F6** để ngồi vào ghế lái. Corsa 6S, Falco R và Strale 82 có nội thất riêng. Vô lăng, tay lái, tốc độ và cấp số thay đổi theo xe. Khi trời mưa, cần gạt hoạt động trên kính trước. Giữ **E** để nhìn gương bên phải hoặc **B** để nhìn thẳng ra sau.

Ba gương dùng chung một camera phía sau, cập nhật khoảng 20 lần mỗi giây khi game chạy ở 60 FPS. Trong bản tải từ kho mã nguồn, hãy giữ `VongPhoHaNoi.exe` và `VongPhoHaNoi.pck` cùng thư mục. Bản PC tải từ GitHub Releases chỉ cần một file EXE.

Bản Web và Electron giữ nguyên tại [v1.0.1](https://github.com/linhcoi1559/game-ua-xe/releases/tag/v1.0.1). Bản PC chạy độc lập với thư mục web.

## Phím điều khiển (Bản PC Native)

| Phím | Chức năng |
| --- | --- |
| `W` / `S` hoặc `↑` / `↓` | Ga / Phanh 4 bánh (giữ `S` khi dừng để lùi) |
| `A` / `D` hoặc `←` / `→` | Đánh lái tự do |
| `SPACE` | Phanh tay Drift (để lại vệt phanh & khói lốp) |
| `SHIFT` | Nitro tăng tốc |
| `V` | Bắt đầu Đua AI 4 xe (vòng Hồ Gươm / Hồ Tây) |
| `1` / `2` / `3` | Đổi nhanh 3 siêu xe (`Corsa 6S`, `Falco R`, `Strale 82`) |
| `C` | Chuyển qua 5 góc nhìn |
| `F6` | Chuyển giữa buồng lái và góc sau xe |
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

### Xuất và kiểm tra bản PC

Từ thư mục gốc, dùng Godot 4.4.1 có Windows export templates và chạy trong PowerShell.

```powershell
godot --headless --path pc-native --import
godot --headless --path pc-native --export-release "Windows Desktop Split" "play/VongPhoHaNoi.exe"
New-Item -ItemType Directory -Force release-native
godot --headless --path pc-native --export-release "Windows Desktop" "../release-native/VongPhoHaNoi-PC-Native-v1.0.17.exe"
./tools/test-driver.ps1
./tools/test-driver.ps1 -RainOnly
./tools/test-driver.ps1 -NightOnly
./tools/test-driver.ps1 -DayOnly
./tools/test-driver.ps1 -DayOnly -Split
```

Bộ kiểm tra mở game toàn màn hình 1920 × 1080, đo hiệu năng và lưu ảnh cùng nhật ký ở thư mục gốc. Tài nguyên đã chuyển đổi có sẵn trong `pc-native/assets/avenue/`. Xem [giấy phép Strada](pc-native/assets/avenue/STRADA-LICENSE.txt) và `tools/export-driver.mjs` nếu cần tạo lại dữ liệu buồng lái.
