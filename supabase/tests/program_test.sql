-- Teste 030: orele urmează programul, mutare în concediu, confirmare din plan, cererea de validare de seară
\set ON_ERROR_STOP 1
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000e7', 'andrei.prog@test.ro'), ('00000000-0000-0000-0000-0000000000e8', 'mihai.prog@test.ro') on conflict do nothing;
insert into employees(company_id, full_name, user_id) values (tst.id('c1'), 'Andrei Program', '00000000-0000-0000-0000-0000000000e7') returning id as pa \gset
insert into employees(company_id, full_name, user_id) values (tst.id('c1'), 'Mihai Program', '00000000-0000-0000-0000-0000000000e8') returning id as pm \gset
insert into memberships(user_id, company_id, role, employee_id) values ('00000000-0000-0000-0000-0000000000e7', tst.id('c1'), 'angajat', :'pa'), ('00000000-0000-0000-0000-0000000000e8', tst.id('c1'), 'angajat', :'pm');
insert into assignments(company_id, employee_id, project_id, starts_at, ends_at, break_minutes) values
  (tst.id('c1'), :'pa', tst.id('p1'), '2027-03-02 08:00+02', '2027-03-02 16:30+02', 30),
  (tst.id('c1'), :'pm', tst.id('p1'), '2027-03-02 08:00+02', '2027-03-02 17:00+02', 60),
  (tst.id('c1'), :'pm', tst.id('p1'), '2027-03-03 08:00+02', '2027-03-03 17:00+02', 60);

-- (1) angajatul apasă 07:53 – 16:12 → rămân orele din program
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e7', false);
set role authenticated;
insert into time_entries(company_id, employee_id, project_id, started_at, ended_at, break_minutes, status)
values (tst.id('c1'), :'pa', tst.id('p1'), '2027-03-02 07:53+02', '2027-03-02 16:12+02', 0, 'trimis') returning id as e1 \gset
select tst.assert((select started_at = '2027-03-02 08:00+02' and ended_at = '2027-03-02 16:30+02' and break_minutes = 30 and worked_minutes = 480
  and clock_started_at = '2027-03-02 07:53+02' from time_entries where id = :'e1'), 'orele angajatului urmează programul din planning (8h fix)');
-- fără program: se rotunjește la jumătate de oră
insert into time_entries(company_id, employee_id, project_id, started_at, ended_at, break_minutes, status)
values (tst.id('c1'), :'pa', tst.id('p1'), '2027-03-04 07:53+02', '2027-03-04 16:12+02', 0, 'trimis') returning id as e2 \gset
select tst.assert((select started_at = '2027-03-04 08:00+02' and ended_at = '2027-03-04 16:00+02' from time_entries where id = :'e2'), 'fără program: ore rotunjite (8:00–16:00)');
reset role;
-- adminul scrie exact ce alege
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select review_save_time_entry(:'e1', :'pa', tst.id('p1'), null, '2027-03-02 08:00+02', '2027-03-02 15:45+02', 30, null, 'a plecat mai devreme');
select tst.assert((select ended_at = '2027-03-02 15:45+02' from time_entries where id = :'e1'), 'corectura adminului rămâne exact cum a scris-o');

-- (3) confirmă orele din plan pentru cine nu le-a trimis
select tst.assert(fill_day_from_plan('2027-03-02') = 1, 'adminul confirmă orele din plan pentru cei fără ore');
select tst.assert((select status = 'aprobat' and worked_minutes = 480 from time_entries where employee_id = :'pm' and started_at = '2027-03-02 08:00+02'), 'orele confirmate = programul (8h), aprobate');
select tst.assert(fill_day_from_plan('2027-03-02') = 0, 'nu se dublează');

-- (2) Mihai lipsește pe 03.03 → concediu medical
select tst.assert(move_to_absence(:'pm', '2027-03-03', 'medical') = 1, 'omul din plan e mutat în concediu medical');
select tst.assert((select status = 'anulata' from assignments where employee_id = :'pm' and starts_at = '2027-03-03 08:00+02'), 'alocarea rămâne, dar anulată');
select tst.assert((select count(*) from absences where employee_id = :'pm' and type = 'medical' and start_date = '2027-03-03') = 1, 'absența e creată');
select tst.expect_error(format('select move_to_absence(%L, %L, %L)', :'pm', '2027-03-03', 'concediu'), 'deja o absență');
select tst.expect_error(format('select move_to_absence(%L, %L, %L)', :'pm', '2027-03-02', 'concediu'), 'ore aprobate');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e7', false);
set role authenticated;
select tst.expect_error(format('select move_to_absence(%L, %L, %L)', :'pa', '2027-03-05', 'concediu'), 'Doar administratorul');
reset role;
select tst.assert((select count(*) from notifications where user_id = '00000000-0000-0000-0000-0000000000e8' and title = 'Ai fost trecut în concediu medical') = 1, 'angajatul e anunțat');

-- (4) cererea de validare de seară
select set_config('request.jwt.claim.sub', '', false);
insert into assignments(company_id, employee_id, project_id, starts_at, ends_at) values
  (tst.id('c1'), :'pa', tst.id('p1'), date_trunc('day', now() at time zone 'Europe/Bucharest') at time zone 'Europe/Bucharest' + interval '8 hours',
   date_trunc('day', now() at time zone 'Europe/Bucharest') at time zone 'Europe/Bucharest' + interval '16 hours');
update companies set day_review_hour = extract(hour from now() at time zone coalesce(timezone, 'Europe/Bucharest'))::int, day_review_sent = null where id = tst.id('c1');
select day_review_tick();
select tst.assert((select count(*) from notifications where title = 'Validează programul de azi' and body like '%fără ore%' and url like '/validare?date=%') >= 1, 'adminul primește seara cererea de validare');
select tst.assert(day_review_tick() = 0, 'o singură cerere pe zi');

delete from notifications where user_id in ('00000000-0000-0000-0000-0000000000e7', '00000000-0000-0000-0000-0000000000e8');
delete from absences where employee_id in (:'pa', :'pm'); delete from time_entries where employee_id in (:'pa', :'pm');
delete from assignments where employee_id in (:'pa', :'pm');
delete from memberships where employee_id in (:'pa', :'pm'); delete from employees where id in (:'pa', :'pm');
update companies set day_review_hour = 19, day_review_sent = null where id = tst.id('c1');
select 'PROGRAM030_TESTE_TRECUTE';
