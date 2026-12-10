// Raport de salarii pe lună: ore normale / suplimentare / weekend, absențe, avansuri și rest de plată (estimativ).
import type { Absence, Employee, SalaryAdvance, TimeEntry } from "./types";
import { addDays, endOfMonth, localDate, startOfMonth } from "./time";

export interface PayRate { employee_id: string; hourly_rate: number | string | null; overtime_rate: number | string | null }

export interface PayrollRow {
  employee: Employee;
  daysWorked: number;
  normal: number;      // minute aprobate în programul zilnic
  overtime: number;    // minute aprobate peste programul zilnic (zile lucrătoare)
  weekend: number;     // minute aprobate sâmbăta / duminica
  total: number;       // normal + overtime + weekend
  pending: number;     // minute încă neaprobate (ciornă / trimis)
  leaveDays: number; medicalDays: number; otherAbsenceDays: number;
  advances: number;
  rate: number | null; overtimeRate: number | null;
  gross: number | null; // estimativ: ore × tarif
  net: number | null;   // brut − avansuri
}

const minutesOf = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };

/** Programul zilnic al angajatului, în minute lucrate (ex. 07:00–16:00 cu 60 min pauză = 480). */
export function dailyNorm(e: Pick<Employee, "work_start" | "work_end" | "break_minutes">): number {
  let span = minutesOf(e.work_end) - minutesOf(e.work_start);
  if (span <= 0) span += 24 * 60;
  return Math.max(60, span - (e.break_minutes ?? 60));
}

/** Ziua săptămânii pentru o dată „AAAA-LL-ZZ”: 1 = luni … 7 = duminică. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

function workDaysInRange(e: Employee, from: string, to: string): number {
  let n = 0;
  const days = e.work_days?.length ? e.work_days : [1, 2, 3, 4, 5];
  for (let d = from; d <= to; d = addDays(d, 1)) if (days.includes(isoWeekday(d))) n++;
  return n;
}

const num = (v: number | string | null | undefined) => (v == null || v === "" ? null : Number(v));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function payroll(input: {
  month: string; // orice zi din lună
  tz: string;
  employees: Employee[];
  entries: TimeEntry[];
  absences: Absence[];
  advances: SalaryAdvance[];
  rates: PayRate[];
}): { rows: PayrollRow[]; total: Omit<PayrollRow, "employee" | "rate" | "overtimeRate"> } {
  const from = startOfMonth(input.month), to = endOfMonth(input.month);
  const rateBy = new Map(input.rates.map((r) => [r.employee_id, r]));
  const rows: PayrollRow[] = [];

  for (const e of input.employees) {
    const norm = dailyNorm(e);
    const perDay = new Map<string, number>();
    let pending = 0;
    for (const t of input.entries) {
      if (t.employee_id !== e.id || t.status === "respins") continue;
      const day = localDate(t.started_at, input.tz);
      if (day < from || day > to) continue;
      if (t.status === "aprobat") perDay.set(day, (perDay.get(day) ?? 0) + t.worked_minutes);
      else pending += t.worked_minutes;
    }
    let normal = 0, overtime = 0, weekend = 0;
    for (const [day, m] of perDay) {
      if (isoWeekday(day) >= 6) weekend += m;
      else { normal += Math.min(m, norm); overtime += Math.max(0, m - norm); }
    }
    let leaveDays = 0, medicalDays = 0, otherAbsenceDays = 0;
    for (const a of input.absences) {
      if (a.employee_id !== e.id || a.end_date < from || a.start_date > to) continue;
      const d = workDaysInRange(e, a.start_date < from ? from : a.start_date, a.end_date > to ? to : a.end_date);
      if (a.type === "concediu") leaveDays += d; else if (a.type === "medical") medicalDays += d; else otherAbsenceDays += d;
    }
    const advances = round2(input.advances
      .filter((x) => x.employee_id === e.id && x.status === "aprobat")
      .filter((x) => { const d = localDate(x.created_at, input.tz); return d >= from && d <= to; })
      .reduce((s, x) => s + Number(x.amount), 0));

    const total = normal + overtime + weekend;
    if (!total && !pending && !leaveDays && !medicalDays && !otherAbsenceDays && !advances) continue;

    const r = rateBy.get(e.id);
    const rate = num(r?.hourly_rate);
    const overtimeRate = num(r?.overtime_rate) ?? rate;
    const gross = rate == null ? null : round2((normal / 60) * rate + ((overtime + weekend) / 60) * (overtimeRate ?? rate));
    rows.push({
      employee: e, daysWorked: perDay.size, normal, overtime, weekend, total, pending,
      leaveDays, medicalDays, otherAbsenceDays, advances, rate, overtimeRate, gross,
      net: gross == null ? null : round2(gross - advances),
    });
  }
  rows.sort((a, b) => a.employee.full_name.localeCompare(b.employee.full_name, "ro"));

  const sum = (f: (r: PayrollRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const anyGross = rows.some((r) => r.gross != null);
  return {
    rows,
    total: {
      daysWorked: sum((r) => r.daysWorked), normal: sum((r) => r.normal), overtime: sum((r) => r.overtime), weekend: sum((r) => r.weekend),
      total: sum((r) => r.total), pending: sum((r) => r.pending), leaveDays: sum((r) => r.leaveDays), medicalDays: sum((r) => r.medicalDays),
      otherAbsenceDays: sum((r) => r.otherAbsenceDays), advances: round2(sum((r) => r.advances)),
      gross: anyGross ? round2(sum((r) => r.gross ?? 0)) : null, net: anyGross ? round2(sum((r) => r.net ?? 0)) : null,
    },
  };
}

/** Ore scrise simplu pentru tabel și Excel: 8, 8,5, 172,5 */
export const hoursNum = (m: number) => Math.round((m / 60) * 100) / 100;
