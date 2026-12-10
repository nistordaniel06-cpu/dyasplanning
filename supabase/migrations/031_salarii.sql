-- 031: tarif orar pe angajat (doar pentru administrator), folosit în raportul de salarii.
create table if not exists employee_pay (
  employee_id uuid primary key references employees(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  hourly_rate numeric(10, 2) check (hourly_rate is null or (hourly_rate >= 0 and hourly_rate <= 100000)),
  overtime_rate numeric(10, 2) check (overtime_rate is null or (overtime_rate >= 0 and overtime_rate <= 100000)),
  updated_at timestamptz not null default now()
);
create index if not exists idx_employee_pay_company on employee_pay(company_id);
drop trigger if exists trg_touch on employee_pay;
create trigger trg_touch before update on employee_pay for each row execute function touch_updated_at();
drop trigger if exists trg_same_company on employee_pay;

alter table employee_pay enable row level security;
grant select, insert, update, delete on employee_pay to authenticated;
drop policy if exists employee_pay_admin on employee_pay;
create policy employee_pay_admin on employee_pay for all
  using (company_id = app_company_id() and app_is_admin())
  with check (company_id = app_company_id() and app_is_admin()
              and exists (select 1 from employees e where e.id = employee_id and e.company_id = app_company_id()));

notify pgrst, 'reload schema';
