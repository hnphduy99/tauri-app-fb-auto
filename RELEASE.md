# Hướng dẫn Build & Release (AutoPost FB)

## 1. Thiết lập ký số cho Auto-Update (chỉ làm 1 lần)

Tauri Updater yêu cầu chữ ký số để xác thực bản cập nhật trước khi tự động cài đặt.

1. Tạo cặp khoá ký (lưu ngoài thư mục dự án, **không bao giờ commit file `.key`**):
   ```bash
   npx tauri signer generate -w ~/.tauri/autopost-fb.key
   ```
2. Copy nội dung file public key (`~/.tauri/autopost-fb.key.pub`) dán vào trường `"pubkey"` trong `src-tauri/tauri.conf.json`:
   ```json
   "plugins": {
     "updater": {
       "pubkey": "<DÁN_PUBLIC_KEY_VÀO_ĐÂY>",
       "endpoints": [
         "https://github.com/hnphduy99/tauri-app-fb-auto/releases/latest/download/latest.json"
       ]
     }
   }
   ```
3. Mở GitHub Repo **Settings → Secrets and variables → Actions → New repository secret**, thêm 2 secret:
   - `TAURI_SIGNING_PRIVATE_KEY`: toàn bộ nội dung file `~/.tauri/autopost-fb.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: mật khẩu bạn đặt khi tạo key (bỏ trống nếu không đặt)

## 2. Đẩy code lần đầu lên GitHub

```bash
git init
git branch -M main
git remote add origin https://github.com/hnphduy99/tauri-app-fb-auto.git
git add .
git commit -m "feat: initial release setup"
git push -u origin main
```

Mỗi khi push lên nhánh `main` (hoặc push tag `v*`, hoặc bấm **Run workflow** trong tab Actions), GitHub Actions sẽ tự động:
- Build cho **macOS (Apple Silicon & Intel)**, **Windows (x64)** và **Linux (AppImage & deb)**.
- Tạo Release `v<version>` kèm file `latest.json` đã ký để các máy đang sử dụng nhận thông báo cập nhật.

## 3. Quy trình phát hành phiên bản mới

Để các app đang cài đặt nhận ra bản mới, hãy tăng version trước khi push:

```bash
npm run release:bump -- 0.1.1
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
git commit -m "chore: release v0.1.1"
git push origin main
```

## 4. Build thủ công trên máy cá nhân

| Nền tảng | Lệnh |
| --- | --- |
| macOS (kiến trúc hiện tại) | `npm run build:mac` |
| macOS Apple Silicon (arm64) | `npm run build:mac:arm64` |
| macOS Intel (x64) | `npm run build:mac:x64` |
| macOS Universal | `npm run build:mac:universal` |
| Windows (chạy trên Windows) | `npm run build:win` |
| Windows cross-compile từ macOS | `npm run build:win-x64` |
| Linux (AppImage + deb) | `npm run build:linux` |

## 5. Checklist trước khi phát hành chính thức

- [ ] Đã dán `pubkey` vào `src-tauri/tauri.conf.json` và thêm `TAURI_SIGNING_PRIVATE_KEY` vào GitHub Secrets.
- [ ] Kiểm tra icon ứng dụng trong `src-tauri/icons/` (đủ `.icns`, `.ico`, `.png`).
- [ ] Chạy `npm run build` và `cargo test --manifest-path src-tauri/Cargo.toml` đều pass.
- [ ] Nếu phân phối macOS cho người dùng ngoài, cân nhắc bổ sung Apple Developer Signing / Notarization sau này để tránh cảnh báo Gatekeeper.
