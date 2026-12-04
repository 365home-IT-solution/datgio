import { formatDay, formatRange } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { type OpenMatch, skillRange } from "@/types/open-match";

/** Thông tin chính của một kèo: sân, ngày giờ, số người, trình độ, giá dự kiến */
export function MatchFacts({ match }: { match: OpenMatch }) {
  const left = Math.max(0, match.playersNeeded - match.playersJoined);
  return (
    <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">Sân</dt>
        <dd className="font-medium">
          {match.courtName ?? "-"}
          {match.unitName ? ` · ${match.unitName}` : ""}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Thời gian</dt>
        <dd className="font-medium">
          {formatDay(match.playDate)} · {formatRange(match.startMinute, match.endMinute)}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Đã ghép</dt>
        <dd className="font-medium">
          {match.playersJoined}/{match.playersNeeded} người{left > 0 ? `, còn thiếu ${left}` : ""}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Trình độ</dt>
        <dd className="font-medium">{skillRange(match.minSkillLevel, match.maxSkillLevel)}</dd>
      </div>
      {match.pricePerPlayer !== null && (
        <div>
          <dt className="text-muted-foreground">Giá dự kiến mỗi người</dt>
          <dd className="font-medium">{formatMoney(match.pricePerPlayer)}</dd>
        </div>
      )}
    </dl>
  );
}
