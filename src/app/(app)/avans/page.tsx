"use client";
// Avans din salariu — angajatul (sau șeful de echipă) cere un avans; administratorul firmei răspunde.
import { useState } from "react";
import { Banknote, X } from "lucide-react";
import { RequireRole } from "@/components/shell";
import { Button, Card, Empty, ErrorBox, Field, Input, Loading, Notice, PageHeader, StatusBadge, Textarea } from "@/components/ui";
import { useSession } from "@/lib/session";
import { useQuery, must } from "@/lib/useQuery";
import { supabase } from "@/lib/supabase/client";
import { humanError } from "@/lib/errors";
import { tr } from "@/lib/i18n";
import { ADVANCE_STATUS, advanceDate, money, parseAmount, totals } from "@/lib/advances";
import { prettyDate, todayIn } from "@/lib/time";
import type { SalaryAdvance } from "@/lib/types";

export default function AvansPage() {
  return <RequireRole roles={["angajat", "sef_echipa"]}><Avans /></RequireRole>;
}

function Avans() {
  const { company, employee, tz } = useSession();
  const cur = company?.currency ?? "lei";
  const q = useQuery(async () => must(await supabase().from("salary_advances").select("*").eq("employee_id", employee?.id ?? "")
    .order("created_at", { ascending: false }).limit(200)) as SalaryAdvance[], [employee?.id]);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);

  if (!employee) return <><PageHeader title="Avans din salariu" /><Notice>Contul tău nu e legat de un angajat. Cere administratorului să te adauge ca angajat.</Notice></>;

  async function send() {
    const n = parseAmount(amount);
    if (n == null) { setMsg({ tone: "red", text: "Scrie suma corect, de exemplu 500." }); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase().rpc("request_salary_advance", { p_amount: n, p_reason: reason.trim() || null });
    setBusy(false);
    if (error) { setMsg({ tone: "red", text: humanError(error) }); return; }
    setAmount(""); setReason("");
    setMsg({ tone: "green", text: `Cererea de ${money(n, cur)} a fost trimisă administratorului. Primești notificare când răspunde.` });
    await q.reload();
  }
  async function cancel(a: SalaryAdvance) {
    if (!confirm(tr(`Anulezi cererea de ${money(a.amount, a.currency)}?`))) return;
    const { error } = await supabase().rpc("cancel_salary_advance", { p_id: a.id });
    if (error) setMsg({ tone: "red", text: humanError(error) }); else await q.reload();
  }

  const list = q.data ?? [];
  const month = todayIn(tz).slice(0, 7);
  const thisMonth = totals(list.filter((a) => advanceDate(a, tz).startsWith(month)));

  return (
    <div className="space-y-5">
      <PageHeader title="Avans din salariu" subtitle="Ceri un avans, iar administratorul firmei îl aprobă sau îl refuză." />

      <Card title={<span className="flex items-center gap-2"><Banknote className="h-5 w-5 text-orange-600" aria-hidden />Cere un avans</span>}>
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <Field label={`Suma (${cur})`}>
            <Input inputMode="decimal" placeholder="ex. 500" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Suma" />
          </Field>
          <Field label="Motiv (opțional)">
            <Textarea rows={2} maxLength={300} placeholder="ex. chirie, reparație mașină" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        <Button variant="primary" className="mt-4 w-full sm:w-auto" onClick={send} loading={busy} disabled={!amount.trim()}>Trimite cererea</Button>
      </Card>

      <Card title="Luna aceasta">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="text-xl font-bold text-emerald-700">{money(thisMonth.approved, cur)}</div><div className="text-xs text-slate-600">aprobat</div></div>
          <div><div className="text-xl font-bold text-amber-700">{money(thisMonth.pending, cur)}</div><div className="text-xs text-slate-600">în așteptare</div></div>
          <div><div className="text-xl font-bold text-slate-800">{thisMonth.count}</div><div className="text-xs text-slate-600">cereri</div></div>
        </div>
      </Card>

      <Card title="Cererile mele">
        {q.error && <ErrorBox message={q.error} onRetry={q.reload} />}
        {q.loading && !q.data && <Loading />}
        {q.data && !list.length && <Empty title="Nicio cerere încă">Cererile tale de avans apar aici, cu răspunsul administratorului.</Empty>}
        <ul className="divide-y divide-slate-100">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-slate-900">{money(a.amount, a.currency)}</div>
                <div className="text-sm text-slate-600">{prettyDate(advanceDate(a, tz))}{a.reason ? ` · ${a.reason}` : ""}</div>
                {(a.status === "aprobat" || a.status === "refuzat") && (
                  <div className="mt-1 text-sm text-slate-700">
                    {a.added_by_admin ? "Dat" : a.status === "aprobat" ? "Aprobat" : "Refuzat"}{a.decided_by_name ? ` de ${a.decided_by_name}` : ""}
                    {a.decided_at ? `, ${prettyDate(advanceDate({ ...a, created_at: a.decided_at }, tz))}` : ""}
                    {a.admin_note ? <> — „{a.admin_note}”</> : null}
                  </div>
                )}
              </div>
              <StatusBadge s={ADVANCE_STATUS[a.status]} />
              {a.status === "in_asteptare" && (
                <Button size="sm" variant="ghost" onClick={() => cancel(a)}><X className="h-4 w-4" />Anulează</Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
