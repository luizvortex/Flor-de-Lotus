-- Synthetic fixtures only; run inside BEGIN/ROLLBACK.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();base_id bigint;rid bigint;bid bigint;n integer;c integer;f text;expected text;r lotus_private.rooms;
begin
 begin perform public.lotus_assignment_api('{"booking_id":1,"room_id":1}');raise exception 'Anonymous accepted';exception when sqlstate 'PT401' then null;end;
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 begin perform public.lotus_assignment_api('{"booking_id":1,"room_id":1}');raise exception 'Non-admin accepted';exception when sqlstate 'PT401' then null;end;
 insert into lotus_private.admin_users values(uid);
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('ASSIGN-base-'||uid,'casal',5,10000,1,'terreo') returning id into base_id;
 foreach f in array array['terreo','superior'] loop
  for c in 2..5 loop
   insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('ASSIGN-'||f||c||uid,'casal',c,10000,1,f) returning id into rid;
   for n in 1..6 loop
    select * into r from lotus_private.rooms where id=rid;
    expected:=case when n<=2 and c<=3 then case when f='terreo' then 'duplo' else 'triplo' end when n=3 and c=3 then case when f='terreo' then 'triplo-standard' else 'triplo-superior' end when n between 4 and 5 and c>=n then case when f='terreo' then 'familia' else 'familia-superior' end end;
    assert lotus_private.assignment_category(r,n) is not distinct from expected,'Occupancy matrix';
    insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor,requested_category,party_adults,children_ages,paying_guests)
     values(base_id,'Synthetic assignment','00000000000','2095-01-01','2095-01-03',n,'pendente',12345,false,'terreo','duplo',n-1,'[5]',n-1) returning id into bid;
    if expected is null then
     begin perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));raise exception 'Incompatible unit accepted';exception when sqlstate 'PT400' then null;end;
     assert (select not room_assigned from lotus_private.bookings where id=bid);
    else
     perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));
     assert (select room_id=rid and room_assigned and room_floor=f and requested_category=expected and total=12345 and guests=n and children_ages='[5]' and status='pendente' and start=date '2095-01-01' and "end"=date '2095-01-03' from lotus_private.bookings where id=bid),'Assignment preserves quote, party, dates and status';
    end if;
    delete from lotus_private.bookings where id=bid;
   end loop;
  end loop;
 end loop;
 -- Family unit fits the occupancy, but occupied nights must still reject it.
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic occupied','00000000000','2095-01-02','2095-01-03',4,'confirmada',10000,true,'superior');
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(base_id,'Synthetic pending','00000000000','2095-01-01','2095-01-03',4,'pendente',12345,false,'terreo') returning id into bid;
 begin perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));raise exception 'Overlap accepted';exception when sqlstate 'PT409' then null;end;
 update lotus_private.bookings set start='2095-01-03',"end"='2095-01-04' where id=bid;
 perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));
 assert (select requested_category is null and total=12345 from lotus_private.bookings where id=bid),'Legacy physical bookings retain null category';
 update lotus_private.rooms set active=0 where id=rid;
 begin perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',rid));raise exception 'Inactive unit accepted';exception when sqlstate 'PT400' then null;end;
 delete from auth.sessions where id=sid;
 begin perform public.lotus_assignment_api(jsonb_build_object('booking_id',bid,'room_id',base_id));raise exception 'Revoked session accepted';exception when sqlstate 'PT401' then null;end;
end $test$;
