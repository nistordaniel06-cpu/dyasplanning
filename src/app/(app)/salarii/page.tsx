"use client";
// Salarii — raportul lunar pentru contabil: ore, suplimentare, weekend, absențe, avansuri și rest de plată (estimativ).
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Pencil } from "lucide-react";
import { RequireRole } from "@/components/shell";
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Notice, PageHeader } from "@/components/ui";
import { useSession } from "@/lib/session";
import { useQuery, must } from "@/lib/useQuery";
import { supabase } from "@/lib/supabase/client";
import { humanError } from "@/lib/errors";
import { loadEmployees } from "@/lib/data";
import { addMonths, endOfMonth, monthLabel, rangeUtc, startOfMonth, todayIn } from "@/lib/time";
import { formatMinutes } from "@/lib/hours";
import { money } from "@/lib/advances";
import { hoursNum, payroll, type PayRate, type PayrollRow } from "@/lib/payroll";
import { saveBlob } from "@/lib/pdf";
import type { Absence, Employee, SalaryAdvance, TimeEntry } from "@/lib/types";

export default function SalariiPage() {
  return <RequireRole roles={["admin"]}><Salarii /></RequireRole>;
}

function Salarii() {
  const { tz, company } = useSession();
  const cur = company?.currency ?? "lei";
  const [month, setMonth] = useState(() => startOfMonth(todayIn(tz)));
  const [editing, setEditing] = useState<Employee | null>(null);
  const from = startOfMonth(month), to = endOfMonth(month);

  const q = useQuery(async () => {
    const sb = supabase();
    const [f, t] = rangeUtc(from, to, tz);
    const [employees, entries, absences, advances, rates] = await Promise.all([
      loadEmployees({ includeInactive: true }),
      sb.from("time_entries").select("id, employee_id, started_at, ended_at, worked_minutes, status").gte("started_at", f).lt("started_at", t).limit(20000).then((r) => must(r) as TimeEntry[]),
      sb.from("absences").select("*").lte("start_date", to).gte("end_date", from).then((r) => must(r) as Absence[]),
      sb.from("salary_advances").select("*").eq("status", "aprobat").gte("created_at", f).lt("created_at", t).then((r) => must(r) as SalaryAdvance[]),
      sb.from("employee_pay").select("employee_id, hourly_rate, overtime_rate").then((r) => must(r) as PayRate[]),
    ]);
    return { employees, entries, absences, advances, rates };
  }, [from, to, tz]);

  const rep = useMemo(() => q.data ? payroll({ month: from, tz, ...q.data }) : null, [q.data, from, tz]);
  const hasRates = !!rep?.rows.some((r) => r.rate != null);

  async function exportExcel() {
    if (!rep) return;
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook(); wb.creator = "DYASPlanning";
    const ws = wb.addWorksheet(`Salarii ${monthLabel(from)}`, { views: [{ state: "frozen", ySplit: 1 }] });
    const cols = ["Angajat", "Zile lucrate", "Ore normale", "Ore suplimentare", "Ore weekend", "Total ore", "Ore neaprobate",
      "Zile concediu", "Zile medical", "Alte absențe (zile)", `Avansuri (${cur})`, `Tarif/oră (${cur})`, `Tarif suplimentar (${cur})`, `Brut estimat (${cur})`, `Rest de plată (${cur})`];
    ws.columns = cols.map((h, i) => ({ header: h, key: String(i), width: i === 0 ? 26 : 14 }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } };
    const line = (name: string, r: Omit<PayrollRow, "employee" | "rate" | "overtimeRate">, rate: number | null, otRate: number | null) => [
      name, r.daysWorked, hoursNum(r.normal), hoursNum(r.overtime), hoursNum(r.weekend), hoursNum(r.total), hoursNum(r.pending),
      r.leaveDays, r.medicalDays, r.otherAbsenceDays, r.advances, rate ?? "", otRate ?? "", r.gross ?? "", r.net ?? ""];
    rep.rows.forEach((r) => ws.addRow(line(r.employee.full_name, r, r.rate, r.overtimeRate)));
    const tot = ws.addRow(line("TOTAL", rep.total, null, null)); tot.font = { bold: true };
    ws.addRow([]);
    ws.addRow([`Perioada: ${from} – ${to}. Doar orele aprobate intră la plată; suplimentare = peste programul zilnic al angajatului în zilele lucrătoare; weekend = sâmbătă și duminică. Sumele sunt estimative (ore × tarif − avansuri aprobate).`]);
    const buf = await wb.xlsx.writeBuffer();
    saveBlob(`salarii_${from.slice(0, 7)}.xlsx`, new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Salarii" subtitle="Raportul lunar pentru contabil: ore, suplimentare, weekend, absențe, avansuri și rest de plată."
        actions={<Button variant="primary" onClick={exportExcel} disabled={!rep?.rows.length}><Download className="h-4 w-4" />Descarcă Excel</Button>} />

      <div className="flex items-center gap-2">
        <Button aria-label="Luna trecută" onClick={() => setMonth(addMonths(from, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <div className="min-w-40 text-center text-lg font-bold">{monthLabel(from)}</div>
        <Button aria-label="Luna următoare" onClick={() => setMonth(addMonths(from, 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      {q.error && <ErrorBox message={q.error} onRetry={q.reload} />}
      {q.loading && !q.data && <Loading />}
      {rep && rep.total.pending > 0 && (
        <Notice tone="amber">Mai sunt <strong>{formatMinutes(rep.total.pending)}</strong> neaprobate în luna asta. Ele nu intră la plată până nu le validezi. <Link className="font-semibold underline" href="/pontaje">Mergi la pontaje</Link></Notice>
      )}
      {rep && !hasRates && rep.rows.length > 0 && (
        <Notice tone="blue">Pune tariful orar la fiecare angajat (butonul ✏️ din tabel) și aplicația calculează brutul estimat și restul de plată după avansuri. Tarifele le vezi doar tu.</Notice>
      )}

      {rep && (
        <Card>
          {!rep.rows.length ? <Empty title="Nimic de plătit în luna aleasă" /> : (
            <div className="-mx-4 overflow-x-auto sm:mx-0">
              <table className="w-full min-w-[980px] text-sm">
                <thead><tr className="border-b border-slate-200 text-right text-slate-600 [&>th]:px-2 [&>th]:py-2 [&>th]:font-semibold">
                  <th className="!px-4 text-left sm:!px-2">Angajat</th><th>Zile</th><th>Ore normale</th><th>Suplimentare</th><th>Weekend</th><th>Total</th>
                  <th>Concediu</th><th>Medical</th><th>Alte abs.</th><th>Avansuri</th><th>Tarif/oră</th><th>Brut estimat</th><th>Rest de plată</th>
                </tr></thead>
                <tbody>
                  {rep.rows.map((r) => (
                    <tr key={r.employee.id} className="border-b border-slate-100 text-right tabular-nums [&>td]:px-2 [&>td]:py-2">
                      <td className="!px-4 text-left font-medium sm:!px-2">
                        <Link href={`/angajati/${r.employee.id}`} className="hover:underline">{r.employee.full_name}</Link>
                        {r.pending > 0 && <div className="text-xs font-normal text-amber-700">+ {formatMinutes(r.pending)} neaprobate</div>}
                      </td>
                      <td>{r.daysWorked}</td><td>{formatMinutes(r.normal)}</td>
                      <td className={r.overtime ? "font-semibold text-orange-700" : ""}>{r.overtime ? formatMinutes(r.overtime) : "—"}</td>
                      <td className={r.weekend ? "font-semibold text-orange-700" : ""}>{r.weekend ? formatMinutes(r.weekend) : "—"}</td>
                      <td className="font-semibold">{formatMinutes(r.total)}</td>
                      <td>{r.leaveDays || "—"}</td><td>{r.medicalDays || "—"}</td><td>{r.otherAbsenceDays || "—"}</td>
                      <td>{r.advances ? money(r.advances, cur) : "—"}</td>
                      <td><button className="inline-flex items-center gap-1 text-orange-700 hover:underline" onClick={() => setEditing(r.employee)} aria-label={`Tarif ${r.employee.full_name}`}>
                        {r.rate != null ? money(r.rate, cur) : "Pune"}<Pencil className="h-3 w-3" /></button></td>
                      <td>{r.gross != null ? money(r.gross, cur) : "—"}</td>
                      <td className="font-bold text-slate-900">{r.net != null ? money(r.net, cur) : "—"}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 text-right font-bold tabular-nums [&>td]:px-2 [&>td]:py-2">
                    <td className="!px-4 text-left sm:!px-2">Total</td><td>{rep.total.daysWorked}</td><td>{formatMinutes(rep.total.normal)}</td>
                    <td>{formatMinutes(rep.total.overtime)}</td><td>{formatMinutes(rep.total.weekend)}</td><td>{formatMinutes(rep.total.total)}</td>
                    <td>{rep.total.leaveDays}</td><td>{rep.total.medicalDays}</td><td>{rep.total.otherAbsenceDays}</td><td>{money(rep.total.advances, cur)}</td><td></td>
                    <td>{rep.total.gross != null ? money(rep.total.gross, cur) : "—"}</td><td>{rep.total.net != null ? money(rep.total.net, cur) : "—"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">Intră la plată doar orele aprobate. Suplimentare = peste programul zilnic al fiecărui angajat, în zilele lucrătoare. Weekend = sâmbătă și duminică. Absențele se numără în zilele lui lucrătoare. Sumele sunt estimative: ore × tarif − avansuri aprobate în luna asta.</p>
        </Card>
      )}

      {editing && q.data && (
        <RateDialog employee={editing} rate={q.data.rates.find((r) => r.employee_id === editing.id) ?? null} currency={cur}
          onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await q.reload(); }} />
      )}
    </div>
  );
}

function RateDialog({ employee, rate, currency, onClose, onSaved }: { employee: Employee; rate: PayRate | null; currency: string; onClose: () => void; onSaved: () => void }) {
  const [h, setH] = useState(rate?.hourly_rate != null ? String(rate.hourly_rate) : "");
  const [o, setO] = useState(rate?.overtime_rate != null ? String(rate.overtime_rate) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const parse = (s: string) => { const t = s.replace(",", ".").trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) / 100 : NaN; };
  async function save() {
    const hr = parse(h), or = parse(o);
    if (Number.isNaN(hr) || Number.isNaN(or)) { setErr("Scrie tarifele corect, de exemplu 25 sau 37,5."); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase().from("employee_pay").upsert({ employee_id: employee.id, company_id: employee.company_id, hourly_rate: hr, overtime_rate: or });
    setBusy(false);
    if (error) { setErr(humanError(error)); return; }
    onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Tarif — ${employee.full_name}`} footer={<><Button onClick={onClose}>Renunță</Button><Button variant="primary" onClick={save} loading={busy}>Salvează</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Tarif pe oră (${currency})`}><Input inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} placeholder="ex. 25" /></Field>
        <Field label={`Oră suplimentară / weekend (${currency})`} hint="Gol = la fel ca tariful normal"><Input inputMode="decimal" value={o} onChange={(e) => setO(e.target.value)} placeholder="ex. 37,5" /></Field>
      </div>
      {err && <div className="mt-3"><Notice tone="red">{err}</Notice></div>}
      <p className="mt-3 text-xs text-slate-500">Tarifele le vede doar administratorul firmei. Angajații nu au acces la ele.</p>
    </Modal>
  );
}
