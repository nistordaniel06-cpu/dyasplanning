export type AppRole = "admin" | "sef_echipa" | "angajat";
export type ProjectStatus = "planificata" | "in_desfasurare" | "suspendata" | "finalizata" | "anulata";
export type TaskStatus = "neinceputa" | "in_lucru" | "blocata" | "finalizata";
export type AssignmentStatus = "planificata" | "confirmata" | "anulata";
export type TimeEntryStatus = "ciorna" | "trimis" | "aprobat" | "respins";
export type AbsenceType = "concediu" | "medical" | "absent" | "alt_motiv";

export interface Company {
  id: string;
  fuel_reminders?: boolean;
  currency?: Currency;
  day_review_hour?: number | null;
  name: string;
  timezone: string;
  travel_buffer_minutes: number;
  default_work_start?: string; // "07:00:00"
  default_work_end?: string;
  default_break_minutes?: number;
  last_backup_at?: string | null;
  app_name?: string | null;
  app_slug?: string | null;
  brand_color?: string | null;
  created_at: string;
}

export interface Membership {
  user_id: string;
  company_id: string;
  role: AppRole;
  employee_id: string | null;
  display_name: string | null;
}

export interface Team {
  id: string;
  company_id: string;
  name: string;
  leader_employee_id: string | null;
}

export interface Employee {
  id: string;
  company_id: string;
  full_name: string;
  phone: string | null;
  trade: string | null;
  skills: string[];
  team_id: string | null;
  user_id: string | null;
  work_start: string; // "07:00:00"
  work_end: string;
  break_minutes?: number; // pauza zilnică (implicit 60)
  work_days: number[];
  active: boolean;
  is_driver: boolean;
  default_vehicle_id: string | null;
  created_at: string;
}

export interface Vehicle {
  id: string;
  company_id: string;
  name: string;
  plate: string | null;
  active: boolean;
  created_at: string;
}

export interface Trip {
  id: string;
  company_id: string;
  vehicle_id: string;
  employee_id: string | null;
  seq: number;
  trip_date: string;
  km_start: number;
  km_end: number | null;
  from_place: string;
  to_place: string | null;
  from_project_id: string | null;
  to_project_id: string | null;
  purpose: string | null;
  private: boolean;
  started_at: string;
  ended_at: string | null;
  gps_km: number | null;
}

export interface ExtraTrip {
  id: string;
  company_id: string;
  vehicle_id: string;
  employee_id: string | null;
  trip_date: string;
  km: number;
  note: string | null;
  source: "manual" | "gps";
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface OdometerReading {
  id: string;
  company_id: string;
  vehicle_id: string;
  employee_id: string | null;
  reading_date: string;
  /** „munca” = la sosirea la muncă, „acasa” = la sosirea acasă */
  kind?: OdometerKind;
  km: number;
  note: string | null;
  created_at: string;
  recorded_at?: string | null;
  lat?: number | null;
  lon?: number | null;
}
export type OdometerKind = "munca" | "acasa";

export interface Absence {
  id: string;
  company_id: string;
  employee_id: string;
  type: AbsenceType;
  start_date: string;
  end_date: string;
  note: string | null;
}

export interface Project {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  client_name: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  address: string | null;
  city: string | null;
  start_date: string | null;
  due_date: string | null;
  manager_employee_id: string | null;
  status: ProjectStatus;
  color: string;
  created_at: string;
}

export interface Task {
  id: string;
  company_id: string;
  project_id: string;
  name: string;
  description: string | null;
  status: TaskStatus;
  progress: number;
  due_date: string | null;
  created_at: string;
}

export interface Assignment {
  id: string;
  company_id: string;
  employee_id: string;
  project_id: string;
  task_id: string | null;
  starts_at: string;
  ends_at: string;
  break_minutes: number;
  status: AssignmentStatus;
  notes: string | null;
}

export interface TimeEntry {
  id: string;
  company_id: string;
  employee_id: string;
  project_id: string;
  task_id: string | null;
  assignment_id: string | null;
  clock_started_at?: string | null;
  clock_ended_at?: string | null;
  started_at: string;
  ended_at: string;
  break_minutes: number;
  worked_minutes: number;
  status: TimeEntryStatus;
  notes: string | null;
  rejection_reason: string | null;
  flag_note: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
  validated_by?: string | null;
  validated_at?: string | null;
  validated_role?: "admin" | "sef_echipa" | null;
  source?: "manual" | "buton" | "offline";
  start_lat?: number | null; start_lon?: number | null; start_accuracy?: number | null; start_address?: string | null;
  end_lat?: number | null; end_lon?: number | null; end_accuracy?: number | null; end_address?: string | null;
}

export interface TimeEntryHistory {
  id: number;
  time_entry_id: string;
  action: string;
  changed_by: string | null;
  reason: string | null;
  old_data: Partial<TimeEntry> | null;
  new_data: Partial<TimeEntry> | null;
  changed_at: string;
}

export interface ProjectExtra {
  id: string;
  company_id: string;
  project_id: string;
  extra_date: string;
  body: string;
  photos: string[];
  status: "nou" | "confirmat" | "respins";
  admin_note: string | null;
  author_user_id: string | null;
  author_employee_id: string | null;
  author_name: string | null;
  created_at: string;
}

export interface Note {
  id: string;
  project_id: string;
  task_id: string | null;
  author_user_id: string | null;
  author_name: string | null;
  body: string;
  created_at: string;
}

export interface Invite {
  id: string;
  code: string;
  role: AppRole;
  employee_id: string | null;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export interface CompanyUser {
  user_id: string;
  role: AppRole;
  employee_id: string | null;
  display_name: string | null;
  email: string | null;
  created_at: string;
}

export type Currency = "lei" | "EUR";
export type AdvanceStatus = "in_asteptare" | "aprobat" | "refuzat" | "anulat";
export interface SalaryAdvance {
  id: string;
  company_id: string;
  employee_id: string;
  amount: number | string;
  currency: Currency;
  reason: string | null;
  status: AdvanceStatus;
  admin_note: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  created_at: string;
  added_by_admin?: boolean;
}
