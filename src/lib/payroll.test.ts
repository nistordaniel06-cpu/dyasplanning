import { describe, expect, it } from "vitest";
import { dailyNorm, isoWeekday, payroll } from "./payroll";
import type { Absence, Employee, SalaryAdvance, TimeEntry } from "./types";

const emp = (id: string, name: string, extra: Partial<Employee> = {}): Employee => ({
  id, company_id: "c", full_name: name, phone: null, trade: null, skills: [], team_id: null, user_id: null,
  work_start: "07:00:00", work_end: "16:00:00", break_minutes: 60, work_days: [1, 2, 3, 4, 5], active: true, is_driver: false,
  default_vehicle_id: null, created_at: "", ...extra,
});
const te = (employee_id: string, day: string, minutes: number, status: TimeEntry["status"] = "aprobat") =>
  ({ id: `${employee_id}${day}${minutes}${status}`, employee_id, started_at: `${day}T06:00:00Z`, ended_at: `${day}T15:00:00Z`, worked_minutes: minutes, status } as unknown as TimeEntry);

describe("salarii", () => {
  it("programul zilnic", () => {
    expect(dailyNorm({ work_start: "07:00:00", work_end: "16:00:00", break_minutes: 60 })).toBe(480);
    expect(dailyNorm({ work_start: "08:00:00", work_end: "16:30:00", break_minutes: 30 })).toBe(480);
    expect(isoWeekday("2026-12-05")).toBe(6); expect(isoWeekday("2026-12-07")).toBe(1);
  });
  it("ore normale, suplimentare, weekend, absențe, avansuri și rest de plată", () => {
    const a = emp("a", "Andrei");
    const { rows, total } = payroll({
      month: "2026-12-10", tz: "Europe/Bucharest", employees: [a, emp("b", "Bogdan", { active: false })],
      entries: [te("a", "2026-12-07", 480), te("a", "2026-12-08", 600), te("a", "2026-12-05", 300), te("a", "2026-12-09", 480, "trimis"), te("a", "2026-11-30", 480), te("a", "2026-12-10", 480, "respins")],
      absences: [{ id: "x", company_id: "c", employee_id: "a", type: "medical", start_date: "2026-12-11", end_date: "2026-12-14", note: null } as unknown as Absence],
      advances: [{ id: "v", employee_id: "a", amount: "500", status: "aprobat", created_at: "2026-12-03T10:00:00Z" } as unknown as SalaryAdvance,
                 { id: "w", employee_id: "a", amount: "300", status: "refuzat", created_at: "2026-12-03T10:00:00Z" } as unknown as SalaryAdvance],
      rates: [{ employee_id: "a", hourly_rate: 20, overtime_rate: 30 }],
    });
    expect(rows).toHaveLength(1); // Bogdan n-are nimic în lună
    const r = rows[0];
    expect([r.daysWorked, r.normal, r.overtime, r.weekend, r.total, r.pending]).toEqual([3, 960, 120, 300, 1380, 480]);
    expect(r.medicalDays).toBe(2); // vineri 11 și luni 14 (weekendul nu se numără)
    expect(r.advances).toBe(500);
    expect(r.gross).toBe(16 * 20 + 7 * 30); // 530
    expect(r.net).toBe(30);
    expect(total.gross).toBe(530);
  });
  it("fără tarif nu calculează bani", () => {
    const { rows, total } = payroll({ month: "2026-12-01", tz: "Europe/Bucharest", employees: [emp("a", "A")], entries: [te("a", "2026-12-07", 480)], absences: [], advances: [], rates: [] });
    expect(rows[0].gross).toBeNull(); expect(total.gross).toBeNull();
  });
});
