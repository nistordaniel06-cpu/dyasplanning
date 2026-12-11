"use client";
// Avansuri din salariu — administratorul firmei aprobă / refuză cererile și vede totalurile
// pe fiecare angajat, pe lună sau pe săptămână.
import { Fragment, useMemo, useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { RequireRole } from "@/components/shell";
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Notice, PageHeader, Select, StatusBadge, Tabs, Textarea } from "@/components/ui";
import { PeriodPicker, presetRange, type Preset } from "@/components/PeriodPicker";
import { useSession } from "@/lib/session";
import { useQuery, must } from "@/lib/useQuery";
import { supabase } from "@/lib/supabase/client";
import { humanError } from "@/lib/errors";
import { tr } from "@/lib/i18n";
import { byId, loadEmployees } from "@/lib/data";
import { ADVANCE_STATUS, advanceDate, money, parseAmount, summarize, totals, type Bucket } from "@/lib/advances";
import { addMonths, localTime, prettyDate, startOfMonth, todayIn } from "@/lib/time";
import type { AdvanceStatus, Employee, SalaryAdvance } from "@/lib/types";

export default function AvansuriPage() {
  return <RequireRole roles={["admin"]}><Avansuri /></RequireRole>;
}

function Avansuri() {
  const { tz, company } = useSession();
  const cur = company?.currency ?? "lei";
  const today = todayIn(tz);
  const q = useQuery(async () => {
    const since = startOfMonth(addMonths(today, -12));
    const [advances, employees] = await Promise.all([
      supabase().from("salary_advances").select("*").gte("created_at", `${since}T00:00:00Z`).order("created_at", { ascending: false }).limit(5000)
        .then((r) => must(r) as SalaryAdvance[]),
      loadEmployees({ includeInactive: true }),
    ]);
    return { advances, employees };
  }, [today]);

  const [preset, setPreset] = useState<Preset>("luna");
  const [custom, setCustom] = useState<[string, string]>([startOfMonth(today), today]);
  const [emp, setEmp] = useState("");
  const [status, setStatus] = useState<"" | AdvanceStatus>("");
  const [bucket, setBucket] = useState<Bucket>("luna");
  const [deciding, setDeciding] = useState<{ a: SalaryAdvance; approve: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const d = q.data;
  const empById = useMemo(() => byId<Employee>(d?.employees ?? []), [d]);
  const name = (id: string) => empById.get(id)?.full_name ?? "Angajat șters";
  async function remove(a: SalaryAdvance) {
    if (!confirm(tr(`Ștergi avansul de ${money(a.amount, a.currency)} al lui ${name(a.employee_id)}? Dispare și din Salarii.`))) return;
    const { error } = await supabase().rpc("delete_salary_advance", { p_id: a.id });
    if (error) { setError(humanError(error)); return; }
    setDone(null); await q.reload();
  }
  const all = d?.advances ?? [];
  const pending = all.filter((a) => a.status === "in_asteptare").sort((x, y) => x.created_at.localeCompare(y.created_at));
  const [from, to] = presetRange(preset, tz, custom);
  const filtered = all.filter((a) => {
    const day = advanceDate(a, tz);
    return day >= from && day <= to && (!emp || a.employee_id === emp) && (status ? a.status === status : a.status !== "anulat");
  });
  const sum = totals(filtered);
  const perEmployee = summarize(emp ? all.filter((a) => a.employee_id === emp) : all, tz, bucket)
    .sort((x, y) => name(x.employeeId).localeCompare(name(y.employeeId), "ro"));
  const employeesWithAdvances = [...new Set(all.map((a) => a.employee_id))].sort((x, y) => name(x).localeCompare(name(y), "ro"));

  return (
    <div className="space-y-5">
      <PageHeader title="Avansuri din salariu" subtitle="Cererile de avans trimise de angajați. Aprobi sau refuzi, iar angajatul primește notificare."
        actions={<Button variant="primary" onClick={() => setAdding(true)} disabled={!d}><Plus className="h-4 w-4" />Adaugă avans</Button>} />
      {error && <ErrorBox message={error} />}
      {done && <Notice tone="green">{done}</Notice>}
      {q.error && <ErrorBox message={q.error} onRetry={q.reload} />}
      {q.loading && !d && <Loading />}

      {d && (
        <>
          <Card title={`De aprobat${pending.length ? ` (${pending.length})` : ""}`}>
            {!pending.length && <p className="text-sm text-slate-600">Nicio cerere în așteptare.</p>}
            <ul className="divide-y divide-slate-100">
              {pending.map((a) => (
                <li key={a.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900">{name(a.employee_id)} · {money(a.amount, a.currency)}</div>
                    <div className="text-sm text-slate-600">{prettyDate(advanceDate(a, tz))}, {localTime(a.created_at, tz)}{a.reason ? ` · ${a.reason}` : ""}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="success" className="flex-1 sm:flex-none" onClick={() => setDeciding({ a, approve: true })}><Check className="h-4 w-4" />Acceptă</Button>
                    <Button variant="danger" className="flex-1 sm:flex-none" onClick={() => setDeciding({ a, approve: false })}><X className="h-4 w-4" />Refuză</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Toate cererile">
            <div className="mb-4 flex flex-wrap gap-2">
              <PeriodPicker preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} />
              <Select className="w-auto" value={emp} onChange={(e) => setEmp(e.target.value)} aria-label="Angajat">
                <option value="">Toți angajații</option>
                {employeesWithAdvances.map((id) => <option key={id} value={id}>{name(id)}</option>)}
              </Select>
              <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as "" | AdvanceStatus)} aria-label="Stare">
                <option value="">Toate (fără anulate)</option>
                {(Object.keys(ADVANCE_STATUS) as AdvanceStatus[]).map((s) => <option key={s} value={s}>{ADVANCE_STATUS[s].label}</option>)}
              </Select>
            </div>
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Total label="cerut" value={money(sum.requested, cur)} />
              <Total label="aprobat" value={money(sum.approved, cur)} tone="text-emerald-700" />
              <Total label="în așteptare" value={money(sum.pending, cur)} tone="text-amber-700" />
              <Total label="refuzat" value={money(sum.refused, cur)} tone="text-red-700" />
            </div>
            {!filtered.length ? <Empty title="Nicio cerere în perioada aleasă" /> : (
              <div className="-mx-4 overflow-x-auto sm:mx-0">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="border-b border-slate-200 text-left text-slate-600">
                    <th className="px-4 py-2 font-semibold sm:px-2">Data</th><th className="px-2 py-2 font-semibold">Angajat</th>
                    <th className="px-2 py-2 text-right font-semibold">Sumă</th><th className="px-2 py-2 font-semibold">Motiv</th>
                    <th className="px-2 py-2 font-semibold">Stare</th><th className="px-2 py-2 font-semibold">Răspuns</th>
                  </tr></thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr key={a.id} className="border-b border-slate-100 align-top">
                        <td className="whitespace-nowrap px-4 py-2 sm:px-2">{prettyDate(advanceDate(a, tz))}</td>
                        <td className="px-2 py-2 font-medium">{name(a.employee_id)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right font-semibold">{money(a.amount, a.currency)}</td>
                        <td className="px-2 py-2 text-slate-700">{a.reason ?? "—"}</td>
                        <td className="px-2 py-2"><StatusBadge s={ADVANCE_STATUS[a.status]} /></td>
                        <td className="px-2 py-2 text-slate-700">
                          {a.decided_by_name ?? "—"}{a.decided_at ? `, ${prettyDate(advanceDate({ ...a, created_at: a.decided_at }, tz))}` : ""}
                          {a.admin_note ? <div className="text-slate-500">„{a.admin_note}”</div> : null}
                          {a.added_by_admin && <div className="text-xs text-slate-500">Adăugat de administrator</div>}
                          <button className="mt-1 block text-xs font-semibold text-red-700 underline" onClick={() => remove(a)}>Șterge</button>
                          {!a.added_by_admin && (a.status === "aprobat" || a.status === "refuzat") && (
                            <button className="mt-1 block text-xs font-semibold text-orange-700 underline" onClick={() => setDeciding({ a, approve: a.status !== "aprobat" })}>
                              {a.status === "aprobat" ? "Schimbă în refuzat" : "Schimbă în aprobat"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Pe fiecare angajat" action={<Tabs value={bucket} onChange={setBucket} items={[{ value: "luna", label: "Pe lună" }, { value: "saptamana", label: "Pe săptămână" }]} />}>
            <p className="mb-3 text-sm text-slate-600">Totalurile din ultimele 12 luni{emp ? `, pentru ${name(emp)}` : ""}. Cererile anulate de angajați nu se iau în calcul.</p>
            {!perEmployee.length ? <Empty title="Nicio cerere de avans încă" /> : (
              <div className="-mx-4 overflow-x-auto sm:mx-0">
                <table className="w-full min-w-[560px] text-sm">
                  <thead><tr className="border-b border-slate-200 text-left text-slate-600">
                    <th className="px-4 py-2 font-semibold sm:px-2">{bucket === "luna" ? "Luna" : "Săptămâna"}</th><th className="px-2 py-2 text-right font-semibold">Cereri</th>
                    <th className="px-2 py-2 text-right font-semibold">Cerut</th><th className="px-2 py-2 text-right font-semibold">Aprobat</th>
                    <th className="px-2 py-2 text-right font-semibold">În așteptare</th><th className="px-2 py-2 text-right font-semibold">Refuzat</th>
                  </tr></thead>
                  <tbody>
                    {perEmployee.map((e) => (
                      <Fragment key={e.employeeId}>
                        <tr className="bg-slate-50">
                          <th colSpan={2} className="px-4 py-2 text-left font-semibold text-slate-900 sm:px-2">{name(e.employeeId)}</th>
                          <td className="px-2 py-2 text-right font-semibold">{money(e.total.requested, cur)}</td>
                          <td className="px-2 py-2 text-right font-semibold text-emerald-700">{money(e.total.approved, cur)}</td>
                          <td className="px-2 py-2 text-right font-semibold text-amber-700">{money(e.total.pending, cur)}</td>
                          <td className="px-2 py-2 text-right font-semibold text-red-700">{money(e.total.refused, cur)}</td>
                        </tr>
                        {e.periods.map((p) => (
                          <tr key={p.key} className="border-b border-slate-100">
                            <td className="px-4 py-2 pl-8 sm:px-2 sm:pl-6">{p.label}</td>
                            <td className="px-2 py-2 text-right">{p.total.count}</td>
                            <td className="px-2 py-2 text-right">{money(p.total.requested, cur)}</td>
                            <td className="px-2 py-2 text-right">{money(p.total.approved, cur)}</td>
                            <td className="px-2 py-2 text-right">{money(p.total.pending, cur)}</td>
                            <td className="px-2 py-2 text-right">{money(p.total.refused, cur)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {adding && d && (
        <AddDialog employees={d.employees.filter((e) => e.active)} currency={cur} today={today} onClose={() => setAdding(false)}
          onDone={async (msg) => { setAdding(false); setError(null); setDone(msg); await q.reload(); }} />
      )}

      {deciding && (
        <DecideDialog a={deciding.a} approve={deciding.approve} who={name(deciding.a.employee_id)} onClose={() => setDeciding(null)}
          onDone={async () => { setDeciding(null); setError(null); await q.reload(); }} onError={setError} />
      )}
    </div>
  );
}

function AddDialog({ employees, currency, today, onClose, onDone }: { employees: Employee[]; currency: string; today: string; onClose: () => void; onDone: (msg: string) => void }) {
  const [emp, setEmp] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = [...employees].sort((a, b) => a.full_name.localeCompare(b.full_name, "ro"));
  async function save() {
    const n = parseAmount(amount);
    if (!emp) { setErr("Alege angajatul."); return; }
    if (n == null) { setErr("Scrie suma corect, de exemplu 500."); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase().rpc("admin_add_salary_advance", { p_employee: emp, p_amount: n, p_date: date, p_note: note.trim() || null });
    setBusy(false);
    if (error) { setErr(humanError(error)); return; }
    onDone(`Avansul de ${money(n, currency)} pentru ${list.find((e) => e.id === emp)?.full_name ?? "angajat"} a fost adăugat.`);
  }
  return (
    <Modal open onClose={onClose} title="Adaugă avans"
      footer={<><Button onClick={onClose}>Renunță</Button><Button variant="primary" onClick={save} loading={busy}><Plus className="h-4 w-4" />Adaugă</Button></>}>
      <p className="mb-4 text-sm text-slate-600">Pentru avansurile date fără cerere în aplicație. Intră direct ca aprobate și apar la Salarii.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Angajat" className="sm:col-span-2">
          <Select value={emp} onChange={(e) => setEmp(e.target.value)}>
            <option value="">Alege angajatul…</option>
            {list.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
          </Select>
        </Field>
        <Field label={`Suma (${currency})`}><Input inputMode="decimal" placeholder="ex. 500" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Data"><Input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Field label="Notă (opțional)" className="sm:col-span-2"><Textarea rows={2} maxLength={300} placeholder="ex. dat cash, transfer bancar" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      {err && <div className="mt-3"><Notice tone="red">{err}</Notice></div>}
      <p className="mt-3 text-xs text-slate-500">Angajatul primește notificare că a primit avansul.</p>
    </Modal>
  );
}

function Total({ label, value, tone = "text-slate-900" }: { label: string; value: string; tone?: string }) {
  return <div className="rounded-lg bg-slate-50 p-3 text-center"><div className={`text-lg font-bold ${tone}`}>{value}</div><div className="text-xs text-slate-600">{label}</div></div>;
}

function DecideDialog({ a, approve, who, onClose, onDone, onError }: { a: SalaryAdvance; approve: boolean; who: string; onClose: () => void; onDone: () => void; onError: (m: string) => void }) {
  const [note, setNote] = useState(a.admin_note ?? "");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const { error } = await supabase().rpc("decide_salary_advance", { p_id: a.id, p_approve: approve, p_note: note.trim() || null });
    setBusy(false);
    if (error) { onError(humanError(error)); onClose(); return; }
    onDone();
  }
  return (
    <Modal open onClose={onClose} title={approve ? "Aprobi avansul?" : "Refuzi avansul?"}
      footer={<>
        <Button onClick={onClose}>Renunță</Button>
        <Button variant={approve ? "success" : "danger"} onClick={save} loading={busy}>{approve ? <><Check className="h-4 w-4" />Aprobă</> : <><X className="h-4 w-4" />Refuză</>}</Button>
      </>}>
      <p className="text-slate-800"><strong>{who}</strong> a cerut <strong>{money(a.amount, a.currency)}</strong>{a.reason ? <> — „{a.reason}”</> : null}.</p>
      <Field label={approve ? "Mesaj pentru angajat (opțional)" : "Motivul refuzului (opțional)"} className="mt-4">
        <Textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={approve ? "ex. îl primești vineri" : "ex. ai primit deja avans luna aceasta"} />
      </Field>
      <Notice tone="blue">{who} primește notificare cu răspunsul tău.</Notice>
    </Modal>
  );
}
