-- Local-only synthetic identities, wrapped in rollback by the harness.
insert into auth.users(id,email,email_confirmed_at) values('cccccccc-0000-4000-8000-000000000001','manager@example.invalid',now());
insert into auth.sessions(id,user_id) values('dddddddd-0000-4000-8000-000000000001','cccccccc-0000-4000-8000-000000000001');
insert into lotus_private.admin_users(user_id) values('cccccccc-0000-4000-8000-000000000001');
select set_config('request.jwt.claims','{"sub":"cccccccc-0000-4000-8000-000000000001","session_id":"dddddddd-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$begin
 assert public.lotus_employee_credentials_api('prepare','{"name":"João Silva","username":"joao"}')->>'email'='joao@employees.flor-de-lotus.invalid';
 begin perform public.lotus_employee_credentials_api('prepare','{"name":"Wrong","username":"admin"}');raise exception 'Reserved login allowed';exception when sqlstate 'PT400' then null;end;
end $$;
reset role;
insert into auth.users(id,email,email_confirmed_at) values('cccccccc-0000-4000-8000-000000000002','joao@employees.flor-de-lotus.invalid',now());
set local role authenticated;
select public.lotus_employee_credentials_api('commit','{"name":"João Silva","username":"joao","user_id":"cccccccc-0000-4000-8000-000000000002"}');
do $$begin
 begin perform public.lotus_employee_credentials_api('prepare','{"name":"Duplicate","username":"joao"}');raise exception 'Duplicate login allowed';exception when sqlstate 'PT409' then null;end;
end $$;
reset role;
insert into auth.sessions(id,user_id) values('dddddddd-0000-4000-8000-000000000002','cccccccc-0000-4000-8000-000000000002');
select set_config('request.jwt.claims','{"sub":"cccccccc-0000-4000-8000-000000000002","session_id":"dddddddd-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $$begin
 assert public.lotus_api('session')->>'role'='employee';
 begin perform public.lotus_employee_credentials_api('prepare','{"name":"Intruder","username":"intruder"}');raise exception 'Employee created user';exception when sqlstate 'PT403' then null;end;
end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"cccccccc-0000-4000-8000-000000000001","session_id":"dddddddd-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$declare employee jsonb;target jsonb;begin
 select item into employee from jsonb_array_elements(public.lotus_employee_api('read','{}')->'employees') item where item->>'username'='joao';
 target:=public.lotus_employee_credentials_api('reset_target',jsonb_build_object('id',employee->>'id'));
 assert target->>'user_id'='cccccccc-0000-4000-8000-000000000002';
 perform public.lotus_employee_credentials_api('reset_done',jsonb_build_object('id',employee->>'id','user_id',target->>'user_id'));
end $$;
reset role;
do $$begin
 assert not exists(select 1 from auth.sessions where user_id='cccccccc-0000-4000-8000-000000000002');
 assert exists(select 1 from lotus_private.activity_log where entity='employee_access' and actor_email='manager@example.invalid' and changes ? 'password_changed_at');
 assert exists(select 1 from lotus_private.activity_log where changes->'username'->>'after'='joao' and not(changes ? 'email'));
 assert not exists(select 1 from information_schema.columns where table_schema='lotus_private' and table_name='employee_access' and column_name in ('password','password_hash','encrypted_password'));
end $$;
