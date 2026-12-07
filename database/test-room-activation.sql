-- Existing room-edit contract, synthetic local fixtures inside BEGIN/ROLLBACK.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();rid bigint;bid bigint;payload jsonb;request jsonb;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 insert into lotus_private.admin_users values(uid);
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('MAINT-QA-'||uid,'casal',3,12345,1,'terreo') returning id into rid;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic maintenance guest','00000000000','2095-01-01','2095-01-03',2,'confirmada',24690,true,'terreo') returning id into bid;
 payload:=jsonb_build_object('id',rid,'name','MAINT-QA-'||uid,'type','casal','capacity',3,'price',12345,'active',0,'floor','terreo','family_enabled',false);
 perform public.lotus_room_catalog_api('save_room',payload);
 assert (select active=0 and capacity=3 and price=12345 and floor='terreo' and type='casal' from lotus_private.rooms where id=rid);
 assert (select status='confirmada' and room_id=rid and total=24690 from lotus_private.bookings where id=bid),'Existing reservations preserved';
 assert not exists(select 1 from jsonb_array_elements(public.lotus_room_catalog_api('catalog')->'rooms') r where (r->>'id')::bigint=rid),'Inactive absent from public catalog';
 assert exists(select 1 from jsonb_array_elements(public.lotus_room_catalog_api('admin')->'rooms') r where (r->>'id')::bigint=rid),'Inactive remains administrable';
 request:=jsonb_build_object('room_id',rid,'guest','Synthetic new guest','phone','00000000000','guests',2,'start','2095-01-05','end','2095-01-06','status','pendente');
 begin perform public.lotus_api('book',request);raise exception 'Inactive room accepted new reservation';exception when sqlstate 'PT400' then null;end;
 begin perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));raise exception 'Inactive assignment accepted';exception when sqlstate 'PT400' then null;end;
 perform public.lotus_room_catalog_api('save_room',payload||'{"active":1}');
 assert exists(select 1 from jsonb_array_elements(public.lotus_room_catalog_api('catalog')->'rooms') r where (r->>'id')::bigint=rid),'Reactivated public unit';
 assert (select total=24690 and status='confirmada' from lotus_private.bookings where id=bid);
 delete from lotus_private.admin_users where user_id=uid;
 begin perform public.lotus_room_catalog_api('save_room',payload);raise exception 'Non-admin accepted';exception when sqlstate 'PT401' then null;end;
end $test$;
