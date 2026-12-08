-- Local synthetic accounts and records; the harness wraps everything in rollback.
insert into auth.users(id,email,email_confirmed_at) values('aaaaaaaa-0000-4000-8000-000000000001','owner@example.invalid',now()),('aaaaaaaa-0000-4000-8000-000000000002','staff@example.invalid',now()),('aaaaaaaa-0000-4000-8000-000000000003','guest@example.invalid',now());
insert into auth.sessions(id,user_id) values('bbbbbbbb-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000001'),('bbbbbbbb-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000002');
insert into lotus_private.admin_users(user_id) values('aaaaaaaa-0000-4000-8000-000000000001');
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","session_id":"bbbbbbbb-0000-4000-8000-000000000001"}',true);
set local role authenticated;
select public.lotus_employee_api('save','{"name":"Reception One","email":"staff@example.invalid"}');
do $$begin assert public.lotus_api('session')->>'role'='admin';end $$;
reset role;
select set_config('request.jwt.claims','{}',true);
insert into lotus_private.rooms(id,name,type,capacity,price,active,floor) overriding system value values(99001,'QA Employee 5','casal',3,10000,1,'terreo');
insert into lotus_private.bookings(id,room_id,guest,phone,start,"end",guests,status,total,room_floor,room_assigned) overriding system value values(99001,99001,'Synthetic guest','00000000000','2095-06-01','2095-06-02',2,'pendente',20000,'terreo',true);
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000002","session_id":"bbbbbbbb-0000-4000-8000-000000000002","role":"admin","user_metadata":{"role":"admin"}}',true);
set local role authenticated;
do $$declare result jsonb;rate jsonb;begin
 assert public.lotus_api('session')->>'role'='employee','Owner identity cannot be forged';
 perform public.lotus_room_catalog_api('admin','{}');
 perform public.lotus_rate_api('save','{"floor":"terreo","guests":2,"amount":25000,"example":false}');
 perform public.lotus_rate_api('read','{}');
 perform public.lotus_rate_api('save','{"entries":[{"floor":"terreo","guests":3,"amount":35000,"example":false,"start":"2095-07-01","end":"2095-07-05"}]}');
 perform public.lotus_api('save_package','{"name":"Staff package","start":"2095-06-01","end":"2095-06-10","nights":2,"type":"casal","price":50000,"active":1}');
 select r into rate from jsonb_array_elements(public.lotus_rate_api('read','{}')->'rates') r where r->>'start'='2095-07-01';
 perform public.lotus_rate_api('save',jsonb_build_object('id',rate->'id','revision',rate->'revision','active',false));
 perform public.lotus_api('booking_status','{"id":99001,"status":"confirmada"}');
 begin perform public.lotus_api('save_room','{}');raise exception 'Employee edited inventory';exception when sqlstate 'PT403' then null;end;
 begin perform public.lotus_bulk_booking_api('{"action":"delete","ids":[99001]}');raise exception 'Employee deleted history';exception when sqlstate 'PT403' then null;end;
 begin perform public.lotus_employee_api('read','{}');raise exception 'Employee read access list';exception when sqlstate 'PT403' then null;end;
 begin perform public.lotus_employee_api('audit','{}');raise exception 'Employee read audit';exception when sqlstate 'PT403' then null;end;
 begin perform public.lotus_excursion_api('admin','{}');raise exception 'Employee read excursions';exception when sqlstate 'PT401' then null;end;
 begin perform public.lotus_report_api('read','{}');raise exception 'Employee read finances';exception when sqlstate 'PT401' then null;end;
 begin perform public.lotus_site_api('history','{}');raise exception 'Employee read CMS';exception when sqlstate 'PT401' then null;end;
 begin perform 1 from lotus_private.employee_access;raise exception 'Employee read private access table';exception when insufficient_privilege then null;end;
 begin delete from lotus_private.activity_log;raise exception 'Employee deleted audit';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 assert exists(select 1 from lotus_private.activity_log where actor_email='staff@example.invalid' and actor_name='Reception One' and actor_role='employee' and entity='occupancy_rates' and changes->'amount'->>'after'='25000');
 assert exists(select 1 from lotus_private.activity_log where actor_email='staff@example.invalid' and entity='bookings' and changes->'status'->>'before'='pendente' and changes->'status'->>'after'='confirmada' and reference like '%QA Employee 5%');
 assert not exists(select 1 from lotus_private.activity_log where changes ? 'password');
end $$;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000001","session_id":"bbbbbbbb-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$declare access jsonb;a jsonb;begin
 access:=public.lotus_employee_api('read','{}')->'employees'->0;
 a:=public.lotus_employee_api('audit','{}');assert jsonb_array_length(a->'events')>=4;assert (a->>'unread_count')::integer>=4;
 perform public.lotus_employee_api('mark_read',jsonb_build_object('last_seen',a->'latest'));
 assert public.lotus_employee_api('audit','{}')->>'unread_count'='0';
 perform public.lotus_employee_api('active',jsonb_build_object('id',access->'id','revision',access->'revision','active',false));
end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-4000-8000-000000000002","session_id":"bbbbbbbb-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $$begin
 assert public.lotus_api('session')->>'authenticated'='false','Revocation takes effect on existing session';
 begin perform public.lotus_rate_api('read','{}');
 perform public.lotus_rate_api('save','{"entries":[{"floor":"terreo","guests":3,"amount":35000,"example":false,"start":"2095-07-01","end":"2095-07-05"}]}');raise exception 'Revoked employee retained access';exception when sqlstate 'PT401' then null;end;
end $$;
reset role;
