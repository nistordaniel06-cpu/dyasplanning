import { describe, expect, it } from "vitest";
import { bucketLabel, money, parseAmount, summarize, totals } from "./advances";
import type { SalaryAdvance } from "./types";

const a = (id: string, emp: string, amount: number, status: SalaryAdvance["status"], created_at: string): SalaryAdvance =>
  ({ id, company_id: "c", employee_id: emp, amount, currency: "lei", reason: null, status, admin_note: null, decided_by_name: null, decided_at: null, created_at });

describe("avans", () => {
  it("citește sume scrise de om", () => {
    expect(parseAmount("1.500")).toBe(1500);
    expect(parseAmount("1500,50")).toBe(1500.5);
    expect(parseAmount("250 lei")).toBe(250);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("12,345")).toBeNull();
  });
  it("formatează suma", () => { expect(money(1500, "lei")).toMatch(/1[.\s ]?500 lei/); });
  it("totaluri fără cele anulate", () => {
    const t = totals([a("1", "e", 100, "aprobat", "2026-11-02T10:00:00Z"), a("2", "e", 50, "anulat", "2026-11-02T10:00:00Z"), a("3", "e", 30, "in_asteptare", "2026-11-03T10:00:00Z"), a("4", "e", 20, "refuzat", "2026-11-03T10:00:00Z")]);
    expect(t).toEqual({ requested: 150, approved: 100, pending: 30, refused: 20, count: 3 });
  });
  it("pe angajat, pe lună și pe săptămână", () => {
    const list = [a("1", "e1", 100, "aprobat", "2026-10-30T10:00:00Z"), a("2", "e1", 200, "aprobat", "2026-11-03T10:00:00Z"), a("3", "e2", 50, "in_asteptare", "2026-11-04T10:00:00Z")];
    const m = summarize(list, "Europe/Bucharest", "luna");
    const e1 = m.find((x) => x.employeeId === "e1")!;
    expect(e1.periods.map((p) => [p.key, p.total.approved])).toEqual([["2026-11", 200], ["2026-10", 100]]);
    expect(e1.periods[0].label).toBe("noiembrie 2026");
    const w = summarize(list, "Europe/Bucharest", "saptamana");
    expect(w.find((x) => x.employeeId === "e1")!.periods.map((p) => p.key)).toEqual(["2026-11-02", "2026-10-26"]);
    expect(bucketLabel("2026-11-02", "saptamana")).toBe("02.11 – 08.11.2026");
  });
});
