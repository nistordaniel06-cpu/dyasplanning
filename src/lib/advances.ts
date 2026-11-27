// Avans din salariu: etichete, formatare sume și totaluri pe angajat / lună / săptămână.
import type { AdvanceStatus, SalaryAdvance } from "./types";
import { addDays, localDate, startOfWeek } from "./time";

export const ADVANCE_STATUS: Record<AdvanceStatus, { label: string; tone: "amber" | "green" | "red" | "gray" }> = {
  in_asteptare: { label: "În așteptare", tone: "amber" },
  aprobat: { label: "Aprobat", tone: "green" },
  refuzat: { label: "Refuzat", tone: "red" },
  anulat: { label: "Anulat", tone: "gray" },
};

const nf = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export function money(amount: number | string, currency: string = "lei"): string {
  return `${nf.format(Number(amount) || 0)} ${currency}`;
}

/** Citește o sumă scrisă de om: „1.500”, „1500,50”, „250 lei”. null dacă nu e validă. */
export function parseAmount(raw: string): number | null {
  let t = raw.replace(/lei|ron|eur|€|\s/gi, "");
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= 1_000_000 ? Math.round(n * 100) / 100 : null;
}

export interface AdvanceTotals { requested: number; approved: number; pending: number; refused: number; count: number }
const zero = (): AdvanceTotals => ({ requested: 0, approved: 0, pending: 0, refused: 0, count: 0 });

function add(t: AdvanceTotals, a: SalaryAdvance) {
  if (a.status === "anulat") return;
  const n = Number(a.amount) || 0;
  t.count += 1; t.requested += n;
  if (a.status === "aprobat") t.approved += n;
  else if (a.status === "in_asteptare") t.pending += n;
  else if (a.status === "refuzat") t.refused += n;
}

export function totals(list: SalaryAdvance[]): AdvanceTotals {
  const t = zero();
  list.forEach((a) => add(t, a));
  return t;
}

/** Ziua cererii, în fusul orar al firmei. */
export const advanceDate = (a: SalaryAdvance, tz: string) => localDate(a.created_at, tz);

export type Bucket = "luna" | "saptamana";
/** Cheia perioadei: „2026-11” pentru lună, lunea săptămânii („2026-11-23”) pentru săptămână. */
export function bucketKey(date: string, b: Bucket): string {
  return b === "luna" ? date.slice(0, 7) : startOfWeek(date);
}

const MONTHS = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];
export function bucketLabel(key: string, b: Bucket): string {
  if (b === "luna") return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
  const end = addDays(key, 6);
  const d = (x: string) => `${x.slice(8, 10)}.${x.slice(5, 7)}`;
  return `${d(key)} – ${d(end)}.${end.slice(0, 4)}`;
}

export interface EmployeeSummary { employeeId: string; total: AdvanceTotals; periods: { key: string; label: string; total: AdvanceTotals }[] }

/** Totaluri pe fiecare angajat, defalcate pe luni sau săptămâni (cele mai noi primele). */
export function summarize(list: SalaryAdvance[], tz: string, b: Bucket): EmployeeSummary[] {
  const byEmp = new Map<string, Map<string, AdvanceTotals>>();
  const tot = new Map<string, AdvanceTotals>();
  for (const a of list) {
    if (a.status === "anulat") continue;
    const key = bucketKey(advanceDate(a, tz), b);
    const m = byEmp.get(a.employee_id) ?? new Map<string, AdvanceTotals>();
    byEmp.set(a.employee_id, m);
    const t = m.get(key) ?? zero(); m.set(key, t); add(t, a);
    const all = tot.get(a.employee_id) ?? zero(); tot.set(a.employee_id, all); add(all, a);
  }
  return [...byEmp.entries()].map(([employeeId, m]) => ({
    employeeId, total: tot.get(employeeId)!,
    periods: [...m.entries()].sort((x, y) => y[0].localeCompare(x[0])).map(([key, total]) => ({ key, label: bucketLabel(key, b), total })),
  }));
}
