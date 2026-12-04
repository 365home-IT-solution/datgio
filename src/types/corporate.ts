/** Kiểu dữ liệu khách doanh nghiệp (API `admin/court-corporate` của backend) */

export type CorporateAccount = {
  id: number;
  partnerId: string | null;
  companyName: string;
  taxCode: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  billingAddress: string | null;
  monthlyHourQuota: number;
  hoursUsed: number;
  hoursRemaining: number;
  cycleStartDate: string;
  status: "active" | "suspended";
  notes: string | null;
  employeeCount?: number;
};

export type CorporateInput = {
  companyName: string;
  taxCode: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  billingAddress: string | null;
  monthlyHourQuota: number;
  status: "active" | "suspended";
  notes: string | null;
};

export type CorporateEmployee = {
  id: number;
  customerId: string;
  fullName: string | null;
  phone: string | null;
  addedAt: string;
  removedAt: string | null;
};

export type CorporateStatement = {
  account: CorporateAccount;
  periodFrom: string;
  periodTo: string;
  items: {
    id: number;
    code: string;
    courtName: string;
    buyerName: string;
    buyerPhone: string;
    createdAt: string | null;
    hours: number;
    referenceValue: number;
    slots: { date: string; startMinute: number; endMinute: number }[];
  }[];
  totalHours: number;
  totalReferenceValue: number;
};
