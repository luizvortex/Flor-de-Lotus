-- Synthetic local fixtures only. Run inside BEGIN/ROLLBACK.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();pid bigint;rid bigint;bid bigint;
begin
 begin perform public.lotus_package_management_api('delete','{"id":1,"expected_active":1}');raise exception 'Anonymous accepted';exception when sqlstate 'PT401' then null;end;
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 begin perform public.lotus_package_management_api('active','{"id":1,"active":0,"expected_active":1}');raise exception 'Non-admin accepted';exception when sqlstate 'PT401' then null;end;
 insert into lotus_private.admin_users values(uid);
 insert into lotus_private.packages(name,type,start,"end",nights,price,active) values('Synthetic package','casal','2095-01-01','2095-01-10',4,123456,1) returning id into pid;
 perform public.lotus_package_management_api('active',jsonb_build_object('id',pid,'active',0,'expected_active',1));
 assert (select active=0 and price=123456 and nights=4 and name='Synthetic package' from lotus_private.packages where id=pid);
 assert not exists(select 1 from jsonb_array_elements(public.lotus_api('catalog')->'packages') p where (p->>'id')::bigint=pid),'Inactive excluded from public offers';
 begin perform public.lotus_package_management_api('active',jsonb_build_object('id',pid,'active',1,'expected_active',1));raise exception 'Stale active state accepted';exception when sqlstate 'PT409' then null;end;
 perform public.lotus_package_management_api('active',jsonb_build_object('id',pid,'active',1,'expected_active',0));
 assert exists(select 1 from jsonb_array_elements(public.lotus_api('catalog')->'packages') p where (p->>'id')::bigint=pid);
 perform public.lotus_package_management_api('delete',jsonb_build_object('id',pid,'expected_active',1));
 assert not exists(select 1 from lotus_private.packages where id=pid);
 begin perform public.lotus_package_management_api('delete',jsonb_build_object('id',pid,'expected_active',1));raise exception 'Missing accepted';exception when sqlstate 'PT404' then null;end;
 insert into lotus_private.packages(name,type,start,"end",nights,price,active) values('Synthetic historical package','casal','2095-01-01','2095-01-10',4,123456,1) returning id into pid;
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('PKG-QA-'||uid,'casal',3,100,1,'terreo') returning id into rid;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,package_id,room_assigned,room_floor) values(rid,'Synthetic package guest','00000000000','2095-01-01','2095-01-05',2,'confirmada',123456,pid,true,'terreo') returning id into bid;
 begin perform public.lotus_package_management_api('delete',jsonb_build_object('id',pid,'expected_active',1));raise exception 'Linked deletion accepted';exception when sqlstate 'PT409' then null;end;
 perform public.lotus_package_management_api('active',jsonb_build_object('id',pid,'active',0,'expected_active',1));
 assert (select total=123456 and package_id=pid and status='confirmada' from lotus_private.bookings where id=bid),'Booking history preserved';
 update lotus_private.bookings set status='cancelada' where id=bid;
 begin perform public.lotus_package_management_api('delete',jsonb_build_object('id',pid,'expected_active',0));raise exception 'Cancelled history removed';exception when sqlstate 'PT409' then null;end;
 delete from auth.sessions where id=sid;
 begin perform public.lotus_package_management_api('active',jsonb_build_object('id',pid,'active',1,'expected_active',0));raise exception 'Revoked session accepted';exception when sqlstate 'PT401' then null;end;
end $test$;
