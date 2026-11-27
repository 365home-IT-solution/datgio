-- Hai mẫu giá hệ thống (như bản 365sport): giờ thường và giờ cao điểm 17:00 - 21:00, mở cửa 05:00 - 22:00.
INSERT INTO "court_price_templates" ("name", "note", "sort_order", "columns", "rows", "created_at", "updated_at")
SELECT 'Giá chuẩn cả tuần', 'Giờ thường 120.000đ, cao điểm 17:00 - 21:00 là 200.000đ, mở cửa 05:00 - 22:00.', 1,
  '["Cố định"]'::jsonb,
  '[
    {"weekdays":[1,2,3,4,5,6,7],"startMinute":300,"endMinute":1020,"label":"Giờ thường","prices":[120000]},
    {"weekdays":[1,2,3,4,5,6,7],"startMinute":1020,"endMinute":1260,"label":"Cao điểm","prices":[200000]},
    {"weekdays":[1,2,3,4,5,6,7],"startMinute":1260,"endMinute":1320,"label":"Giờ thường","prices":[120000]}
  ]'::jsonb, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "court_price_templates" WHERE "partner_id" IS NULL);

INSERT INTO "court_price_templates" ("name", "note", "sort_order", "columns", "rows", "created_at", "updated_at")
SELECT 'Giá ngày thường và cuối tuần', 'T2 - T6: 120.000đ, cao điểm 200.000đ; T7 - CN: 150.000đ, cao điểm 250.000đ.', 2,
  '["Cố định"]'::jsonb,
  '[
    {"weekdays":[1,2,3,4,5],"startMinute":300,"endMinute":1020,"label":"Giờ thường","prices":[120000]},
    {"weekdays":[1,2,3,4,5],"startMinute":1020,"endMinute":1260,"label":"Cao điểm","prices":[200000]},
    {"weekdays":[1,2,3,4,5],"startMinute":1260,"endMinute":1320,"label":"Giờ thường","prices":[120000]},
    {"weekdays":[6,7],"startMinute":300,"endMinute":1020,"label":"Giờ thường","prices":[150000]},
    {"weekdays":[6,7],"startMinute":1020,"endMinute":1260,"label":"Cao điểm","prices":[250000]},
    {"weekdays":[6,7],"startMinute":1260,"endMinute":1320,"label":"Giờ thường","prices":[150000]}
  ]'::jsonb, now(), now()
WHERE (SELECT count(*) FROM "court_price_templates" WHERE "partner_id" IS NULL) < 2;
