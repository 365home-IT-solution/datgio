/** Kiểu dữ liệu của module Kho (API `admin/warehouse-*` của backend) */

export type WarehouseItem = {
  id: number;
  sku: string | null;
  name: string;
  branchId: number | null;
  branchName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  unitId: number | null;
  unitName: string | null;
  quantity: number;
  quantityInUse: number;
  quantityReserve: number;
  minQuantity: number;
  unitPrice: number | null;
  description: string | null;
  isActive: boolean;
  lowStock: boolean;
};

export type WarehouseItemInput = {
  name: string;
  sku: string | null;
  branchId: number | null;
  categoryId: number | null;
  unitId: number;
  unitPrice: number | null;
  quantity: number;
  quantityInUse: number;
  minQuantity: number;
  description: string | null;
  isActive: boolean;
};

export type WarehouseNamed = { id: number; name: string; itemCount?: number };

export type WarehouseOptions = {
  units: WarehouseNamed[];
  categories: WarehouseNamed[];
  branches: WarehouseNamed[];
  employees: WarehouseNamed[];
};

export type WarehouseSummary = { itemCount: number; lowStockCount: number; stockValue: number };

export type WarehouseMovement = {
  id: string;
  type: "in" | "out" | "check" | "adjustment";
  documentCode: string;
  quantityChange: number;
  balanceAfter: number;
  occurredAt: string;
  note: string | null;
  createdBy: string | null;
};

export type StockInRow = {
  id: number;
  code: string;
  receivedAt: string;
  branchName: string | null;
  totalAmount: number;
  itemCount: number;
  createdBy: string | null;
  note: string | null;
};

export type StockOutRow = {
  id: number;
  code: string;
  issuedAt: string;
  branchName: string | null;
  issuedTo: string | null;
  itemCount: number;
  reasons: string;
  createdBy: string | null;
  note: string | null;
};

export type StockCheckRow = {
  id: number;
  code: string;
  checkedAt: string;
  branchName: string | null;
  itemCount: number;
  mismatchCount: number;
  handoverStatus: string | null;
  createdBy: string | null;
  note: string | null;
};

type LineBase = {
  id: number;
  itemId: number;
  itemName: string;
  sku: string | null;
  unitName: string | null;
  note: string | null;
};

export type StockIn = {
  id: number;
  code: string;
  receivedAt: string;
  branchId: number | null;
  branchName: string | null;
  totalAmount: number;
  note: string | null;
  createdBy: string | null;
  items: (LineBase & { quantity: number; unitPrice: number; amount: number })[];
};

export type StockOut = {
  id: number;
  code: string;
  issuedAt: string;
  branchId: number | null;
  branchName: string | null;
  employeeId: number | null;
  employeeName: string | null;
  issuedTo: string | null;
  note: string | null;
  createdBy: string | null;
  items: (LineBase & { reason: string | null; reasonLabel: string | null; quantity: number })[];
};

export type StockCheck = {
  id: number;
  code: string;
  checkedAt: string;
  branchId: number | null;
  branchName: string | null;
  note: string | null;
  createdBy: string | null;
  handoverStatus: string | null;
  handoverConfirmedBy: string | null;
  handoverConfirmedAt: string | null;
  handoverNote: string | null;
  items: (LineBase & {
    systemQuantity: number;
    actualQuantity: number;
    difference: number;
    handoverQuantity: number | null;
    handoverDifference: number | null;
  })[];
};

export type StockInInput = {
  branchId: number | null;
  note: string | null;
  items: { itemId: number; quantity: number; unitPrice: number; note: string | null }[];
};

export type StockOutInput = {
  branchId: number | null;
  employeeId: number | null;
  issuedTo: string | null;
  note: string | null;
  items: { itemId: number; reason: string | null; quantity: number; note: string | null }[];
};

export type StockCheckInput = {
  branchId: number | null;
  /** Ngày giờ kiểm kê (ISO); bỏ trống là lúc lưu */
  checkedAt?: string | null;
  note: string | null;
  items: { itemId: number; actualQuantity: number; note: string | null }[];
};

export type HandoverInput = {
  note: string | null;
  items: { lineId: number; handoverQuantity: number }[];
};

export const STOCK_OUT_REASONS: Record<string, string> = {
  housekeeping: "Dọn dẹp, vệ sinh sân",
  guest_usage: "Sử dụng cho khách",
  damaged: "Hao hụt, hư hỏng",
  other: "Khác",
};

export const MOVEMENT_LABELS: Record<WarehouseMovement["type"], string> = {
  in: "Nhập kho",
  out: "Xuất kho",
  check: "Kiểm kê",
  adjustment: "Sửa tay số tồn",
};

export const HANDOVER_LABELS: Record<string, string> = {
  confirmed: "Đã xác nhận khớp",
  discrepancy: "Có lệch bàn giao",
};
