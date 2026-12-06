-- Run inside BEGIN/ROLLBACK, with synthetic rows only.
do $test$
declare uid uuid:=gen_random_uuid();sid uuid:=gen_random_uuid();rid bigint;first_id bigint;second_id bigint;pid uuid;vid uuid;oid uuid;result jsonb;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(uid,'authenticated','authenticated',uid||'@example.invalid',now(),'{}','{}',now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 insert into lotus_private.admin_users(user_id) values(uid);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated','session_id',sid)::text,true);
 insert into lotus_private.rooms(name,type,capacity,price,active,floor) values('BULK-ROMANCE-QA-'||uid,'casal',2,10000,1,'terreo') returning id into rid;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic bulk romance QA','00000000000','2095-02-01','2095-02-02',2,'pendente',40000,false,'terreo') returning id into first_id;
 insert into lotus_private.bookings(room_id,guest,phone,start,"end",guests,status,total,room_assigned,room_floor) values(rid,'Synthetic bulk normal QA','00000000000','2095-02-03','2095-02-04',2,'confirmada',20000,true,'terreo') returning id into second_id;
 insert into lotus_private.romance_products(name,category,active) values('Synthetic bulk cancellation','brindes',true) returning id into pid;
 insert into lotus_private.romance_variants(product_id,name,price,stock) values(pid,'Synthetic variant',5000,0) returning id into vid;
 insert into lotus_private.romance_orders(user_id,booking_id,request_id,payload,items,stay_total,decoration_total,total,preference)
 values(uid,first_id,gen_random_uuid(),'{}',jsonb_build_array(jsonb_build_object('variant_id',vid,'quantity',2,'stock_tracked',true)),30000,10000,40000,'terreo') returning id into oid;
 result:=public.lotus_bulk_booking_api(jsonb_build_object('action','cancel','ids',jsonb_build_array(first_id,second_id)));
 assert (result->>'count')::integer=2;
 assert (select count(*)=2 from lotus_private.bookings where id=any(array[first_id,second_id]) and status='cancelada'),'Both reservations cancelled atomically';
 assert (select total=40000 from lotus_private.bookings where id=first_id),'Original quote preserved';
 assert (select operational='cancelado' from lotus_private.romance_orders where id=oid),'Linked decoration cancelled';
 assert (select stock=2 from lotus_private.romance_variants where id=vid),'Stock released exactly once';
 begin perform public.lotus_bulk_booking_api(jsonb_build_object('action','cancel','ids',jsonb_build_array(first_id,second_id)));raise exception 'Repeated cancellation accepted';exception when sqlstate 'PT409' then null;end;
 assert (select stock=2 from lotus_private.romance_variants where id=vid),'Rejected repeat does not duplicate stock';
end $test$;
