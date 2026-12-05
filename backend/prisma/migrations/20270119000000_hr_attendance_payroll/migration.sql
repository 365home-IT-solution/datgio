-- Chấm công và chốt bảng lương theo tháng của nhân viên (như employee_attendances, payroll_periods, payroll_slips của 365sport).
-- Phiếu lương là ẢNH CHỤP số liệu lúc chốt kỳ nên đổi mẫu lương hay phụ cấp sau đó không làm đổi lương đã chốt.
CREATE TABLE IF NOT EXISTS "employee_attendances" (
  "id"             bigserial PRIMARY KEY,
  "partner_id"     uuid,
  "employee_id"    bigint NOT NULL,
  "work_date"      date NOT NULL,
  "check_in_at"    timestamptz(6),
  "check_out_at"   timestamptz(6),
  "status"         varchar(10) NOT NULL DEFAULT 'present',
  "worked_minutes" integer,
  "note"           varchar(500),
  "source"         varchar(20) NOT NULL DEFAULT 'manual',
  "created_by"     uuid,
  "created_at"     timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"     timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "employee_attendances_employee_foreign" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE,
  CONSTRAINT "employee_attendances_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL,
  CONSTRAINT "employee_attendances_day_unique" UNIQUE ("employee_id", "work_date"),
  CONSTRAINT "employee_attendances_status_check" CHECK ("status" IN ('present', 'late', 'absent', 'leave', 'day_off'))
);
CREATE INDEX IF NOT EXISTS "employee_attendances_partner_date_index" ON "employee_attendances" ("partner_id", "work_date");

CREATE TABLE IF NOT EXISTS "payroll_periods" (
  "id"             bigserial PRIMARY KEY,
  "partner_id"     uuid NOT NULL,
  "month"          char(7) NOT NULL,
  "status"         varchar(10) NOT NULL DEFAULT 'open',
  "employee_count" integer NOT NULL DEFAULT 0,
  "total_amount"   bigint NOT NULL DEFAULT 0,
  "closed_at"      timestamptz(6),
  "closed_by"      uuid,
  "created_at"     timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"     timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "payroll_periods_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE CASCADE,
  CONSTRAINT "payroll_periods_month_unique" UNIQUE ("partner_id", "month"),
  CONSTRAINT "payroll_periods_status_check" CHECK ("status" IN ('open', 'closed'))
);

CREATE TABLE IF NOT EXISTS "payroll_slips" (
  "id"                bigserial PRIMARY KEY,
  "payroll_period_id" bigint NOT NULL,
  "employee_id"       bigint NOT NULL,
  "employee_name"     varchar(255) NOT NULL,
  "employee_code"     varchar(50),
  "base_amount"       bigint NOT NULL DEFAULT 0,
  "piece_rate_amount" bigint NOT NULL DEFAULT 0,
  "allowances_total"  bigint NOT NULL DEFAULT 0,
  "deductions_total"  bigint NOT NULL DEFAULT 0,
  "absence_deduction" bigint NOT NULL DEFAULT 0,
  "days_present"      integer NOT NULL DEFAULT 0,
  "days_absent"       integer NOT NULL DEFAULT 0,
  "days_leave"        integer NOT NULL DEFAULT 0,
  "final_amount"      bigint NOT NULL DEFAULT 0,
  "breakdown"         jsonb,
  "paid_at"           timestamptz(6),
  "payment_method"    varchar(20),
  "created_at"        timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"        timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "payroll_slips_period_foreign" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE,
  CONSTRAINT "payroll_slips_employee_unique" UNIQUE ("payroll_period_id", "employee_id")
);
