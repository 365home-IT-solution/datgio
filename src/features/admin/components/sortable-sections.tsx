"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripHorizontal, RotateCcw } from "lucide-react";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SortableSection = {
  id: string;
  label: string;
  node: React.ReactNode;
};

const listeners = new Set<() => void>();

/** localStorage có thể bị chặn: khi đó thứ tự chỉ giữ trong phiên, không lỗi */
const memory = new Map<string, string>();

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeStored(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Áp thứ tự đã lưu: id còn tồn tại giữ đúng vị trí đã lưu, id mới nối cuối */
function applyOrder(sections: SortableSection[], stored: string | null): SortableSection[] {
  let ids: unknown;
  try {
    ids = stored ? JSON.parse(stored) : null;
  } catch {
    ids = null;
  }
  if (!Array.isArray(ids)) return sections;
  const byId = new Map(sections.map((section) => [section.id, section]));
  const ordered = ids.flatMap((id) =>
    typeof id === "string" && byId.has(id) ? [byId.get(id)!] : [],
  );
  const seen = new Set(ordered.map((section) => section.id));
  return [...ordered, ...sections.filter((section) => !seen.has(section.id))];
}

/**
 * Các khối của trang tổng quan xếp dọc, người dùng kéo tay cầm ở mép trên mỗi khối để đổi chỗ (chuột, cảm ứng,
 * hoặc bàn phím: Tab tới tay cầm, Space nhấc lên, phím mũi tên di chuyển, Space thả). Thứ tự lưu trong
 * localStorage của trình duyệt theo `storageKey`.
 */
export function SortableSections({
  storageKey,
  sections,
}: {
  storageKey: string;
  sections: SortableSection[];
}) {
  const stored = useSyncExternalStore(
    subscribe,
    () => readStored(storageKey),
    () => null,
  );
  const ordered = useMemo(() => applyOrder(sections, stored), [sections, stored]);
  const ids = ordered.map((section) => section.id);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return;
      const from = ids.indexOf(String(active.id));
      const to = ids.indexOf(String(over.id));
      if (from < 0 || to < 0) return;
      writeStored(storageKey, JSON.stringify(arrayMove(ids, from, to)));
    },
    [ids, storageKey],
  );

  return (
    <DndContext
      id="admin-dashboard-sections"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Nhấn Space để nhấc khối này, dùng phím mũi tên lên xuống để di chuyển, nhấn Space để thả hoặc Esc để huỷ.",
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-4">
          {ordered.map((section) => (
            <SortableItem key={section.id} section={section} />
          ))}
        </div>
      </SortableContext>
      {stored !== null && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-full px-4 text-sm text-muted-foreground"
            onClick={() => writeStored(storageKey, null)}
          >
            <RotateCcw aria-hidden />
            Đặt lại thứ tự các khối
          </Button>
        </div>
      )}
    </DndContext>
  );
}

function SortableItem({ section }: { section: SortableSection }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group/section relative min-w-0", isDragging && "z-20 opacity-80")}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        aria-label={`Kéo để sắp xếp: ${section.label}`}
        className={cn(
          "absolute -top-3 left-1/2 z-10 flex h-6 -translate-x-1/2 cursor-grab touch-none items-center rounded-full border bg-background px-3 text-muted-foreground shadow-sm transition-opacity outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
          "opacity-100 lg:opacity-0 lg:group-hover/section:opacity-100",
          isDragging && "opacity-100",
        )}
        {...attributes}
        {...listeners}
      >
        <GripHorizontal aria-hidden className="size-4" />
      </button>
      {section.node}
    </div>
  );
}
