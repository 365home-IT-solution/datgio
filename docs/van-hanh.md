# Vận hành datgio.vn

Dành cho người quản trị máy chủ. Môi trường thử hiện tại: **local.datgio.vn** (VPS, tài khoản `dev`).

## Cách hệ thống chạy trên VPS

| Thứ                | Giá trị                                                                           |
| ------------------ | --------------------------------------------------------------------------------- |
| Thư mục triển khai | `/home/dev/apps/datgio-test` (`APP_DIR`)                                          |
| Bản đang chạy      | `APP_DIR/current` → `APP_DIR/releases/<mã commit>` (giữ 3 bản gần nhất)           |
| Cấu hình bí mật    | `APP_DIR/shared/web.env` và `APP_DIR/shared/backend.env` (không nằm trong git)    |
| Tiến trình PM2     | `datgio-test-api` (backend), `datgio-test-worker` (tác vụ nền), `datgio-test-web` |
| Cổng web           | 3003, Nginx chuyển vào                                                            |

Workflow **Deploy** (GitHub Actions) **chỉ chạy khi chạy tay** (tab Actions → Deploy → Run workflow, nhánh `dev`; hoặc
`gh workflow run Deploy --ref dev`), không tự chạy khi merge, để không tốn phút Actions của repo riêng tư. Mỗi lần chạy: build, đóng gói, gửi lên VPS, chạy migration
database (biến `RUN_MIGRATIONS=true`), chuyển `current` sang bản mới rồi khởi động lại PM2. Migration lỗi thì dừng
trước khi chuyển bản, bản đang chạy giữ nguyên.

## Tác vụ nền

Huỷ đơn quá hạn thanh toán, tự trả sân, nhắc nhận sân, thông báo hẹn giờ, gói đối tác hết hạn và cảnh báo camera chạy
bằng bộ hẹn giờ **trong tiến trình API** (`datgio-test-api`), mỗi tác vụ một lượt mỗi phút hoặc mỗi giờ. Dọn rác ảnh lúc 03:00
chạy ở tiến trình worker qua hàng đợi nên an toàn khi có nhiều bản.

Hiện chỉ có **một** bản API nên không cần làm gì. Khi chạy thêm bản API (cân tải), đặt `RUN_SCHEDULERS=false` trong
`backend.env` của mọi bản **trừ một**; nếu không, nhắc nhở và thông báo hẹn giờ có thể gửi hai lần.

## Kiểm tra nhanh

```bash
pm2 status                          # ba tiến trình phải ở trạng thái online
curl -s -o /dev/null -w "%{http_code}\n" https://local.datgio.vn/        # 200
curl -s http://127.0.0.1:4000/health                                     # backend (cổng theo backend.env)
pm2 logs datgio-test-api --lines 100 # log backend; đổi -api thành -worker hoặc -web cho tiến trình khác
```

## Sao lưu database

Cài **một lần** trên VPS (cần `pg_dump` cùng phiên bản với máy chủ database, gói `postgresql-client`):

```bash
bash scripts/setup-backup.sh
```

Lệnh này chép script sang `~/apps/datgio-backup/`, thêm lịch **03:00 hằng ngày** vào crontab của tài khoản và chạy thử một lần.
File nằm ở `~/backups/datgio/datgio-<ngày-giờ>.sql.gz` (quyền 600), giữ **14 bản** mới nhất, log ở `~/backups/datgio/backup.log`.
Đổi thư mục hoặc số bản giữ bằng biến `BACKUP_DIR`, `KEEP` khi chạy lệnh cài.

Sao lưu thủ công bất cứ lúc nào: `bash ~/apps/datgio-backup/backup-db.sh` (đặt `BACKEND_ENV=<APP_DIR>/shared/backend.env`).

> Bản sao lưu nằm cùng máy với database. Máy hỏng thì mất cả hai: định kỳ chép thư mục `~/backups/datgio` sang nơi khác
> (máy khác, ổ đám mây).

## Khôi phục database

Khôi phục vào một database **trống**, không ghi đè lên database đang chạy:

```bash
# 1. Tạo database mới (tên tuỳ ý) trên máy chủ PostgreSQL
createdb -h <host> -U <user> datgio_restore

# 2. Nạp bản sao lưu
gunzip -c ~/backups/datgio/datgio-<ngày-giờ>.sql.gz | psql -h <host> -U <user> -d datgio_restore

# 3. Kiểm tra dữ liệu, rồi trỏ DATABASE_URL trong backend.env sang database mới
#    và khởi động lại backend: pm2 restart datgio-test-api datgio-test-worker
```

Nên tập khôi phục thử ít nhất một lần trước khi cần đến nó.

## Quay lại bản cũ

Dùng khi bản mới lỗi mà cần chạy lại bản trước ngay:

```bash
cd /home/dev/apps/datgio-test
ls -1t releases                        # bản mới nhất ở trên cùng; chọn bản trước đó
ln -sfn "$PWD/releases/<mã-commit-cũ>" current.new && mv -T current.new current
pm2 restart datgio-test-api datgio-test-worker datgio-test-web
```

Lưu ý: **migration database không tự quay lại**. Nếu bản mới có migration đổi cấu trúc bảng, bản cũ có thể không chạy
đúng trên database đã đổi; khi đó sửa lỗi rồi deploy tiếp (merge bản sửa vào `dev`, chạy lại Deploy) an toàn hơn là quay lại, hoặc khôi phục
database từ bản sao lưu trước deploy.

## Việc cần làm khi có sự cố

| Triệu chứng                        | Xem                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| Website trả 502                    | `pm2 status`, rồi `pm2 logs datgio-test-web`                                              |
| Đặt sân, đăng nhập báo lỗi máy chủ | `pm2 logs datgio-test-api`; kiểm tra database có chạy và `DATABASE_URL` trong backend.env |
| Đơn quá hạn không tự huỷ           | `pm2 logs datgio-test-worker`                                                             |
| Deploy báo lỗi trên GitHub         | Tab Actions, workflow Deploy; migration lỗi nằm ở bước chạy trên VPS                      |
| Bài viết, SEO không cập nhật       | WordPress chưa cài hoặc webhook revalidate lỗi: xem README, mục "Cấu hình WordPress"      |
