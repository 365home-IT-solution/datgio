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
import { ExternalLink, GripVertical, LoaderCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { resetPageLayout, savePageLayout } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { LayoutAdmin, LayoutSection } from "@/types/admin";

type Catalog = LayoutAdmin["catalog"][number];

/**
 * Kéo thả bố cục một trang: tay cầm bên trái mỗi khối (chuột, cảm ứng, hoặc bàn phím: Tab tới tay cầm, Space nhấc lên,
 * phím mũi tên di chuyển, Space thả), công tắc bên phải để ẩn hoặc hiện. Khối bắt buộc của trang không ẩn được.
 */
export function LayoutEditor({
  layout,
  previewPath,
}: {
  layout: LayoutAdmin;
  /** Đường dẫn trang công khai để xem thử; null khi chưa có trang nào (vd chưa có sân) */
  previewPath: string | null;
}) {
  const [sections, setSections] = useState<LayoutSection[]>(layout.sections);
  const [saved, setSaved] = useState<LayoutSection[]>(layout.sections);
  const [customized, setCustomized] = useState(layout.customized);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const catalog = new Map(layout.catalog.map((item) => [item.key, item]));
  const dirty = JSON.stringify(sections) !== JSON.stringify(saved);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setMessage(null);
    setSections((current) => {
      const from = current.findIndex((item) => item.key === active.id);
      const to = current.findIndex((item) => item.key === over.id);
      return from < 0 || to < 0 ? current : arrayMove(current, from, to);
    });
  };

  const toggle = (key: string, enabled: boolean) => {
    setMessage(null);
    setSections((current) =>
      current.map((item) => (item.key === key ? { ...item, enabled } : item)),
    );
  };

  const save = async () => {
    setPending(true);
    setMessage(null);
    const result = await savePageLayout(layout.page, sections).catch(() => null);
    setPending(false);
    if (!result) return setMessage({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setSaved(result.data.sections);
    setSections(result.data.sections);
    setCustomized(result.data.customized);
    setMessage({ ok: true, text: "Đã lưu. Khách thấy bố cục mới ngay." });
  };

  const reset = async () => {
    setPending(true);
    setMessage(null);
    const result = await resetPageLayout(layout.page).catch(() => null);
    setPending(false);
    if (!result) return setMessage({ ok: false, text: "Không đặt lại được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setSaved(result.data.sections);
    setSections(result.data.sections);
    setCustomized(result.data.customized);
    setMessage({ ok: true, text: "Đã đặt lại về thứ tự mặc định." });
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
      {!layout.sortable && (
        <p className="text-sm text-muted-foreground">
          Các thành phần của trang này nằm cố định trên bản đồ nên chỉ bật hoặc tắt, không đổi thứ
          tự.
        </p>
      )}
      <DndContext
        id="page-layout-sections"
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
        <SortableContext
          items={sections.map((item) => item.key)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="flex flex-col gap-2">
            {sections.map((section, index) => {
              const info = catalog.get(section.key);
              return info ? (
                <LayoutRow
                  key={section.key}
                  index={index + 1}
                  sortable={layout.sortable}
                  section={section}
                  info={info}
                  onToggle={(enabled) => toggle(section.key, enabled)}
                />
              ) : null;
            })}
          </ol>
        </SortableContext>
      </DndContext>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={cn("text-sm", message.ok ? "text-primary" : "text-destructive")}
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={pending || !dirty}
          onClick={() => void save()}
          className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          {pending && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu bố cục
        </Button>
        {dirty && (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setSections(saved);
              setMessage(null);
            }}
            className="h-11 rounded-full px-4 text-muted-foreground"
          >
            Bỏ thay đổi
          </Button>
        )}
        {customized && (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => void reset()}
            className="h-11 rounded-full px-4 text-muted-foreground"
          >
            <RotateCcw aria-hidden />
            Đặt lại mặc định
          </Button>
        )}
        {previewPath && (
          <Link
            prefetch={false}
            href={previewPath}
            target="_blank"
            className="ml-auto inline-flex items-center gap-1.5 text-sm underline underline-offset-4"
          >
            Xem trang
            <ExternalLink aria-hidden className="size-4" />
          </Link>
        )}
      </div>
    </section>
  );
}

function LayoutRow({
  index,
  sortable,
  section,
  info,
  onToggle,
}: {
  index: number;
  sortable: boolean;
  section: LayoutSection;
  info: Catalog;
  onToggle: (enabled: boolean) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.key });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-background px-3 py-3 sm:px-4",
        !section.enabled && "bg-muted/50",
        isDragging && "relative z-20 opacity-80 shadow-md",
      )}
    >
      {sortable && (
        <>
          <button
            type="button"
            ref={setActivatorNodeRef}
            aria-label={`Kéo để sắp xếp: ${info.label}`}
            className="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical aria-hidden className="size-5" />
          </button>
          <span className="w-5 shrink-0 text-center text-sm text-muted-foreground tabular-nums">
            {index}
          </span>
        </>
      )}
      <span className={cn("min-w-0 flex-1", !section.enabled && "text-muted-foreground")}>
        <span className="block truncate text-sm font-medium">{info.label}</span>
        <span className="block text-xs text-muted-foreground">{info.description}</span>
      </span>
      <Switch
        checked={section.enabled}
        disabled={!info.canHide}
        onCheckedChange={onToggle}
        aria-label={`${section.enabled ? "Ẩn" : "Hiện"} khối ${info.label}`}
      />
    </li>
  );
}
