"use client";
// Proprietar › Demo clienți: linkul paginii de prezentare, mesajul gata de trimis, cod QR și filmele de descărcat.
import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, MessageCircle, QrCode } from "lucide-react";
import { Button, Card, Field, Textarea } from "@/components/ui";

const PATH = "/prezentare";
const VIDEOS = [
  { file: "/prezentare/dyas-planning-demo.mp4", label: "Film pentru patron (1 min, orizontal)" },
  { file: "/prezentare/dyas-planning-angajati.mp4", label: "Film pentru angajați (42 s, vertical)" },
  { file: "/prezentare/dyas-planning-sefi-de-echipa.mp4", label: "Film pentru șefi de echipă (44 s, vertical)" },
];

export function demoMessage(link: string) {
  return `Bună ziua! Vă trimit pe scurt DYAS Planning, aplicația cu care o firmă de construcții își organizează oamenii de pe telefon:

• Planning: cine merge pe ce șantier, la ce oră și ce are de făcut. Fiecare angajat vede pe telefon unde lucrează azi.
• Pontaj fără hârtii: angajații își trimit orele din telefon, iar programul rămâne cel stabilit de dumneavoastră.
• Validare zilnică: seara primiți notificare și aprobați orele echipei dintr-un clic.
• Concedii și absențe: cine lipsește trece în concediu sau medical, fără să refaceți planul.
• Avansuri și salarii: la final de lună aveți raportul de salarii (ore, suplimentare, weekend, avansuri) în Excel pentru contabil.
• Mașini: foaie de parcurs cu km și mementouri pentru combustibil.
• Lucrări extra: ce cere clientul în plus, notat cu poză pe loc.

Demonstrația (1 minut): ${link}

Dacă vă interesează, vă arăt cum ar arăta pentru echipa dumneavoastră.`;
}

export function DemoTab() {
  const [origin, setOrigin] = useState("https://dyasplanning.vercel.app");
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const link = `${origin}${PATH}`;
  const [msg, setMsg] = useState<string | null>(null);
  const text = msg ?? demoMessage(link);
  const [copied, setCopied] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    import("qrcode").then((Q) => Q.toDataURL(link, { width: 480, margin: 1, color: { dark: "#0f172a", light: "#ffffff" } }))
      .then((u) => { if (alive) setQr(u); }).catch(() => {});
    return () => { alive = false; };
  }, [link]);

  async function copy(what: string, value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(null), 2000); } catch { /* fără clipboard */ }
  }
  const CopyIcon = ({ k }: { k: string }) => copied === k ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />;

  return (
    <div className="space-y-5">
      <Card title="Pagina de prezentare">
        <p className="text-sm text-slate-600">Pagina publică pe care o trimiți patronilor de firme: se deschide fără cont, pe orice telefon, cu filmele demonstrative.</p>
        <div className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900">{link}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={PATH} target="_blank" rel="noopener noreferrer"><Button variant="primary"><ExternalLink className="h-4 w-4" />Deschide pagina</Button></a>
          <Button onClick={() => copy("link", link)}><CopyIcon k="link" />{copied === "link" ? "Copiat" : "Copiază linkul"}</Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Button><MessageCircle className="h-4 w-4" />Trimite pe WhatsApp</Button></a>
        </div>
      </Card>

      <Card title="Mesajul pentru patroni">
        <Field label="Îl poți modifica înainte să-l trimiți" hint="Butonul „Trimite pe WhatsApp” de mai sus trimite exact textul de aici.">
          <Textarea data-no-i18n rows={14} value={text} onChange={(e) => setMsg(e.target.value)} />
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => copy("msg", text)}><CopyIcon k="msg" />{copied === "msg" ? "Copiat" : "Copiază mesajul"}</Button>
          {msg != null && <Button variant="ghost" onClick={() => setMsg(null)}>Textul inițial</Button>}
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><QrCode className="h-5 w-5 text-orange-600" aria-hidden />Cod QR</span>}>
          <p className="text-sm text-slate-600">Când ești față în față cu patronul: îl scanează cu camera telefonului și deschide prezentarea.</p>
          {qr && (
            <div className="mt-3 flex flex-col items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Cod QR pentru pagina de prezentare" className="h-56 w-56 rounded-lg border border-slate-200" />
              <a href={qr} download="dyas-planning-prezentare-qr.png"><Button><Download className="h-4 w-4" />Descarcă codul QR</Button></a>
            </div>
          )}
        </Card>
        <Card title="Filmele, de trimis direct">
          <p className="text-sm text-slate-600">Le descarci și le trimiți pe WhatsApp ca video, dacă omul nu vrea să deschidă linkuri.</p>
          <ul className="mt-3 space-y-2">
            {VIDEOS.map((v) => (
              <li key={v.file} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span>{v.label}</span>
                <a href={v.file} download><Button size="sm"><Download className="h-4 w-4" />Descarcă</Button></a>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
