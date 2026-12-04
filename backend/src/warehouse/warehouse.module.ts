import { Module } from "@nestjs/common";
import { WarehouseCatalogService } from "./warehouse-catalog.service.js";
import { WarehouseDocumentsService } from "./warehouse-documents.service.js";
import { WarehouseItemsService } from "./warehouse-items.service.js";
import {
  WarehouseCatalogController,
  WarehouseItemsController,
  WarehouseStockChecksController,
  WarehouseStockInsController,
  WarehouseStockOutsController,
} from "./warehouse.controller.js";

/** Kho dụng cụ và vật tư của sân (như module Warehouse của 365sport): vật tư, phiếu nhập, xuất, kiểm kê */
@Module({
  controllers: [
    WarehouseCatalogController,
    WarehouseItemsController,
    WarehouseStockInsController,
    WarehouseStockOutsController,
    WarehouseStockChecksController,
  ],
  providers: [WarehouseCatalogService, WarehouseItemsService, WarehouseDocumentsService],
})
export class WarehouseModule {}
