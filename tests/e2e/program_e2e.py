import re, json, subprocess
from playwright.sync_api import sync_playwright, expect
B="http://localhost:3000"; probs=[]
def ok(m): print("✓", m, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=__import__("os").environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def ctx(w=390,h=844,mobile=True):
        c=b.new_context(viewport={"width":w,"height":h}, is_mobile=mobile, has_touch=mobile, locale="ro-RO", timezone_id="Europe/Bucharest")
        c.add_init_script("try{localStorage.getItem('dyas.loc')||localStorage.setItem('dyas.loc','no:'+Date.now());localStorage.getItem('dyas.push')||localStorage.setItem('dyas.push','no:'+Date.now())}catch(e){}"); pg=c.new_page(); pg.set_default_timeout(15000)
        pg.on("pageerror", lambda e: probs.append(f"pageerror {e}"))
        pg.on("console", lambda m: m.type=="error" and not re.search(r"WebSocket|realtime|Failed to load resource", m.text) and probs.append(m.text))
        return pg
    def sql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","-d","dyas_e2e","-qtAc",q], check=True, capture_output=True, text=True).stdout.strip()
    a=ctx(1280,900,False)
    a.goto(B+"/firma-noua-5lo4x0")
    a.get_by_label("Email").fill("patron@firma.ro"); a.get_by_label("Parolă").fill("parola1234"); a.get_by_role("button", name="Creează cont").click()
    a.wait_for_url(re.compile("/onboarding")); a.get_by_role("tab", name="Înființez firma").click()
    a.get_by_label("Numele firmei").fill("Construct Test SRL"); a.get_by_label("Numele tău").fill("Dan Patron"); a.get_by_role("button", name="Creează firma").click()
    a.wait_for_url(re.compile("/dashboard"))
    a.goto(B+"/angajati"); a.get_by_role("button", name="Adaugă angajat").first.click()
    d=a.get_by_role("dialog"); d.get_by_label("Nume și prenume").fill("Ion Pop"); d.get_by_label(re.compile("^Telefon")).fill("0722 111 222")
    d.get_by_role("button", name="Adaugă angajat").click(); expect(d).to_be_hidden()
    a.goto(B+"/lucrari?nou=1"); d=a.get_by_role("dialog"); d.get_by_label("Nume lucrare").fill("Vila Otopeni"); d.get_by_label("Status").select_option("in_desfasurare")
    d.get_by_role("button", name="Adaugă lucrare").click(); a.wait_for_url(re.compile("/lucrari/"))
    a.get_by_role("link", name="Alocă angajați").click(); a.locator("button[aria-pressed]").filter(has_text="Ion Pop").click()
    a.get_by_role("button", name="Salvează alocările").click(); expect(a.get_by_role("heading", name="Alocări salvate")).to_be_visible()
    a.goto(B+"/angajati"); a.get_by_text("Ion Pop", exact=True).click()
    a.get_by_role("button", name="Acces în aplicație").click(); d=a.get_by_role("dialog"); d.get_by_role("button", name="Generează codul").click()
    code=d.locator("div.font-mono").inner_text().strip(); d.get_by_role("button", name="Gata").click()
    cid=sql("select id from companies where name='Construct Test SRL'")
    pid=sql(f"select id from projects where company_id='{cid}' and name='Vila Otopeni'")
    tzday="(now() at time zone 'Europe/Bucharest')::date"
    def at(h): return f"(({tzday} + time '{h}') at time zone 'Europe/Bucharest')"
    sql(f"update assignments set starts_at={at('08:00')}, ends_at={at('16:30')}, break_minutes=30 where company_id='{cid}'")
    for nm in ["Mihai Lipsă", "Elena Uitucă"]:
        sql(f"insert into employees(company_id, full_name) values ('{cid}', '{nm}')")
        sql(f"insert into assignments(company_id, employee_id, project_id, starts_at, ends_at, break_minutes) select '{cid}', id, '{pid}', {at('08:00')}, {at('17:00')}, 60 from employees where full_name='{nm}'")
    sql(f"insert into assignments(company_id, employee_id, project_id, starts_at, ends_at, break_minutes) select '{cid}', id, '{pid}', {at('08:00')} + interval '2 days', {at('17:00')} + interval '2 days', 60 from employees where full_name='Elena Uitucă'")
    # angajatul își pune orele 07:53–16:12 → rămâne programul 08:00–16:30
    i=ctx(); i.goto(B+"/login"); i.get_by_label("Număr de telefon").fill("0722 111 222"); i.get_by_label("Cod de acces").fill(code); i.get_by_role("button", name="Intră în aplicație").click()
    i.wait_for_url(re.compile("/astazi")); i.goto(B+"/pontaj")
    i.get_by_role("button", name="Adaugă ore lucrate").click(); d=i.get_by_role("dialog"); d.locator("select").nth(0).select_option(label="Vila Otopeni")
    d.get_by_label("Început").fill("07:53"); d.get_by_label("Sfârșit").fill("16:12"); d.get_by_label(re.compile("Pauze")).fill("0")
    d.get_by_role("button", name="Trimite pontaj").click(); expect(d).to_be_hidden()
    r=sql(f"select to_char(started_at at time zone 'Europe/Bucharest','HH24:MI')||'-'||to_char(ended_at at time zone 'Europe/Bucharest','HH24:MI')||'/'||worked_minutes from time_entries where company_id='{cid}'")
    assert r=="08:00-16:30/480", r; ok("angajatul pune 07:53–16:12, rămâne programul 08:00–16:30 = 8h fix")
    # validarea de seară
    a.goto(B+"/validare"); ion=a.locator("li").filter(has=a.get_by_text("Ion Pop", exact=True)).first
    expect(ion.get_by_text(re.compile("Apăsat pe telefon: 07:53–16:12"))).to_be_visible(); expect(ion.get_by_text("8h", exact=True).first).to_be_visible()
    a.on("dialog", lambda dlg: dlg.accept())
    mihai=a.locator("li").filter(has=a.get_by_text("Mihai Lipsă", exact=True)).first
    mihai.get_by_role("button", name="Bolnav").click(); expect(a.get_by_text("Mihai Lipsă e trecut în concediu medical.")).to_be_visible()
    assert sql(f"select count(*) from absences a join employees e on e.id=a.employee_id where e.full_name='Mihai Lipsă' and a.type='medical'")=="1"
    assert sql(f"select status from assignments a join employees e on e.id=a.employee_id where e.full_name='Mihai Lipsă'")=="anulata"; ok("omul lipsă e trecut bolnav, nu șters")
    a.get_by_role("button", name=re.compile("Pune orele din planning pentru cei fără ore")).click()
    expect(a.get_by_text("Programul din planning a fost confirmat și aprobate.")).to_be_visible()
    assert sql("select status||'/'||worked_minutes from time_entries t join employees e on e.id=t.employee_id where e.full_name='Elena Uitucă'")=="aprobat/480"; ok("orele din planning confirmate pentru cine nu le-a trimis")
    a.screenshot(path="shots/validare_program.png", full_page=True)
    # din planning: Elena lipsește poimâine → concediu
    a.goto(B+"/planning"); a.get_by_role("button", name="Înainte").click() if False else None
    sql(f"update companies set day_review_hour=extract(hour from now() at time zone 'Europe/Bucharest')::int, day_review_sent=null where id='{cid}'")
    sql("select day_review_tick()")
    a.goto(B+"/notificari"); expect(a.get_by_text("Validează programul de azi").first).to_be_visible(); ok("adminul primește seara „Validează programul de azi”")
    a.goto(B+"/setari"); a.get_by_label("Ora cererii de validare").select_option("18"); expect(a.get_by_text("Cererea de validare vine zilnic la 18:00.")).to_be_visible(); ok("ora cererii se alege din Setări")
    a.goto(B+"/angajati"); a.get_by_text("Elena Uitucă", exact=True).click(); a.get_by_role("button", name="Trece în concediu").click()
    d=a.get_by_role("dialog"); d.get_by_label("De la").fill(sql(f"select to_char({tzday}+2,'YYYY-MM-DD')")); d.get_by_label("Până la (inclusiv)").fill(sql(f"select to_char({tzday}+3,'YYYY-MM-DD')"))
    d.get_by_role("button", name="Salvează").click(); expect(d).to_be_hidden()
    assert sql("select a.status from assignments a join employees e on e.id=a.employee_id where e.full_name='Elena Uitucă' order by starts_at desc limit 1")=="anulata"; ok("„Trece în concediu” de pe pagina angajatului anulează și alocarea")
    print("PROBLEME:", probs or "niciuna"); b.close(); print("PROGRAM E2E COMPLET")
