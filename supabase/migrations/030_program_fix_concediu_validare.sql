-- 030: (1) Orele angajatului urmează programul din planning (fără 8h12 / 7h53).
--      (2) Omul care lipsește din plan se mută în concediu / medical (în loc să fie șters).
--      (3) Adminul confirmă orele din plan pentru cei care nu le-au trimis.
--      (4) În fiecare seară, administratorul primește cererea de validare a zilei.

-- ================= (1) Orele după program =================
alter table time_entries add column if not exists clock_started_at timestamptz;  -- ora reală apăsată de angajat (informativ)
alter table time_entries add column if not exists clock_ended_at timestamptz;

create or replace function round_half_hour(t timestamptz) returns timestamptz language sql immutable as $$
  select to_timestamp(round(extract(epoch from t) / 1800) * 1800)
$$;

create or replace function time_entries_follow_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text; a record; s timestamptz := new.started_at; e timestamptz := new.ended_at; dur int;
begin
  -- doar când angajatul își pune singur orele; adminul și șeful de echipă (validare / corectare) scriu exact ce aleg
  if auth.uid() is null or app_is_admin()
     or coalesce(current_setting('app.leader_review', true), '') = 'on'
     or coalesce(current_setting('app.correction', true), '') = 'on'
     or coalesce(current_setting('app.flagging', true), '') = 'on'
     or new.employee_id is distinct from app_employee_id() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.started_at is not distinct from old.started_at and new.ended_at is not distinct from old.ended_at
     and new.break_minutes is not distinct from old.break_minutes and new.project_id is not distinct from old.project_id then
    return new;
  end if;
  tz := coalesce((select timezone from companies where id = new.company_id), 'Europe/Bucharest');

  select x.id, x.starts_at, x.ends_at, x.break_minutes into a
  from assignments x
  where x.employee_id = new.employee_id and x.status <> 'anulata'
    and (x.id = new.assignment_id
         or (x.project_id = new.project_id and (x.starts_at at time zone tz)::date = (new.started_at at time zone tz)::date))
  order by (x.id = new.assignment_id) desc nulls last, abs(extract(epoch from x.starts_at - new.started_at))
  limit 1;

  if found and not exists (
      select 1 from time_entries t where t.employee_id = new.employee_id and t.status <> 'respins' and t.id is distinct from new.id
        and tstzrange(t.started_at, t.ended_at, '[)') && tstzrange(a.starts_at, a.ends_at, '[)')) then
    -- programul pus de administrator rămâne cel bun; ora apăsată de angajat se păstrează doar ca informație
    new.started_at := a.starts_at; new.ended_at := a.ends_at; new.break_minutes := a.break_minutes;
    if new.assignment_id is null then new.assignment_id := a.id; end if;
  else
    -- fără program în planning: rotunjim la jumătate de oră (8:00, 8:30 …), nu 7:53 sau 16:12
    new.started_at := round_half_hour(new.started_at);
    new.ended_at := round_half_hour(new.ended_at);
    if new.ended_at <= new.started_at then new.ended_at := new.started_at + interval '30 minutes'; end if;
    dur := (extract(epoch from (new.ended_at - new.started_at)) / 60)::int;
    if new.break_minutes >= dur then new.break_minutes := 0; end if;
  end if;
  if s is distinct from new.started_at or e is distinct from new.ended_at then
    new.clock_started_at := s; new.clock_ended_at := e;
  end if;
  return new;
end $$;
drop trigger if exists trg_a_time_entries_follow_plan on time_entries;
create trigger trg_a_time_entries_follow_plan before insert or update on time_entries
  for each row execute function time_entries_follow_plan();

