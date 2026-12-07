-- Local synthetic database only, run inside a rollback transaction.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();entries jsonb:='[]';item jsonb;result jsonb;r lotus_private.occupancy_rates;f text;g integer;bid bigint;rid bigint;first_id bigint;first_revision integer;bad jsonb;
begin
 begin perform public.lotus_rate_api('save','{"entries":[]}');raise exception 'Anonymous accepted';exception when sqlstate 'PT401' then null;end;
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 begin perform public.lotus_rate_api('save','{"entries":[]}');raise exception 'Non-admin accepted';exception when sqlstate 'PT401' then null;end;
 insert into lotus_private.admin_users values(uid);
 foreach f in array array['terreo','superior'] loop
  for g in 1..5 loop
   select * into r from lotus_private.occupancy_rates where floor=f and guests=g and start is null;
   item:=jsonb_build_object('floor',f,'guests',g,'amount',g*100,'example',false);
   if found then item:=item||jsonb_build_object('id',r.id,'revision',r.revision);end if;
   entries:=entries||jsonb_build_array(item);
  end loop;
 end loop;
 perform public.lotus_rate_api('save',jsonb_build_object('entries',entries));
 -- Different prices for every occupancy and floor in a single transaction.
 entries:='[]';
 foreach f in array array['terreo','superior'] loop
  for g in 1..5 loop
   entries:=entries||jsonb_build_array(jsonb_build_object('floor',f,'guests',g,'amount',g*100+1000+case when f='superior' then 100 else 0 end,'example',false,'start','2095-01-01','end','2095-01-03'));
  end loop;
 end loop;
 result:=public.lotus_rate_api('save',jsonb_build_object('entries',entries));
 assert (select count(*)=10 from lotus_private.occupancy_rates where start='2095-01-01');
 assert (lotus_private.occupancy_quote('superior',5,daterange('2095-01-01','2095-01-02','[)'))->>'total')::integer=1600;
 -- Adjacent seasons and dates outside seasons use the correct nightly rate.
 perform public.lotus_rate_api('save','{"entries":[{"floor":"terreo","guests":2,"amount":2200,"example":false,"start":"2095-01-03","end":"2095-01-04"}]}');
 assert (lotus_private.occupancy_quote('terreo',2,daterange('2094-12-31','2095-01-05','[)'))->>'total')::integer=5000;
 select id,revision into first_id,first_revision from lotus_private.occupancy_rates where floor='superior' and guests=1 and start='2095-01-01';
 select jsonb_agg(to_jsonb(x) order by floor,guests) into entries from lotus_private.occupancy_rates x where start='2095-01-01';
 bad:=jsonb_set(jsonb_set(entries,'{0,amount}','9999'),'{1,revision}','999999');
 begin perform public.lotus_rate_api('save',jsonb_build_object('entries',bad));raise exception 'Stale batch accepted';exception when sqlstate 'PT409' then null;end;
 assert (select amount<>9999 from lotus_private.occupancy_rates where id=(entries->0->>'id')::bigint),'No partial update';
 begin perform public.lotus_rate_api('delete',jsonb_build_object('entries',bad));raise exception 'Stale delete accepted';exception when sqlstate 'PT409' then null;end;
 assert (select count(*)=10 from lotus_private.occupancy_rates where start='2095-01-01'),'No partial deletion';
 begin perform public.lotus_rate_api('save','{"entries":[{"floor":"superior","guests":3,"amount":999,"example":false,"start":"2095-01-02","end":"2095-01-05"}]}');raise exception 'Overlap accepted';exception when sqlstate 'PT409' then null;end;
 begin perform public.lotus_rate_api('save','{"entries":[{"floor":"terreo","guests":1,"amount":999,"example":false,"start":"2095-02-02","end":"2095-02-02"}]}');raise exception 'Empty period accepted';exception when sqlstate 'PT400' then null;end;
 begin perform public.lotus_rate_api('save',jsonb_build_object('entries',jsonb_build_array(entries->0,entries->0)));raise exception 'Duplicate accepted';exception when sqlstate 'PT400' then null;end;
 begin perform public.lotus_rate_api('save','{"entries":[]}');raise exception 'Empty accepted';exception when sqlstate 'PT400' then null;end;
 -- Existing booking totals never change when the rate period is removed.
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('RATE-QA-'||uid,'casal',3,100,1,'terreo') returning id into rid;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic rate guest','00000000000','2095-01-01','2095-01-03',2,'pendente',2400,true,'terreo') returning id into bid;
 perform public.lotus_rate_api('delete',jsonb_build_object('entries',entries));
 assert not exists(select 1 from lotus_private.occupancy_rates where start='2095-01-01');
 assert (lotus_private.occupancy_quote('terreo',2,daterange('2095-01-01','2095-01-02','[)'))->>'total')::integer=200;
 assert (select total=2400 from lotus_private.bookings where id=bid);
 delete from auth.sessions where id=sid;
 begin perform public.lotus_rate_api('save',jsonb_build_object('entries',entries));raise exception 'Revoked session accepted';exception when sqlstate 'PT401' then null;end;
end $test$;
