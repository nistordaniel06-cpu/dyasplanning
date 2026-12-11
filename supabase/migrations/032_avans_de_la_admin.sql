-- 032: administratorul trece singur un avans dat unui angajat (direct aprobat) și poate șterge un avans greșit.
alter table salary_advances add column if not exists added_by_admin boolean not null default false;

create or replace function admin_add_salary_advance(p_employee uuid, p_amount numeric, p_date date default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid := app_company_id(); rid uuid; nm text; cur text; uid uuid; tz text; d date;
begin
  if not app_is_admin() then raise exception 'Doar administratorul firmei poate adăuga avansuri.' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Scrie o sumă mai mare decât 0.' using errcode = '22023'; end if;
  if p_amount > 1000000 then raise exception 'Suma e prea mare.' using errcode = '22023'; end if;
  select user_id into uid from employees where id = p_employee and company_id = cid;
  if not found then raise exception 'Angajatul nu există.' using errcode = 'P0002'; end if;
  select currency, coalesce(timezone, 'Europe/Bucharest') into cur, tz from companies where id = cid;
  d := coalesce(p_date, (now() at time zone tz)::date);
  if d > (now() at time zone tz)::date + 31 or d < (now() at time zone tz)::date - 400 then
    raise exception 'Alege o dată din ultimul an.' using errcode = '22023';
  end if;
  select coalesce(m.display_name, e.full_name, 'Administrator') into nm
    from memberships m left join employees e on e.id = m.employee_id where m.user_id = auth.uid() limit 1;
  insert into salary_advances(company_id, employee_id, amount, currency, reason, status, admin_note, decided_by, decided_by_name, decided_at, created_at, added_by_admin)
  values (cid, p_employee, round(p_amount, 2), coalesce(cur, 'lei'), null, 'aprobat', nullif(left(trim(coalesce(p_note, '')), 300), ''),
          auth.uid(), coalesce(nm, 'Administrator'), now(), (d + time '12:00') at time zone tz, true)
  returning id into rid;
  if uid is not null then
    perform notify_users(cid, array[uid], 'Avans primit 💶',
      trim(to_char(round(p_amount, 2), 'FM999G999G990D00')) || ' ' || coalesce(cur, 'lei') || ' · ' || to_char(d, 'DD.MM.YYYY')
        || coalesce(' · ' || nullif(left(trim(coalesce(p_note, '')), 120), ''), ''),
      '/avans', 'avans', true);
  end if;
  return rid;
end $$;

create or replace function delete_salary_advance(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app_is_admin() then raise exception 'Doar administratorul firmei poate șterge avansuri.' using errcode = '42501'; end if;
  delete from salary_advances where id = p_id and company_id = app_company_id();
  if not found then raise exception 'Avansul nu există.' using errcode = 'P0002'; end if;
end $$;

revoke all on function admin_add_salary_advance(uuid, numeric, date, text) from public, anon;
revoke all on function delete_salary_advance(uuid) from public, anon;
grant execute on function admin_add_salary_advance(uuid, numeric, date, text) to authenticated;
grant execute on function delete_salary_advance(uuid) to authenticated;
notify pgrst, 'reload schema';
