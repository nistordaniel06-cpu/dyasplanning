import type { Metadata } from "next";
import Image from "next/image";
import { Banknote, CalendarDays, CarFront, CheckCheck, Clock, Hammer, MessageCircle, Palmtree, Wallet } from "lucide-react";
import { Referral } from "./Referral";
import { DemoPlayer } from "./DemoPlayer";

// Pagina publică de prezentare (fără cont). Datele din capturi sunt fictive.
const TITLE = "Vezi cine lucrează azi pe fiecare șantier · DYAS Planning";
const DESCRIPTION = "Demonstrație de 1 minut: împarți oamenii pe două șantiere, dai fiecăruia sarcina lui și verifici seara orele pe fiecare lucrare. De pe telefon.";
const VIDEO = "/prezentare/dyas-planning-demo.mp4";
const DURATION = "1 min"; // filmul are 62 de secunde
const WA_TEXT = "Bună! Am văzut demonstrația DYAS Planning și aș vrea să discutăm despre folosirea aplicației în firma mea.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://dyasplanning.vercel.app"),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/prezentare" },
  openGraph: {
    type: "website", locale: "ro_RO", url: "/prezentare", siteName: "DYAS Planning", title: "Vezi cine lucrează azi pe fiecare șantier.", description: DESCRIPTION,
    images: [{ url: "/prezentare/og.jpg", width: 1200, height: 630, alt: "Planul zilei în DYAS Planning: două șantiere, trei oameni, fiecare cu sarcina lui" }],
    videos: [{ url: "/prezentare/dyas-pe-santier.mp4?v=2", type: "video/mp4", width: 540, height: 960 }],
  },
  twitter: { card: "summary_large_image", title: "Vezi cine lucrează azi pe fiecare șantier.", description: DESCRIPTION, images: ["/prezentare/og.jpg"] },
};

/** Numărul de WhatsApp de vânzări, doar cifre, cu prefixul țării (ex. 40722123456) — din NEXT_PUBLIC_SALES_WHATSAPP. */
function salesLink(): string | null {
  const n = (process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "").replace(/\D/g, "");
  return n.length >= 8 ? `https://wa.me/${n}?text=${encodeURIComponent(WA_TEXT)}` : null;
}

const ROLES = [
  { video: "/prezentare/dyas-planning-angajati.mp4", poster: "/prezentare/coperta-angajati.jpg", duration: "42 s", who: "Pentru angajați",
    title: "Andrei știe unde lucrează și ce are de făcut", label: "Film pentru angajați",
    points: ["Dimineața vede lucrarea, ora și misiunea lui.", "Notează lucrul extra cerut de client, cu poză.", "Seara își trimite orele din telefon."] },
  { video: "/prezentare/dyas-planning-sefi-de-echipa.mp4", poster: "/prezentare/coperta-sefi.jpg", duration: "44 s", who: "Pentru șefii de echipă",
    title: "Mihai ține ordinea pe șantier", label: "Film pentru șefi de echipă",
    points: ["Vede cine din echipă lucrează azi și unde.", "Actualizează progresul fiecărei sarcini.", "Corectează și validează orele echipei, cu motiv."] },
];

const FEATURES = [
  { icon: CalendarDays, title: "Planning pe șantiere", text: "Cine merge unde, la ce oră și ce are de făcut. Copiezi o săptămână întreagă dintr-un clic." },
  { icon: Clock, title: "Pontaj din telefon", text: "Fiecare își trimite orele din telefon. Rămâne programul stabilit de tine: 8h, nu 7h53." },
  { icon: CheckCheck, title: "Validare de seară", text: "Primești seara o notificare și aprobi orele întregii echipe dintr-un clic." },
  { icon: Palmtree, title: "Concedii și medical", text: "Cine lipsește trece în concediu sau medical, fără să refaci planul." },
  { icon: Banknote, title: "Avansuri", text: "Angajații cer avans din aplicație, tu aprobi sau refuzi. Le poți trece și pe cele date cash." },
  { icon: Wallet, title: "Salarii pentru contabil", text: "La final de lună: ore normale, suplimentare, weekend, concedii și avansuri, în Excel." },
  { icon: CarFront, title: "Mașini și foi de parcurs", text: "Șoferul alege mașina, notează km la plecare și la sosire, cu mementouri pentru combustibil." },
  { icon: Hammer, title: "Lucrări extra cu poză", text: "Ce cere clientul în plus se notează pe loc, cu poză, ca să nu se piardă la decont." },
];

const START = [
  { title: "Îți faci firma", text: "Adaugi lucrările și oamenii. Fiecare angajat primește un cod de acces și intră cu telefonul." },
  { title: "Faci planul", text: "Pui oamenii pe șantiere, pe zile, cu sarcina fiecăruia. Ei primesc notificare." },
  { title: "Seara verifici", text: "Aprobi orele, iar la final de lună descarci raportul de salarii." },
];

const STEPS = [
  { img: "/prezentare/ecran-1-planul-zilei.jpg", title: "Dimineața: cine merge unde?", text: "Vezi pe un singur ecran fiecare șantier și oamenii trimiși acolo azi — Elena la Grozăvești, Andrei și Mihai în Militari." },
  { img: "/prezentare/ecran-2-sarcini.jpg", title: "Pe șantier: cine ce face?", text: "Pe aceeași lucrare, fiecare om primește sarcina lui: Andrei montează pereții de gips-carton, Mihai pregătește instalația electrică." },
  { img: "/prezentare/ecran-3-validare.jpg", title: "Seara: câte ore, pe ce lucrare?", text: "Vezi orele fiecăruia pe lucrarea lui, corectezi dacă e cazul și validezi ziua cu un clic." },
];

