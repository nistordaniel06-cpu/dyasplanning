"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export function Referral() {
  const [partner, setPartner] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  useEffect(() => {
    const link = new URL("/prezentare", window.location.origin);
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(ref)) {
      link.searchParams.set("ref", ref);
      setPartner(ref);
    }
    setUrl(link.href);
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "busy") return;
    const data = new FormData(e.currentTarget);
    setState("busy");
    try {
      const { error } = await supabase().rpc("request_presentation", {
        p_company: data.get("company"), p_phone: data.get("phone"), p_partner: partner,
      });
      setState(error ? "error" : "done");
    } catch { setState("error"); }
  }
  return <section id="demonstratie" className="mx-auto max-w-2xl px-5 py-12">
    <h2 className="text-3xl font-extrabold">Cum ar arăta ziua echipei tale?</h2>
    <p className="mt-2 text-slate-600">Lasă-ne un număr și te contactăm pentru o demonstrație.</p>
    {state === "done" ? <p role="status" className="mt-5 rounded-xl bg-green-50 p-4">Am primit cererea pentru demonstrație.</p> :
    <form onSubmit={submit} className="mt-5 grid gap-4">
      <label className="font-semibold">Numele firmei<input name="company" required minLength={2} maxLength={120} className="mt-1 block w-full rounded-xl border p-3" autoComplete="organization" /></label>
      <label className="font-semibold">Telefon<input name="phone" type="tel" required pattern="[+]?[0-9]{8,15}" title="8–15 cifre, opțional cu + la început" placeholder="07xxxxxxxx" autoComplete="tel" className="mt-1 block w-full rounded-xl border p-3" /></label>
      <button disabled={state === "busy"} className="rounded-xl bg-orange-700 p-3 font-bold text-white">{state === "busy" ? "Se trimite…" : "Vreau să fiu contactat"}</button>
      {state === "error" && <p role="alert">Cererea nu a ajuns. Verifică numele firmei și telefonul, apoi încearcă din nou.</p>}
    </form>}
    <div className="mt-10 border-t pt-6"><h3 className="text-xl font-bold">Cunoști pe cineva cu o echipă pe șantier?</h3>
      <p className="my-2 text-slate-600">Trimite-i filmul împreună cu linkul de prezentare.{partner && " Linkul păstrează recomandarea."}</p>
      {url && <a className="font-bold text-green-800 underline" target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text="+encodeURIComponent("Uite cum poți împărți oamenii pe șantiere și verifica orele seara. Filmul are 32 de secunde. "+url)}>Trimite linkul pe WhatsApp</a>}
    </div>
  </section>;
}
