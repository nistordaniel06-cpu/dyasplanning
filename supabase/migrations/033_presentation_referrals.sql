create table public.presentation_partners (
  code uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80)
);
create table public.presentation_requests (
  id uuid primary key default gen_random_uuid(),
  partner uuid references public.presentation_partners(code),
  company text not null check (length(trim(company)) between 2 and 120),
  phone text not null check (phone ~ '^[+]?[0-9]{8,15}$'),
  created_at timestamptz not null default now()
);
create unique index presentation_request_daily on public.presentation_requests
  (phone, ((created_at at time zone 'UTC')::date));
alter table public.presentation_partners enable row level security;
alter table public.presentation_requests enable row level security;
revoke all on public.presentation_partners, public.presentation_requests from public, anon, authenticated;
grant select, insert on public.presentation_partners to authenticated;
grant select on public.presentation_requests to authenticated;
create policy partner_read on public.presentation_partners for select to authenticated using ((select public.is_platform_owner()));
create policy partner_create on public.presentation_partners for insert to authenticated with check ((select public.is_platform_owner()));
create policy request_read on public.presentation_requests for select to authenticated using ((select public.is_platform_owner()));
create function public.request_presentation(p_company text, p_phone text, p_partner uuid default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.presentation_requests(company,phone,partner)
  values(trim(p_company), regexp_replace(trim(p_phone),'[ ()-]','','g'),
    (select code from public.presentation_partners where code = p_partner))
  on conflict do nothing;
$$;
revoke all on function public.request_presentation(text,text,uuid) from public;
grant execute on function public.request_presentation(text,text,uuid) to anon, authenticated;
