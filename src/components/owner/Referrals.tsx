"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useQuery, must } from "@/lib/useQuery";
export function Referrals() {
  const partners = useQuery(async () => must(await supabase().from("presentation_partners").select("name,code").order("name")), []);
  const requests = useQuery(async () => must(await supabase().from("presentation_requests").select("id,company,phone,partner,created_at").order("created_at",{ascending:false}).limit(150)), []);
  const [name,setName] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function create(e:React.FormEvent) {
    e.preventDefault(); setBusy(true);setError("");
    try {
      must(await supabase().from("presentation_partners").insert({name:name.trim()}));
      setName(""); await partners.reload();
    } catch {setError("Linkul nu a putut fi creat.");} finally {setBusy(false);}
  }
  return <section className="space-y-5 rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Recomandări</h2>
    <form onSubmit={create} className="flex flex-wrap gap-2"><input aria-label="Numele promotorului" placeholder="Numele promotorului" className="rounded-lg border p-2" required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
    <button disabled={busy} className="rounded-lg bg-orange-700 p-2 text-white">Creează link personal</button></form>
    {(error || partners.error || requests.error) && <p role="alert">{error || partners.error || requests.error}</p>}
    {partners.data?.map(p => {const url=new URL("/prezentare",location.origin);url.searchParams.set("ref",p.code);
      return <div key={p.code}><strong>{p.name}</strong><input aria-label={"Link "+p.name} readOnly value={url.href} onFocus={e=>e.target.select()} className="block w-full rounded border p-2 text-sm"/>
      <a target="_blank" rel="noopener noreferrer" className="text-green-800 underline" href={"https://wa.me/?text="+encodeURIComponent("Acesta este linkul tău personal DYAS Planning. Trimite-l firmelor cărora le recomanzi aplicația. "+url.href)}>Trimite promotorului pe WhatsApp</a></div>;})}
    <h3 className="font-bold">Ultimele cereri de demonstrație</h3>
    <button className="underline" onClick={()=>void requests.reload()}>Actualizează</button>
    {requests.data?.length===0 && <p>Nu ai primit încă cereri.</p>}
    {requests.data?.map(r=><div key={r.id} className="border-t pt-2"><strong>{r.company}</strong> · <a href={"tel:"+r.phone}>{r.phone}</a><p className="text-sm">{new Date(r.created_at).toLocaleDateString("ro-RO")} · {r.partner ? partners.data?.find(p=>p.code===r.partner)?.name ?? "Prin partener" : "Cerere directă"}</p></div>)}
  </section>;
}