-- „Am început” după o tură închisă: tura precedentă are acum orele din program / rotunjite
create or replace function clock_in(p_project uuid, p_task uuid default null, p_assignment uuid default null,
  p_lat double precision default null, p_lon double precision default null, p_accuracy int default null, p_address text default null,
  p_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := app_employee_id(); cid uuid := app_company_id(); id uuid; started timestamptz; prev time_entries%rowtype;
begin
  if me is null or cid is null then raise exception 'Contul nu este legat de o fișă de angajat.' using errcode = '42501'; end if;
  if not exists (select 1 from projects where projects.id = p_project and company_id = cid) then
    raise exception 'Lucrarea nu aparține acestei firme.' using errcode = '42501';
  end if;
  if p_task is not null and not exists (select 1 from tasks where tasks.id = p_task and project_id = p_project) then p_task := null; end if;
  if p_assignment is not null and not exists (select 1 from assignments a where a.id = p_assignment and a.employee_id = me) then p_assignment := null; end if;
  if exists (select 1 from time_clocks where employee_id = me) then
    raise exception 'Ai deja o tură începută. Apasă „Am terminat” mai întâi.' using errcode = '23505';
  end if;
  started := clock_time(p_at);
  select * into prev from time_entries t
   where t.employee_id = me and t.status <> 'respins' and t.started_at <= started
     and greatest(t.ended_at, coalesce(t.clock_ended_at, t.ended_at)) > started
   order by t.ended_at desc limit 1;
  if found then
    -- orele salvate urmează programul / sunt rotunjite: contează ora reală la care a apăsat „Am terminat”
    if coalesce(prev.clock_ended_at, prev.ended_at) - started <= interval '2 minutes' then started := prev.ended_at;
    else raise exception 'Ai deja un pontaj până la %. Modifică-l sau începe după această oră.',
      to_char(prev.ended_at at time zone coalesce((select timezone from companies where companies.id = cid), 'Europe/Bucharest'), 'HH24:MI') using errcode = '23P01';
    end if;
  end if;
  insert into time_clocks(company_id, employee_id, project_id, task_id, assignment_id, started_at, start_lat, start_lon, start_accuracy, start_address)
  values (cid, me, p_project, p_task, p_assignment, started, p_lat, p_lon, p_accuracy, left(p_address, 300))
  returning time_clocks.id into id;
  return id;
end $$;

-- ================= (2) Lipsește din plan → concediu / medical =================
create or replace function move_to_absence(p_employee uuid, p_date date, p_type absence_type, p_until date default null, p_note text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  cid uuid := app_company_id(); tz text; fin date := coalesce(p_until, p_date); n int; nm text; uid uuid;
begin
  if not app_is_admin() then raise exception 'Doar administratorul firmei poate trece pe cineva în concediu.' using errcode = '42501'; end if;
  if p_date is null or fin < p_date then raise exception 'Alege corect zilele.' using errcode = '22023'; end if;
  if fin - p_date > 366 then raise exception 'Perioada e prea lungă.' using errcode = '22023'; end if;
  select full_name, user_id into nm, uid from employees where id = p_employee and company_id = cid;
  if not found then raise exception 'Angajatul nu există.' using errcode = 'P0002'; end if;
  tz := coalesce((select timezone from companies where id = cid), 'Europe/Bucharest');
  if exists (select 1 from absences where employee_id = p_employee and start_date <= fin and end_date >= p_date) then
    raise exception '% are deja o absență în aceste zile. Verific-o pe pagina angajatului.', nm using errcode = '23505';
  end if;
  if exists (select 1 from time_entries where employee_id = p_employee and status = 'aprobat'
             and (started_at at time zone tz)::date between p_date and fin) then
    raise exception '% are ore aprobate în aceste zile. Șterge-le sau corectează-le întâi.', nm using errcode = '22023';
  end if;
  -- orele netrimise / neaprobate din zilele de absență nu mai au sens
  delete from time_entries where employee_id = p_employee and status <> 'aprobat'
    and (started_at at time zone tz)::date between p_date and fin;
  -- alocările rămân în istoric, dar anulate (nu mai trebuie șterse de mână)
  update assignments set status = 'anulata'
   where employee_id = p_employee and status <> 'anulata' and (starts_at at time zone tz)::date between p_date and fin;
  get diagnostics n = row_count;
  insert into absences(company_id, employee_id, type, start_date, end_date, note)
  values (cid, p_employee, p_type, p_date, fin, nullif(left(trim(coalesce(p_note, '')), 300), ''));
  if uid is not null then
    begin
      perform notify_users(cid, array[uid],
        case p_type when 'medical' then 'Ai fost trecut în concediu medical' when 'concediu' then 'Ai fost trecut în concediu' else 'Ai fost trecut ca absent' end,
        case when fin = p_date then to_char(p_date, 'DD.MM.YYYY') else to_char(p_date, 'DD.MM') || ' – ' || to_char(fin, 'DD.MM.YYYY') end,
        '/program', 'absenta', true);
    exception when others then null;
    end;
  end if;
  return n;
end $$;
revoke all on function move_to_absence(uuid, date, absence_type, date, text) from public, anon;
grant execute on function move_to_absence(uuid, date, absence_type, date, text) to authenticated;

-- ================= (3) Confirmă orele din plan =================
-- Pentru cei programați într-o zi care nu și-au trimis orele: se pun exact orele din planning.
create or replace function fill_day_from_plan(p_date date, p_employee uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  cid uuid := app_company_id(); adm boolean := app_is_admin(); tz text; a record; n int := 0;
begin
  if cid is null or not (adm or app_role() = 'sef_echipa') then raise exception 'Nu ai drept să validezi programul.' using errcode = '42501'; end if;
  tz := coalesce((select timezone from companies where id = cid), 'Europe/Bucharest');
  for a in
    select x.* from assignments x
    where x.company_id = cid and x.status <> 'anulata' and (x.starts_at at time zone tz)::date = p_date
      and (p_employee is null or x.employee_id = p_employee)
      and (adm or x.employee_id in (select app_led_employee_ids()))
      and not exists (select 1 from absences ab where ab.employee_id = x.employee_id and p_date between ab.start_date and ab.end_date)
      and not exists (select 1 from time_entries t where t.employee_id = x.employee_id and t.status <> 'respins'
                      and (t.started_at at time zone tz)::date = p_date)
    order by x.employee_id, x.starts_at
  loop
    perform set_config('app.leader_review', case when adm then 'off' else 'on' end, true);
    insert into time_entries(company_id, employee_id, project_id, task_id, assignment_id, started_at, ended_at, break_minutes, notes,
      status, validated_by, validated_at, validated_role)
    values (cid, a.employee_id, a.project_id, a.task_id, a.id, a.starts_at, a.ends_at, a.break_minutes, 'Confirmat din planning',
      case when adm then 'aprobat'::time_entry_status else 'trimis'::time_entry_status end, auth.uid(), now(),
      case when adm then 'admin' else 'sef_echipa' end);
    n := n + 1;
  end loop;
  perform set_config('app.leader_review', 'off', true);
  return n;
end $$;
revoke all on function fill_day_from_plan(date, uuid) from public, anon;
grant execute on function fill_day_from_plan(date, uuid) to authenticated;

-- ================= (4) Cererea de validare de seară =================
alter table companies add column if not exists day_review_hour smallint default 19;
alter table companies drop constraint if exists companies_day_review_hour_chk;
alter table companies add constraint companies_day_review_hour_chk check (day_review_hour is null or day_review_hour between 0 and 23);
alter table companies add column if not exists day_review_sent date;

create or replace function day_review_tick() returns int
language plpgsql security definer set search_path = public as $$
declare
  c record; tz text; loc timestamp; d date; planned int; sent int; pending int; missing int; mins int; n int := 0; body text;
begin
  for c in select * from companies where day_review_hour is not null and coalesce(status, 'activ') <> 'suspendat' loop
    tz := coalesce(c.timezone, 'Europe/Bucharest');
    loc := now() at time zone tz; d := loc::date;
    if extract(hour from loc)::int <> c.day_review_hour or c.day_review_sent is not distinct from d then continue; end if;
    update companies set day_review_sent = d where id = c.id;

    select count(distinct x.employee_id) into planned from assignments x
     where x.company_id = c.id and x.status <> 'anulata' and (x.starts_at at time zone tz)::date = d;
    select count(distinct t.employee_id), coalesce(sum(t.worked_minutes), 0) into sent, mins from time_entries t
     where t.company_id = c.id and t.status <> 'respins' and (t.started_at at time zone tz)::date = d;
    select count(*) into pending from time_entries t
     where t.company_id = c.id and t.status in ('ciorna', 'trimis') and (t.started_at at time zone tz)::date = d;
    select count(distinct x.employee_id) into missing from assignments x
     where x.company_id = c.id and x.status <> 'anulata' and (x.starts_at at time zone tz)::date = d
       and not exists (select 1 from absences ab where ab.employee_id = x.employee_id and d between ab.start_date and ab.end_date)
       and not exists (select 1 from time_entries t where t.employee_id = x.employee_id and t.status <> 'respins'
                       and (t.started_at at time zone tz)::date = d);
    if planned = 0 and sent = 0 then continue; end if;
    if pending = 0 and missing = 0 then continue; end if;  -- totul e deja validat

    body := sent || case when sent = 1 then ' angajat a trimis ' else ' angajați au trimis ' end
      || trim(to_char(mins / 60.0, 'FM9990.0')) || ' ore'
      || case when pending > 0 then ' · ' || pending || ' de validat' else '' end
      || case when missing > 0 then ' · ' || missing || ' fără ore' else '' end;
    begin
      perform notify_users(c.id,
        array(select m.user_id from memberships m where m.company_id = c.id and m.role = 'admin'),
        'Validează programul de azi', body, '/validare?date=' || to_char(d, 'YYYY-MM-DD'), 'validare', true);
      n := n + 1;
    exception when others then null;
    end;
  end loop;
  return n;
end $$;
revoke execute on function day_review_tick() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'dyas_day_review';
    perform cron.schedule('dyas_day_review', '*/10 * * * *', 'select public.day_review_tick()');
  end if;
end $$;

notify pgrst, 'reload schema';
