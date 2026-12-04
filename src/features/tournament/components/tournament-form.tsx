"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { removeTournament, saveTournament } from "@/features/tournament/actions";
import { parseMoney } from "@/features/warehouse/format";
import type { Partner } from "@/types/admin";
import {
  TOURNAMENT_STATUS,
  type TournamentDetail,
  type TournamentStatus,
} from "@/types/tournament";

/**
 * Form thêm và sửa giải đấu (như TournamentResource của 365sport): thông tin giải, thời hạn, số đội, lệ phí và trạng thái.
 * Đã có đội được duyệt hoặc có trận thì không xoá được, chỉ chuyển sang đã huỷ.
 */
export function TournamentForm({
  tournament,
  partners,
}: {
  tournament: TournamentDetail | null;
  partners: Partner[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(tournament?.title ?? "");
  const [partnerId, setPartnerId] = useState(tournament?.partnerId ?? "");
  const [description, setDescription] = useState(tournament?.description ?? "");
  const [location, setLocation] = useState(tournament?.location ?? "");
  const [banner, setBanner] = useState(tournament?.banner ?? "");
  const [startDate, setStartDate] = useState(tournament?.startDate ?? "");
  const [endDate, setEndDate] = useState(tournament?.endDate ?? "");
  const [deadline, setDeadline] = useState(tournament?.registrationDeadline ?? "");
  const [maxTeams, setMaxTeams] = useState(String(tournament?.maxTeams ?? 16));
  const [fee, setFee] = useState(String(tournament?.entryFee ?? 0));
  const [prize, setPrize] = useState(tournament?.prizeInfo ?? "");
  const [status, setStatus] = useState<string>(tournament?.status ?? "draft");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const teams = Number(maxTeams);
    const entry = parseMoney(fee);
    if (title.trim().length < 2) return setError("Nhập tên giải.");
    if (!startDate || !endDate || !deadline)
      return setError("Chọn đủ ngày bắt đầu, kết thúc và hạn đăng ký.");
    if (endDate < startDate) return setError("Ngày kết thúc không được trước ngày bắt đầu.");
    if (deadline > startDate) return setError("Hạn đăng ký không được sau ngày bắt đầu.");
    if (!Number.isInteger(teams) || teams < 2 || teams > 256) {
      return setError("Số đội tối đa từ 2 đến 256.");
    }
    if (entry === null || Number.isNaN(entry))
      return setError("Lệ phí là số tiền, nhập 0 nếu miễn phí.");
    setSaving(true);
    setError("");
    const result = await saveTournament(tournament?.id ?? null, {
      partnerId: partnerId || null,
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      banner: banner.trim() || null,
      startDate,
      endDate,
      registrationDeadline: deadline,
      maxTeams: teams,
      entryFee: entry,
      prizeInfo: prize.trim() || null,
      status: status as TournamentStatus,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminTournament(result.data.id));
  };

  const remove = async () => {
    if (!tournament) return;
    setSaving(true);
    const result = await removeTournament(tournament.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminTournaments);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Thông tin giải">
          <TextField label="Tên giải" value={title} onChange={setTitle} maxLength={150} required />
          <SelectField
            label="Đối tác tổ chức"
            value={partnerId}
            onChange={setPartnerId}
            placeholder="Không gắn đối tác"
            clearLabel="Không gắn đối tác"
            options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
          />
          <TextField label="Địa điểm" value={location} onChange={setLocation} maxLength={255} />
          <TextField
            label="Ảnh bìa (đường dẫn)"
            value={banner}
            onChange={setBanner}
            maxLength={500}
          />
          <TextAreaField
            label="Giới thiệu"
            value={description}
            onChange={setDescription}
            rows={4}
          />
          <TextField label="Giải thưởng" value={prize} onChange={setPrize} maxLength={500} />
        </FormSection>

        <FormSection
          title="Thời gian và đăng ký"
          description="Hạn đăng ký tính hết ngày đó theo giờ Việt Nam và không được sau ngày bắt đầu."
        >
          <TextField label="Ngày bắt đầu" type="date" value={startDate} onChange={setStartDate} />
          <TextField label="Ngày kết thúc" type="date" value={endDate} onChange={setEndDate} />
          <TextField label="Hạn đăng ký" type="date" value={deadline} onChange={setDeadline} />
          <TextField
            label="Số đội tối đa"
            inputMode="numeric"
            value={maxTeams}
            onChange={setMaxTeams}
          />
          <TextField
            label="Lệ phí mỗi đội"
            inputMode="numeric"
            suffix="đ"
            value={fee}
            onChange={setFee}
            hint="Thu trực tiếp, admin ghi nhận đã thu khi duyệt đội."
          />
          <SelectField
            label="Trạng thái"
            value={status}
            onChange={setStatus}
            options={Object.entries(TOURNAMENT_STATUS).map(([value, label]) => ({ value, label }))}
            hint="Chỉ giải Đang mở đăng ký mới nhận đội; Nháp thì khách chưa thấy."
          />
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {tournament &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-full px-6"
              disabled={saving}
              onClick={() => void remove()}
            >
              Xác nhận xoá
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              onClick={() => setConfirmDelete(true)}
            >
              Xoá
            </Button>
          ))}
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => router.push(routes.adminTournaments)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {tournament ? "Lưu thay đổi" : "Tạo giải"}
        </Button>
      </div>
    </form>
  );
}
