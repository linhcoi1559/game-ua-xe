HƯỚNG DẪN NẠP MODEL 3D THẬT (.GLB) CHO CÁC CÔNG TRÌNH HÀ NỘI
==============================================================

Bạn có thể đặt các file .glb (scan photogrammetry, Sketchfab, hoặc sinh từ ảnh chụp
thật bằng Hunyuan3D-2 / Tripo3D) vào thư mục này rồi khai báo trong `manifest.json`:

Ví dụ `manifest.json`:
{
  "models": {
    "ly-thai-to": "ly-thai-to.glb",
    "nha-bat-giac": "nha-bat-giac.glb",
    "nha-hat-lon": "nha-hat-lon.glb"
  }
}

Hoặc mở game -> nhấn ESC (Cài đặt) -> chọn công trình -> nhấn "Nạp file .GLB"
để thay thế trực tiếp ngay trong trình duyệt. Game sẽ tự căn tâm, hạ sát mặt đất,
căn chiều cao chuẩn và gắn chiếu sáng + đổ bóng tự động.
