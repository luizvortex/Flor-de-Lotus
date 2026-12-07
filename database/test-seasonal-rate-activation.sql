-- Local-only synthetic records inside BEGIN/ROLLBACK.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();season bigint;base_id bigint;upper_id bigint;family_id bigint;rev integer;rid bigint;bid bigint;quote jsonb;
begin
 begin perform public.lotus_rate_api('save','{"id":1,"revision":1,"active":false}');raise exception 'Anonymous accepted';exception when sqlstate 'PT401' then null;end;
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 begin perform public.lotus_rate_api('save','{"id":1,"revision":1,"active":false}');raise exception 'Non-admin accepted';exception when sqlstate 'PT401' then null;end;
 insert into lotus_private.admin_users values(uid);
 insert into lotus_private.occupancy_rates(floor,guests,amount,example) values('terreo',2,200,false) on conflict(floor,guests) where start is null do update set amount=200,example=false returning id into base_id;
 insert into lotus_private.occupancy_rates(floor,guests,amount,start,"end") values('terreo',2,1200,'2095-02-01','2095-02-03') returning id into season;
 insert into lotus_private.occupancy_rates(floor,guests,amount,start,"end") values('superior',2,2200,'2095-02-01','2095-02-03') returning id into upper_id;
 insert into lotus_private.occupancy_rates(floor,guests,amount,start,"end") values('terreo',4,3200,'2095-02-01','2095-02-03') returning id into family_id;
 assert (select active from lotus_private.occupancy_rates where id=season),'New overrides active by default';
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('ACTIVE-QA-'||uid,'casal',3,100,1,'terreo') returning id into rid;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic active rate','00000000000','2095-02-01','2095-02-03',2,'confirmada',2400,true,'terreo') returning id into bid;
 quote:=lotus_private.occupancy_quote('terreo',2,daterange('2095-02-01','2095-02-03','[)'));assert (quote->>'total')::integer=2400;
 perform public.lotus_rate_api('save',jsonb_build_object('id',season,'revision',1,'active',false));
 assert (select not active and revision=2 and amount=1200 from lotus_private.occupancy_rates where id=season),'Toggle preserves saved price';
 assert (lotus_private.occupancy_quote('terreo',2,daterange('2095-02-01','2095-02-03','[)'))->>'total')::integer=400,'Inactive uses base';
 assert (lotus_private.occupancy_quote('superior',2,daterange('2095-02-01','2095-02-03','[)'))->>'total')::integer=4400,'Other floor unaffected';
 assert (lotus_private.occupancy_quote('terreo',4,daterange('2095-02-01','2095-02-03','[)'))->>'total')::integer=6400,'Other occupancy unaffected';
 begin perform public.lotus_rate_api('save',jsonb_build_object('id',season,'revision',1,'active',true));raise exception 'Stale toggle accepted';exception when sqlstate 'PT409' then null;end;
 begin perform public.lotus_rate_api('save',jsonb_build_object('id',season,'revision',2,'active','false'));raise exception 'String boolean accepted';exception when sqlstate 'PT400' then null;end;
 select revision into rev from lotus_private.occupancy_rates where id=base_id;
 begin perform public.lotus_rate_api('save',jsonb_build_object('id',base_id,'revision',rev,'active',false));raise exception 'Base disabled';exception when sqlstate 'PT409' then null;end;
 -- Editing an inactive period must not silently reactivate it.
 perform public.lotus_rate_api('save',jsonb_build_object('entries',jsonb_build_array(jsonb_build_object('id',season,'revision',2,'floor','terreo','guests',2,'amount',1500,'example',false,'start','2095-02-01','end','2095-02-03'))));
 assert (select not active and amount=1500 from lotus_private.occupancy_rates where id=season);
 perform public.lotus_rate_api('save',jsonb_build_object('id',season,'revision',3,'active',true));
 assert (lotus_private.occupancy_quote('terreo',2,daterange('2095-01-31','2095-02-04','[)'))->>'total')::integer=3400,'Reactivation and boundary nights';
 assert (select total=2400 and status='confirmada' from lotus_private.bookings where id=bid),'Existing booking unchanged';
 delete from auth.sessions where id=sid;
 begin perform public.lotus_rate_api('save',jsonb_build_object('id',season,'revision',4,'active',false));raise exception 'Revoked session accepted';exception when sqlstate 'PT401' then null;end;
end $test$;