export default function PrezentarePage() {
  const wa = salesLink();
  return (
    <main data-no-i18n className="min-h-dvh bg-white text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-5 pt-5">
        <img src="/icon.svg" alt="" width={40} height={40} />
        <span className="text-lg font-extrabold tracking-tight">DYAS Planning</span>
      </header>

      <section className="mt-5 bg-[#132323] text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-5 py-8 sm:grid-cols-[1fr_290px] sm:py-12">
          <div><p className="font-bold text-orange-300">Pentru firme de construcții</p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-6xl">„Eu unde merg azi?”</h1>
          <p className="mt-4 max-w-lg text-lg text-slate-200">Două șantiere, trei oameni. Dimineața le dai planul pe telefon. Seara vezi orele lucrate de fiecare.</p>
          <a href="#demonstratie" className="mt-5 inline-block rounded-xl bg-white px-5 py-3 font-bold text-slate-900">Cere o demonstrație</a>
          <a href="/prezentare/dyas-pe-santier.mp4?v=2" download className="ml-4 inline-block py-3 text-sm text-orange-200 underline">Descarcă filmul</a></div>
          <video className="mx-auto aspect-[9/16] w-full max-w-[290px] rounded-2xl" controls playsInline preload="none" poster="/prezentare/coperta-santier.jpg" aria-label="O zi pe șantier în 32 de secunde, cu text în română și muzică"><source src="/prezentare/dyas-pe-santier.mp4?v=2" type="video/mp4" /></video>
        </div>
      </section>
      <Referral />
      <details className="mx-auto max-w-5xl px-5 py-5"><summary className="cursor-pointer font-bold">Vezi demonstrația completă · 1 minut</summary>
        <DemoPlayer src={VIDEO} poster="/prezentare/coperta.jpg" duration={DURATION} /></details>
      {/* O zi cu DYAS Planning */}
      <section className="bg-orange-50/60 py-12">
        <div className="mx-auto max-w-5xl px-5">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">O zi cu DYAS Planning</h2>
          <p className="mt-2 text-slate-700">Luni, două șantiere, o singură echipă. Capturi din aplicație, cu date de exemplu.</p>
          <ol className="mt-8 grid gap-10 sm:grid-cols-3 sm:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.img}>
                <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[2rem] border-[6px] border-slate-900 bg-slate-900 shadow-xl">
                  <Image src={s.img} alt={s.title} width={780} height={1689} className="h-auto w-full" unoptimized />
                </div>
                <h3 className="mt-5 text-lg font-bold"><span className="mr-2 text-orange-700">{i + 1}.</span>{s.title}</h3>
                <p className="mt-1 leading-relaxed text-slate-700">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Câte un film pentru fiecare rol */}
      <section className="mx-auto max-w-5xl px-5 py-12">
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Și pentru oamenii din echipă</h2>
        <p className="mt-2 text-slate-700">Fiecare vede în aplicație doar ce îi trebuie. Două filme scurte, filmate pe telefon, cu date de exemplu.</p>
        <div className="mt-8 grid gap-12 sm:grid-cols-2 sm:gap-8">
          {ROLES.map((r) => (
            <article key={r.video}>
              <p className="text-sm font-bold uppercase tracking-wide text-orange-700">{r.who}</p>
              <h3 className="mt-1 text-xl font-bold">{r.title}</h3>
              <ul className="mt-3 space-y-1.5 text-slate-700">
                {r.points.map((p) => <li key={p} className="flex gap-2"><span aria-hidden className="text-orange-600">✓</span>{p}</li>)}
              </ul>
              <div className="mt-5"><DemoPlayer src={r.video} poster={r.poster} duration={r.duration} label={r.label} ariaLabel={`${r.who}: ${r.title}`} vertical /></div>
            </article>
          ))}
        </div>
      </section>

      {/* Tot ce face aplicația */}
      <section className="bg-slate-50 py-12">
        <div className="mx-auto max-w-5xl px-5">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Ce face aplicația, pe scurt</h2>
          <p className="mt-2 text-slate-700">Totul pe telefon, pentru patron, șefi de echipă și angajați.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <f.icon className="h-7 w-7 text-orange-600" aria-hidden />
                <h3 className="mt-3 font-bold">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cum începi */}
      <section className="mx-auto max-w-5xl px-5 py-12">
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Cum începi</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {START.map((x, i) => (
            <li key={x.title} className="rounded-2xl border border-orange-200 bg-orange-50/60 p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-600 text-lg font-bold text-white" aria-hidden>{i + 1}</span>
              <h3 className="mt-3 font-bold">{x.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{x.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Încheiere */}
      <section className="mx-auto max-w-5xl px-5 py-14 text-center">
        <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Cum ar arăta planul de mâine pentru echipa ta?</h2>
        <p className="mx-auto mt-3 max-w-xl text-slate-700">Îți arătăm aplicația pe lucrările și oamenii firmei tale.</p>
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer"
            className="mt-7 inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-orange-600 px-6 py-4 text-lg font-bold text-white shadow-lg shadow-orange-600/25 sm:w-auto">
            <MessageCircle className="h-6 w-6" aria-hidden />Cere o demonstrație pentru firma mea
          </a>
        ) : (
          <a href="#demonstratie" className="mt-6 inline-block rounded-xl bg-orange-700 px-5 py-3 font-bold text-white">Cere o demonstrație</a>
        )}
        {wa && <p className="mt-4 text-sm text-slate-500">Se deschide WhatsApp cu mesajul pregătit.</p>}
      </section>

      <footer className="border-t border-slate-100 py-6 text-center text-sm text-slate-500">DYAS Planning · planificare și pontaj pentru construcții</footer>
    </main>
  );
}
