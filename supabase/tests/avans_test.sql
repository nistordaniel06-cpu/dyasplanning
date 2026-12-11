-- Teste 029: avans din salariu
\set ON_ERROR_STOP 1
reset role;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000a7', 'sorin@test.ro'), ('00000000-0000-0000-0000-0000000000a8', 'radu@test.ro') on conflict do nothing;
insert into employees(company_id, full_name, user_id) values (tst.id('c1'), 'Sorin Șef', '00000000-0000-0000-0000-0000000000a7') returning id as sorin \gset
insert into employees(company_id, full_name, user_id) values (tst.id('c1'), 'Radu Muncitor', '00000000-0000-0000-0000-0000000000a8') returning id as radu \gset
insert into memberships(user_id, company_id, role, employee_id) values ('00000000-0000-0000-0000-0000000000a7', tst.id('c1'), 'sef_echipa', :'sorin'), ('00000000-0000-0000-0000-0000000000a8', tst.id('c1'), 'angajat', :'radu');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', false);
set role authenticated;
select request_salary_advance(500, 'chirie') as av1 \gset
select tst.assert((select status = 'in_asteptare' and amount = 500 and currency = 'lei' from salary_advances where id = :'av1'), 'angajatul cere avans');
select tst.expect_error('select request_salary_advance(0)', 'mai mare decât 0');
select tst.expect_error($$insert into salary_advances(company_id, employee_id, amount) values (app_company_id(), app_employee_id(), 10)$$, 'permission denied');
select tst.expect_error(format('select decide_salary_advance(%L, true)', :'av1'), 'Doar administratorul');
select request_salary_advance(100) as av2 \gset
select cancel_salary_advance(:'av2');
select tst.assert((select status = 'anulat' from salary_advances where id = :'av2'), 'angajatul își anulează cererea');
select tst.assert((select count(*) from salary_advances) = 2, 'angajatul își vede cererile');
reset role;
select tst.assert((select count(*) from notifications where title like 'Cerere de avans:%') >= 1, 'adminul e anunțat de cerere');
-- șeful de echipă nu vede avansurile altora
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', false);
set role authenticated;
select tst.assert((select count(*) from salary_advances) = 0, 'șeful nu vede avansurile altora');
-- adminul aprobă
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select tst.assert((select count(*) from salary_advances) >= 2, 'adminul vede toate cererile firmei');
select decide_salary_advance(:'av1', true, 'vineri');
select tst.assert((select status = 'aprobat' and admin_note = 'vineri' and decided_at is not null from salary_advances where id = :'av1'), 'adminul aprobă');
select tst.expect_error(format('select decide_salary_advance(%L, false)', :'av2'), 'anulată');
select admin_add_salary_advance(:'radu', 300, '2026-11-20', 'dat cash') as av3 \gset
select tst.assert((select status = 'aprobat' and added_by_admin and amount = 300 and admin_note = 'dat cash'
  and (created_at at time zone 'Europe/Bucharest')::date = '2026-11-20' from salary_advances where id = :'av3'), 'adminul adaugă singur un avans, direct aprobat, la data aleasă');
select delete_salary_advance(:'av3');
select tst.assert((select count(*) from salary_advances where id = :'av3') = 0, 'adminul șterge un avans greșit');
reset role;
select tst.assert((select count(*) from notifications where title = 'Avans primit 💶') = 1, 'angajatul e anunțat de avansul primit');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', false);
set role authenticated;
select tst.expect_error(format('select admin_add_salary_advance(%L, 100)', :'radu'), 'Doar administratorul');
select tst.expect_error(format('select delete_salary_advance(%L)', :'av1'), 'Doar administratorul');
reset role;
select tst.assert((select count(*) from notifications where title like 'Avans aprobat%') >= 1, 'angajatul e anunțat de aprobare');
delete from salary_advances; delete from notifications where user_id in ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000a8');
delete from memberships where employee_id in (:'sorin', :'radu'); delete from employees where id in (:'sorin', :'radu');
select 'AVANS_TESTE_TRECUTE';
