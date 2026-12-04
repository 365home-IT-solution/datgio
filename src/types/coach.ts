/** Kiểu dữ liệu huấn luyện viên (API `coaches` và `admin/coaches` của backend) */

export type Coach = {
  id: number;
  courtId: number;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  photo: string | null;
  specialties: string | null;
  certifications: string | null;
  bio: string | null;
  yearsExperience: number;
  hourlyRate: number;
  isActive: boolean;
};

export type AdminCoach = Coach & { courtName: string | null; bookingCount: number };

export type CoachInput = {
  courtId: number;
  name: string;
  phone: string | null;
  email: string | null;
  photo: string | null;
  specialties: string | null;
  certifications: string | null;
  bio: string | null;
  yearsExperience: number;
  hourlyRate: number;
  isActive: boolean;
};

export type CourtOption = { id: number; name: string };
