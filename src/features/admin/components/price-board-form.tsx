"use client";

import { LoaderCircle, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { previewPriceBoard, savePriceBoard } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { routes } from "@/constants/routes";
import { formatDay, formatMinute } from "@/features/admin/court-booking";
import { formatMoney, toText } from "@/features/admin/format";
import { emptyPriceTable, fromDraft, toDraft } from "@/features/admin/price-table";
import { SCOPE_LABEL } from "@/features/admin/price-board";
import { WEEKDAY_LABELS } from "@/features/admin/price-table";
import type {
  Partner,
  PriceBoard,
  PriceBoardMode,
  PriceBoardInput,
  PriceBoardPreset,
  PriceBoardPreview,
  PriceBoardScope,
} from "@/types/admin";
import {
  ChoiceField,
  FormSection,
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "./form-fields";
import { PriceTableEditor } from "./price-table-editor";

export type BoardFormCourt = {
  id: number;
  name: string;
  partnerId: string | null;
  units: { id: number; name: string }[];
};

type RangeDraft = { start: string; end: string };

/** Mốc giờ cách 30 phút từ 00:00 đến 24:00 cho ô chọn khoảng giờ */
const TIME_OPTIONS = Array.from({ length: 49 }, (_, index) => ({
  value: String(index * 30),
  label: index === 48 ? "24:00" : formatMinute(index * 30),
}));

const STATE_TEXT: Record<PriceBoardPreview["units"][number]["state"], string> = {
  applied: "Đang áp dụng",
  waiting: "Chờ đến ngày",
  overridden: "Bị bảng khác thắng",
  off: "Bảng đang tắt",
  unmatched: "Chưa có giá hoặc không có ngày phù hợp",
};

/** "-20", "+15,5" → số; rỗng hoặc không hợp lệ → null. Chấp nhận dấu phẩy thập phân. */
function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\./g, "").replace(",", ".");
  if (cleaned === "") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * Soạn bảng giá nâng cao (Price Board giai đoạn 2 của 365sport): phạm vi (đối tác, chi nhánh hoặc sân chơi), khoảng ngày,
 * thứ, độ ưu tiên, cách điều chỉnh giá (% hoặc số tiền, tuỳ chọn chỉ vài khoảng giờ). Bảng thắng của từng ngày được chọn
 * khi báo giá: độ ưu tiên cao hơn thắng, rồi phạm vi hẹp hơn, rồi ngày bắt đầu mới hơn; không cộng dồn các bảng. "Xem
 * trước" không lưu mà cho biết sân chơi nào bị ảnh hưởng, giá trước và sau, và bảng nào bị trùng.
 */
export function PriceBoardForm({
  board,
  preset,
  partners,
  courts,
}: {
  board: PriceBoard | null;
  /** Mẫu có sẵn dùng để điền sẵn khi tạo mới (mặc định tắt) */
  preset: PriceBoardPreset | null;
  partners: Partner[];
  courts: BoardFormCourt[];
}) {
  const router = useRouter();
  const source = board ?? preset;
  const [name, setName] = useState(board?.name ?? preset?.name ?? "");
  const [note, setNote] = useState(board?.note ?? preset?.description ?? "");
  const [scope, setScope] = useState<PriceBoardScope>(source?.scope ?? "partner");
  const [partnerId, setPartnerId] = useState(board?.partner?.id ?? partners[0]?.id ?? "");
  const [courtIds, setCourtIds] = useState<number[]>(board?.courts.map((court) => court.id) ?? []);
  const [unitIds, setUnitIds] = useState<number[]>(board?.units.map((unit) => unit.id) ?? []);
  const [startDate, setStartDate] = useState(board?.startDate ?? "");
  const [endDate, setEndDate] = useState(board?.endDate ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(source?.weekdays ?? []);
  const [priority, setPriority] = useState(String(source?.priority ?? 0));
  const [isActive, setIsActive] = useState(board ? board.isActive : preset ? false : true);
  const [mode, setMode] = useState<PriceBoardMode>(board?.mode ?? "adjust");
  const [sheet, setSheet] = useState(() =>
    board?.sheet ? toDraft(board.sheet) : emptyPriceTable(),
  );
  const [type, setType] = useState<"percentage" | "fixed">(source?.type ?? "percentage");
  const [value, setValue] = useState(
    source && (board ? board.mode === "adjust" : true) ? String(source.value) : "",
  );
  const [ranges, setRanges] = useState<RangeDraft[]>(
    (source?.ranges ?? []).map((range) => ({
      start: String(range.startMinute),
      end: String(range.endMinute),
    })),
  );
  const [preview, setPreview] = useState<PriceBoardPreview | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const requiresDates = preset?.requiresDates ?? false;

  const toggle = (list: number[], id: number) =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

  /** Dữ liệu gửi API, hoặc `error` tiếng Việt nếu chưa hợp lệ */
  const build = (): { input: PriceBoardInput } | { error: string } => {
    if (name.trim().length < 2) return { error: "Nhập tên bảng giá." };
    if (scope === "partner" && !partnerId) return { error: "Chọn đối tác." };
    if (scope === "courts" && courtIds.length === 0)
      return { error: "Chọn ít nhất một chi nhánh." };
    if (scope === "units" && unitIds.length === 0) return { error: "Chọn ít nhất một sân chơi." };
    if (requiresDates && (!startDate || !endDate)) {
      return { error: "Mẫu này bắt buộc chọn ngày bắt đầu và ngày kết thúc." };
    }
    if (startDate && endDate && startDate > endDate) {
      return { error: "Ngày kết thúc phải từ ngày bắt đầu trở đi." };
    }
    let adjust: Pick<PriceBoardInput, "type" | "value" | "sheet"> = {};
    if (mode === "override") {
      const built = fromDraft(sheet, "Bộ giá riêng");
      if ("error" in built) return { error: built.error };
      adjust = { sheet: built.table };
    } else {
      const number = parseNumber(value);
      if (number === null || number === 0) return { error: "Nhập mức điều chỉnh khác 0." };
      if (type === "percentage" && (number <= -100 || number > 1000)) {
        return { error: "Phần trăm điều chỉnh lớn hơn -100 và tối đa 1000." };
      }
      adjust = { type, value: number };
    }
    const prio = Number(priority);
    if (!Number.isInteger(prio) || prio < 0 || prio > 100) {
      return { error: "Độ ưu tiên là số nguyên từ 0 đến 100." };
    }
    const parsedRanges = ranges.map((range) => ({
      startMinute: Number(range.start),
      endMinute: Number(range.end),
    }));
    if (parsedRanges.some((range) => range.startMinute >= range.endMinute)) {
      return { error: "Giờ kết thúc phải sau giờ bắt đầu ở mỗi khoảng giờ." };
    }
    return {
      input: {
        name: name.trim(),
        note: toText(note),
        scope,
        ...(scope === "partner" ? { partnerId } : {}),
        courtIds: scope === "courts" ? courtIds : [],
        unitIds: scope === "units" ? unitIds : [],
        startDate: startDate || null,
        endDate: endDate || null,
        weekdays: weekdays.length === 0 || weekdays.length === 7 ? null : weekdays,
        priority: prio,
        isActive,
        mode,
        ...adjust,
        ranges: mode === "adjust" && parsedRanges.length > 0 ? parsedRanges : null,
        ...(preset
          ? { presetCode: preset.code }
          : board?.presetCode
            ? { presetCode: board.presetCode as PriceBoardInput["presetCode"] }
            : {}),
      },
    };
  };

  const submit = async () => {
    const built = build();
    if ("error" in built) return setError(built.error);
    setSaving(true);
    setError("");
    const result = await savePriceBoard(board?.id ?? null, built.input).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được bảng giá. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminPriceBoards);
  };

  const runPreview = async () => {
    const built = build();
    if ("error" in built) return setError(built.error);
    setPreviewing(true);
    setError("");
    const result = await previewPriceBoard(built.input, board?.id ?? null).catch(() => null);
    setPreviewing(false);
    if (!result) return setError("Không xem trước được. Vui lòng thử lại.");
    if (!result.ok) {
      setPreview(null);
      return setError(result.message);
    }
    setPreview(result.data);
  };

  const unitsByCourt = courts.filter((court) => court.units.length > 0);

  return (
    <form
      className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_24rem]"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection
          title="Thông tin"
          description="Tên gọi để bạn nhận ra bảng giá trong danh sách."
        >
          <TextField label="Tên bảng giá" value={name} onChange={setName} maxLength={255} />
          <TextAreaField
            label="Ghi chú"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={setNote}
          />
        </FormSection>

        <FormSection
          title="Phạm vi áp dụng"
          description="Phạm vi hẹp hơn thắng khi cùng độ ưu tiên: sân chơi, rồi chi nhánh, rồi đối tác."
        >
          <ChoiceField
            label="Áp dụng cho"
            value={scope}
            onChange={(next) => next && setScope(next as PriceBoardScope)}
            options={(Object.keys(SCOPE_LABEL) as PriceBoardScope[]).map((key) => ({
              value: key,
              label: SCOPE_LABEL[key],
            }))}
          />
          {scope === "partner" && (
            <SelectField
              label="Đối tác"
              value={partnerId}
              placeholder="Chọn đối tác"
              onChange={setPartnerId}
              options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
              hint="Áp dụng cho mọi sân chơi của mọi chi nhánh của đối tác này."
            />
          )}
          {scope === "courts" && (
            <ul className="flex flex-col divide-y rounded-2xl border">
              {courts.map((court) => (
                <li key={court.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <Checkbox
                      checked={courtIds.includes(court.id)}
                      onCheckedChange={() => setCourtIds((current) => toggle(current, court.id))}
                    />
                    <span className="text-sm font-medium">{court.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {scope === "units" && (
            <div className="flex flex-col gap-4">
              {unitsByCourt.map((court) => (
                <fieldset key={court.id} className="rounded-2xl border p-4">
                  <legend className="px-2 text-sm font-medium">{court.name}</legend>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {court.units.map((unit) => (
                      <label
                        key={unit.id}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={unitIds.includes(unit.id)}
                          onCheckedChange={() => setUnitIds((current) => toggle(current, unit.id))}
                        />
                        {unit.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          )}
        </FormSection>

        <FormSection
          title="Thời gian áp dụng"
          description={
            requiresDates
              ? "Mẫu này bắt buộc chọn ngày bắt đầu và ngày kết thúc."
              : "Bỏ trống ngày nghĩa là không giới hạn; bỏ trống thứ nghĩa là mọi ngày."
          }
        >
          <div className="grid gap-5 md:grid-cols-2">
            <TextField label="Từ ngày" type="date" value={startDate} onChange={setStartDate} />
            <TextField label="Đến ngày" type="date" value={endDate} onChange={setEndDate} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Các thứ áp dụng</span>
            <ToggleGroup
              type="multiple"
              value={weekdays.map(String)}
              onValueChange={(days) => setWeekdays(days.map(Number))}
              aria-label="Các thứ áp dụng"
              spacing={1}
              className="flex-wrap justify-start"
            >
              {WEEKDAY_LABELS.map((day, index) => (
                <ToggleGroupItem
                  key={day}
                  value={String(index + 1)}
                  className="h-10 min-w-11 rounded-lg border px-0 text-sm data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:font-semibold"
                >
                  {day}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </FormSection>

        <FormSection
          title="Cách tính giá"
          description="Điều chỉnh giá của bảng giá sân (tăng giảm theo % hoặc số tiền), hoặc ghi đè bằng một bộ giá riêng thay hoàn toàn bảng giá của sân trong thời gian áp dụng."
        >
          <ChoiceField
            label="Chế độ"
            value={mode}
            onChange={(next) => next && setMode(next as PriceBoardMode)}
            options={[
              { value: "adjust", label: "Điều chỉnh giá" },
              { value: "override", label: "Ghi đè bằng bộ giá riêng" },
            ]}
          />
          {mode === "adjust" ? (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <ChoiceField
                  label="Cách điều chỉnh"
                  value={type}
                  onChange={(next) => next && setType(next as "percentage" | "fixed")}
                  options={[
                    { value: "percentage", label: "Theo phần trăm" },
                    { value: "fixed", label: "Theo số tiền" },
                  ]}
                />
                <TextField
                  label="Mức điều chỉnh"
                  suffix={type === "percentage" ? "%" : "đ"}
                  inputMode="decimal"
                  value={value}
                  onChange={setValue}
                  hint={
                    type === "percentage"
                      ? "Ví dụ 15 là tăng 15%, -20 là giảm 20%."
                      : "Ví dụ 10000 là cộng thêm 10.000đ mỗi giờ."
                  }
                />
              </div>

              <div className="flex flex-col gap-3">
                <span className="text-sm font-medium">Chỉ điều chỉnh các khoảng giờ</span>
                {ranges.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Chưa chọn: điều chỉnh mọi khung giờ.
                  </p>
                )}
                {ranges.map((range, index) => (
                  <div key={index} className="flex items-end gap-3">
                    <SelectField
                      label="Từ"
                      value={range.start}
                      onChange={(next) =>
                        setRanges((current) =>
                          current.map((row, at) => (at === index ? { ...row, start: next } : row)),
                        )
                      }
                      options={TIME_OPTIONS.slice(0, 48)}
                      className="flex-1"
                    />
                    <SelectField
                      label="Đến"
                      value={range.end}
                      onChange={(next) =>
                        setRanges((current) =>
                          current.map((row, at) => (at === index ? { ...row, end: next } : row)),
                        )
                      }
                      options={TIME_OPTIONS.slice(1)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Bỏ khoảng giờ này"
                      onClick={() =>
                        setRanges((current) => current.filter((_, at) => at !== index))
                      }
                      className="mb-1 size-10 rounded-full"
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  disabled={ranges.length >= 12}
                  onClick={() => setRanges((current) => [...current, { start: "600", end: "900" }])}
                  className="h-10 self-start rounded-full text-sm"
                >
                  <Plus aria-hidden />
                  Thêm khoảng giờ
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">Bộ giá riêng</span>
                <p className="text-sm text-muted-foreground">
                  Trong ngày bảng này thắng, bảng giá dưới đây thay hoàn toàn bảng giá của sân chơi
                  (cả giờ mở cửa): khung giờ không có trong bộ giá thì không đặt được. Cột giá khớp
                  theo tên với cột của sân, cột sân không có trong bộ giá lấy giá cột đầu.
                </p>
                <PriceTableEditor value={sheet} onChange={setSheet} label="Bộ giá riêng" />
              </div>
            </>
          )}
          <TextField
            label="Độ ưu tiên"
            inputMode="numeric"
            value={priority}
            onChange={setPriority}
            hint="Từ 0 đến 100, số lớn thắng. Chỉ một bảng được áp dụng cho mỗi sân chơi và mỗi ngày, không cộng dồn."
          />
        </FormSection>

        <FormSection title="Trạng thái">
          <SwitchRow
            label="Đang bật"
            description="Bật mà trùng bảng đang bật có cùng độ ưu tiên và cùng phạm vi sẽ bị từ chối. Đơn đã đặt giữ giá cũ."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </FormSection>
      </div>

      <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
        <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
          <h2 className="text-base font-semibold">Xem trước</h2>
          <p className="text-sm text-muted-foreground">
            Không lưu. Cho biết sân chơi nào bị ảnh hưởng, giá một giờ trước và sau, và bảng nào bị
            trùng.
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={previewing}
            onClick={() => void runPreview()}
            className="h-11 rounded-full text-sm"
          >
            {previewing && <LoaderCircle aria-hidden className="animate-spin" />}
            Xem trước
          </Button>
          {preview && (
            <div className="flex flex-col gap-3">
              {preview.conflicts.length > 0 && (
                <p
                  role="alert"
                  className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive"
                >
                  Trùng với bảng đang bật cùng độ ưu tiên và cùng phạm vi:{" "}
                  {preview.conflicts.map((conflict) => `"${conflict.name}"`).join(", ")}. Không lưu
                  được cho đến khi đổi độ ưu tiên, ngày hoặc thứ, hoặc tắt bảng kia.
                </p>
              )}
              <p className="text-sm">
                {preview.units.length} sân chơi bị ảnh hưởng
                {preview.summary.applied > 0 && `, ${preview.summary.applied} đang áp dụng`}
                {preview.summary.waiting > 0 && `, ${preview.summary.waiting} chờ đến ngày`}
                {preview.summary.overridden > 0 &&
                  `, ${preview.summary.overridden} bị bảng khác thắng`}
                {preview.summary.unmatched > 0 && `, ${preview.summary.unmatched} chưa có giá`}.
              </p>
              <ul className="flex max-h-96 flex-col divide-y overflow-y-auto">
                {preview.units.map((unit) => (
                  <li key={unit.unitId} className="py-2.5">
                    <span className="block text-sm font-medium">
                      {unit.unitName}{" "}
                      <span className="font-normal text-muted-foreground">· {unit.courtName}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {STATE_TEXT[unit.state]}
                      {unit.overriddenBy ? ` (${unit.overriddenBy.name})` : ""}
                    </span>
                    {unit.adjustedPrice !== undefined && unit.sampleDate && (
                      <span className="block text-xs tabular-nums">
                        {formatDay(unit.sampleDate)} {formatMinute(unit.sampleMinute ?? 0)}:{" "}
                        {unit.basePrice != null
                          ? `${formatMoney(unit.basePrice)} thành ${formatMoney(unit.adjustedPrice)}`
                          : `${formatMoney(unit.adjustedPrice)}`}{" "}
                        một giờ
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-3xl bg-background p-5">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={saving} className="h-12 rounded-xl text-base">
            {saving && <LoaderCircle aria-hidden className="animate-spin" />}
            {board ? "Lưu bảng giá" : "Tạo bảng giá"}
          </Button>
        </section>
      </aside>
    </form>
  );
}
