# Quy trình Git

Luồng: **nhánh việc → `dev` → `main`**. Mỗi bước công việc: **1 issue → 1 nhánh (tách từ `dev`) → commit
Conventional Commits → 1 PR vào `dev` (squash merge)**. Khi `dev` ổn, mở **PR phát hành `dev` → `main`** (merge commit).
`dev` là nhánh tích hợp, `main` là nhánh ổn định/production; cả hai chỉ nhận code qua PR.

## Quy trình

```bash
gh issue create --title "<type>(<scope>): <mô tả>" --label <nhãn> --body-file <file>   # lấy số issue, vd 60
git switch dev && git pull
git switch -c <type>/<số-issue>-<mô-tả-ngắn>                # vd feat/60-seo-canonical
# ...sửa code, chạy lint/typecheck/format:check/build...
git add <file cụ thể>
git commit -m "<type>(<scope>): <mô tả>" -m "Refs #60"
git push -u origin <tên-nhánh>
gh pr create --base dev --title "<type>(<scope>): <mô tả>" --body "..."
```

- **Luôn đặt `--base dev`** khi tạo PR việc (nhánh mặc định trên GitHub vẫn là `main`).
- Nếu đã có issue cho việc này thì dùng lại, không tạo issue trùng.
- Số trong tên nhánh là **số issue**. Issue và PR dùng chung dãy số, nên số của PR thường lớn hơn issue.

## Cấu trúc issue

- **Tiêu đề:** cùng dạng commit `<type>(<scope>): <mô tả tiếng Anh>`, vd `feat(admin): use the original shadcn dashboard-01 block`.
  Tiêu đề PR dùng lại đúng tiêu đề issue.
- **Nhãn:** gắn ít nhất một nhãn có sẵn: `admin`, `ui`, `seo`, `performance`, `docs`, `setup` (tooling và quy ước),
  `bug`. Việc chạm nhiều khu vực thì gắn nhiều nhãn. Không tự tạo nhãn mới.
- **Nội dung** theo `.github/ISSUE_TEMPLATE/feature.md` (viết tiếng Việt), đúng các đề mục:

  ```markdown
  ## Mục tiêu

  ## Việc cần làm

  - [ ] ...

  ## Định nghĩa hoàn thành
  ```

  Báo lỗi dùng `.github/ISSUE_TEMPLATE/bug.md`. Tick `[x]` các mục đã làm khi mở PR.

- Body dài hoặc có tiếng Việt: ghi ra file tạm rồi dùng `--body-file`, xoá file sau khi tạo.

## Squash merge (PR việc → `dev`)

Repo lấy tiêu đề commit từ tiêu đề PR (kèm `(#<số PR>)`), nhưng **nội dung commit để trống**.
Vì vậy khi merge phải tự truyền nội dung, theo đúng kiểu các commit cũ: mô tả gạch đầu dòng
(thay đổi gì, vì sao) rồi `Refs #<issue>`.

```bash
gh pr merge <số-PR> --squash --delete-branch --body "- Thay đổi 1
- Thay đổi 2

Refs #<issue>"
```

- `--delete-branch` xoá nhánh việc đã merge (repo **không** tự xoá nhánh sau khi merge, để `dev` không bị xoá
  khi phát hành). Chỉ dùng cho PR việc, không dùng cho PR phát hành.

- Không thêm `Co-authored-by` vào nội dung squash.
- Sau khi merge, kiểm tra `git log -1 --format=%B origin/dev` có đủ mô tả và `Refs #<issue>`.
- **Merge và mở PR không tự chạy workflow nào, merge không tự deploy** (repo riêng tư, tiết kiệm phút Actions): CI và `Deploy`
  đều chỉ chạy tay. Khi người dùng yêu cầu deploy: `gh workflow run Deploy --ref dev`, lấy mã chạy bằng `gh run list --workflow Deploy --limit 1`,
  theo dõi `gh run watch <mã>`, rồi kiểm tra server. Phát hành `dev` → `main` cũng không cần deploy lại (cùng mã); chỉ chạy `Deploy`
  khi `main` cần lên server và `dev` chưa deploy.
- Không viết lại lịch sử `dev`/`main` để sửa commit; làm đúng ngay lúc merge.

## Phát hành (`dev` → `main`)

Chỉ làm khi người dùng yêu cầu. PR phát hành **không** squash, để `dev` và `main` giữ cùng lịch sử:

