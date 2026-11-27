-- Avans din salariu: angajatul cere, administratorul aprobă sau refuză.

alter table companies add column if not exists currency text not null default 'lei';
alter table companies drop constraint if exists companies_currency_chk;
alter table companies add constraint companies_currency_chk check (currency in ('lei', 'EUR'));

create table if not exists salary_advances (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  employee_id uuid not null references employees(id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0 and amount <= 1000000),
  currency text not null default 'lei',
  reason text check (reason is null or length(reason) <= 300),
  status text not null default 'in_asteptare' check (status in ('in_asteptare', 'aprobat', 'refuzat', 'anulat')),
  admin_note text check (admin_note is null or length(admin_note) <= 300),
  requested_by uuid default auth.uid(),
  decided_by uuid,
  decided_by_name text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_salary_advances_company on salary_advances(company_id, created_at desc);
create index if not exists idx_salary_advances_employee on salary_advances(employee_id, created_at desc);
drop trigger if exists trg_touch on salary_advances;
create trigger trg_touch before update on salary_advances for each row execute function touch_updated_at();

alter table salary_advances enable row level security;
revoke insert, update, delete on salary_advances from authenticated;
grant select on salary_advances to authenticated;
drop policy if exists salary_advances_select on salary_advances;
create policy salary_advances_select on salary_advances for select using (
  company_id = app_company_id() and (app_is_admin() or employee_id = app_employee_id()));

-- angajatul (sau șeful de echipă) cere un avans
create or replace function request_salary_advance(p_amount numeric, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare emp uuid := app_employee_id(); cid uuid := app_company_id(); rid uuid; nm text; cur text;
begin
  if emp is null or cid is null then raise exception 'Doar angajații pot cere avans.' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Scrie o sumă mai mare decât 0.' using errcode = '22023'; end if;
  if p_amount > 1000000 then raise exception 'Suma e prea mare.' using errcode = '22023'; end if;
  if (select count(*) from salary_advances where employee_id = emp and status = 'in_asteptare') >= 3 then
    raise exception 'Ai deja 3 cereri în așteptare. Așteaptă răspunsul administratorului.' using errcode = '22023';
  end if;
  select currency into cur from companies where id = cid;
  insert into salary_advances(company_id, employee_id, amount, currency, reason)
  values (cid, emp, round(p_amount, 2), coalesce(cur, 'lei'), nullif(left(trim(coalesce(p_reason, '')), 300), ''))
  returning id into rid;
  select full_name into nm from employees where id = emp;
  perform notify_users(cid,
    array(select user_id from memberships where company_id = cid and role = 'admin' and user_id is distinct from auth.uid()),
    'Cerere de avans: ' || coalesce(nm, 'angajat'),
    trim(to_char(round(p_amount, 2), 'FM999G999G990D00')) || ' ' || coalesce(cur, 'lei')
      || coalesce(' · ' || nullif(left(trim(coalesce(p_reason, '')), 100), ''), ''),
    '/avansuri', 'avans', true);
  return rid;
end $$;

-- angajatul își anulează o cerere încă nerezolvată
create or replace function cancel_salary_advance(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update salary_advances set status = 'anulat'
   where id = p_id and employee_id = app_employee_id() and status = 'in_asteptare';
  if not found then raise exception 'Cererea nu mai poate fi anulată.' using errcode = '22023'; end if;
end $$;

-- administratorul aprobă sau refuză
create or replace function decide_salary_advance(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r salary_advances; nm text; uid uuid;
begin
  if not app_is_admin() then raise exception 'Doar administratorul firmei poate aproba avansuri.' using errcode = '42501'; end if;
  select * into r from salary_advances where id = p_id and company_id = app_company_id() for update;
  if not found then raise exception 'Cererea nu există.' using errcode = 'P0002'; end if;
  if r.status not in ('in_asteptare', 'aprobat', 'refuzat') then raise exception 'Cererea a fost anulată de angajat.' using errcode = '22023'; end if;
  select coalesce(m.display_name, e.full_name, 'Administrator') into nm
    from memberships m left join employees e on e.id = m.employee_id where m.user_id = auth.uid() limit 1;
  update salary_advances set status = case when p_approve then 'aprobat' else 'refuzat' end,
    admin_note = nullif(left(trim(coalesce(p_note, '')), 300), ''),
    decided_by = auth.uid(), decided_by_name = coalesce(nm, 'Administrator'), decided_at = now()
   where id = p_id;
  select user_id into uid from employees where id = r.employee_id;
  if uid is not null then
    perform notify_users(r.company_id, array[uid],
      case when p_approve then 'Avans aprobat ✅' else 'Avans refuzat' end,
      trim(to_char(r.amount, 'FM999G999G990D00')) || ' ' || r.currency
        || coalesce(' · ' || nullif(left(trim(coalesce(p_note, '')), 120), ''), ''),
      '/avans', 'avans', true);
  end if;
end $$;

revoke all on function request_salary_advance(numeric, text) from public, anon;
revoke all on function cancel_salary_advance(uuid) from public, anon;
revoke all on function decide_salary_advance(uuid, boolean, text) from public, anon;
grant execute on function request_salary_advance(numeric, text) to authenticated;
grant execute on function cancel_salary_advance(uuid) to authenticated;
grant execute on function decide_salary_advance(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
