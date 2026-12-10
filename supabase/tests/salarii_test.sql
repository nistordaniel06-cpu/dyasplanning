-- Teste 031: tarifele se văd și se schimbă doar de administrator
\set ON_ERROR_STOP 1
reset role;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000e9', 'ion.sal@test.ro') on conflict do nothing;
insert into employees(company_id, full_name, user_id) values (tst.id('c1'), 'Ion Salariu', '00000000-0000-0000-0000-0000000000e9') returning id as ion \gset
insert into memberships(user_id, company_id, role, employee_id) values ('00000000-0000-0000-0000-0000000000e9', tst.id('c1'), 'angajat', :'ion');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
insert into employee_pay(employee_id, company_id, hourly_rate, overtime_rate) values (:'ion', app_company_id(), 25, 37.5);
select tst.assert((select hourly_rate = 25 from employee_pay where employee_id = :'ion'), 'adminul pune tariful orar');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e9', false);
set role authenticated;
select tst.assert((select count(*) from employee_pay) = 0, 'angajatul nu vede tarifele');
select tst.expect_error(format($$insert into employee_pay(employee_id, company_id, hourly_rate) values (%L, app_company_id(), 99)$$, :'ion'), 'row-level security');
reset role;
delete from employee_pay where employee_id = :'ion'; delete from memberships where employee_id = :'ion'; delete from employees where id = :'ion';
select 'SALARII031_TESTE_TRECUTE';