```bash
gh pr create --base main --head dev --title "chore(release): <mô tả>" --body "<liệt kê PR/issue đã vào dev>"
gh pr merge <số-PR> --merge
```

- Tiêu đề vẫn theo Conventional Commits; PR phát hành không cần `Closes #`.
- Không dùng `--delete-branch` và không xoá nhánh `dev` sau khi phát hành.
- Trước khi phát hành, chắc chắn `dev` đã qua lint, typecheck, format:check, build.

## Quy ước

| Thứ     | Quy ước                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------- |
| Nhánh   | `<type>/<số-issue>-<mô-tả-ngắn>`, chữ thường, gạch ngang, vd `fix/48-seo-loading`                    |
| `type`  | `feat` `fix` `docs` `refactor` `perf` `test` `build` `ci` `chore` `security` `style`                 |
| Commit  | `<type>(<scope>): <mô tả>` ≤ 100 ký tự, tiếng Anh, thì hiện tại; thêm `Refs #<issue>`                |
| PR      | PR việc vào `dev`; tiêu đề cùng dạng commit (dùng làm commit khi squash); mô tả có `Closes #<issue>` |
| `scope` | Khu vực chạm tới: `admin`, `seo`, `wordpress`, `ui`, `readme`, `src`, `git`...                       |

Mô tả PR **phải theo** `.github/pull_request_template.md`: giữ nguyên các đề mục, điền thật, và ghi kết quả từng
lệnh kiểm tra (lint, typecheck, format:check, build). Lệnh nào chưa chạy thì nói rõ là chưa chạy.

## Được tự động kiểm tra

- `.githooks/` (bật bằng `npm install`, hoặc `git config core.hooksPath .githooks`):
  chặn commit/push lên `main`/`dev`, sai Conventional Commits, sai tên nhánh.
- GitHub Actions **không tự chạy** (tiết kiệm phút của repo riêng tư): `ci.yml` (lint → typecheck → format:check → build) và
  `deploy.yml` chỉ chạy tay. Không còn `pr-policy.yml`, nên người mở PR tự giữ: tiêu đề PR Conventional Commits, mô tả có
  `Closes #<issue>` (hoặc `Refs`), PR vào `main` chỉ từ `dev`.

Hook báo lỗi thì **sửa nguyên nhân** (đổi tên nhánh, sửa message), không né hook.

## Không được làm

- Commit hoặc push thẳng lên `main` hoặc `dev`.
- `--no-verify` hoặc tắt hook (`core.hooksPath`) để qua mặt kiểm tra.
- Thêm dòng `Co-authored-by` (hoặc chữ ký AI) vào commit: tác giả commit là người dùng.
- `git push --force`. Chỉ được `--force-with-lease` trên **nhánh của chính mình, chưa merge**,
  và chỉ khi cần (vd sửa commit message). Không bao giờ force push `main` hoặc `dev`.
- Mở PR từ nhánh việc thẳng vào `main`, hoặc tự phát hành `dev` → `main` khi người dùng chưa yêu cầu.
- `git reset --hard`, `git clean -fd`, xoá nhánh (local hoặc remote) khi chưa được người dùng đồng ý.
- Commit file bí mật: `.env*` (trừ `.env.example`), khoá, token, mật khẩu.
- Dùng `git add -A` / `git add .` khi cây làm việc có file không liên quan (vd `.claude/launch.json`):
  thêm từng file cụ thể.
- Đổi cài đặt repo trên GitHub (merge method, protection, secrets) khi chưa được yêu cầu.

## Tình huống thường gặp

- **Cập nhật nhánh theo `dev`:** `git fetch && git rebase origin/dev`, rồi `git push --force-with-lease`.
- **PR xếp chồng (stacked):** nhánh B tách từ nhánh A chưa merge → PR của B đặt `--base` là nhánh A và nói rõ
  trong mô tả. Khi A merge, GitHub tự chuyển base của B về `dev`.
- **Việc phát sinh ngoài phạm vi:** ghi lại và đề xuất tạo issue mới, không làm lẫn vào PR hiện tại.
- **Hotfix:** vẫn đi đủ issue → nhánh `fix/<issue>-...` → PR vào `dev` → phát hành; không có đường tắt vào `main`.
- **Không có CI tự động**: tự chạy lint, typecheck, format:check, build ở máy trước khi mở PR và ghi kết quả thật vào mô tả PR
  (lệnh nào chưa chạy thì nói rõ). Muốn CI trên GitHub chạy tay: `gh workflow run CI --ref <nhánh>` (tốn phút Actions).
