import { loadAdmin } from "./admin-api";
import type { BoardFormCourt } from "./components/price-board-form";

/** Đối tác, chi nhánh và sân chơi của từng chi nhánh cho các ô chọn phạm vi của form bảng giá */
export async function loadBoardFormData() {
  return loadAdmin(async (api, token) => {
    const [partners, list] = await Promise.all([
      api.partners(token),
      api.courts(token, { limit: 100 }),
    ]);
    const courts: BoardFormCourt[] = await Promise.all(
      list.items.map(async (summary) => {
        const court = await api.court(token, summary.id);
        return {
          id: court.id,
          name: court.name,
          partnerId: court.partner?.id ?? null,
          units: court.units.map((unit) => ({ id: unit.id, name: unit.name })),
        };
      }),
    );
    return { partners, courts };
  });
}
