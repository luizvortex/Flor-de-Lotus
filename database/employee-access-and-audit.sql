-- Individual employee identities. No privileged Auth keys or client-side roles.
create table lotus_private.employee_access (
 id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 1 and 120),
 email text not null unique check(email=lower(trim(email)) and length(email)<=254 and position('@' in email)>1),
 active boolean not null default true,revision integer not null default 1,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id)
);
alter table lotus_private.employee_access enable row level security;
revoke all on lotus_private.employee_access from public,anon,authenticated;
create function lotus_private.panel_role() returns text
language sql stable security definer set search_path='' as $$
 select case when lotus_private.is_admin() then 'admin'
 when exists(select 1 from lotus_private.employee_access e join auth.users u on lower(u.email)=e.email
  join auth.sessions s on s.user_id=u.id where e.active and u.id=auth.uid() and u.email_confirmed_at is not null
  and u.deleted_at is null and s.id=nullif(auth.jwt()->>'session_id','')::uuid
  and (s.not_after is null or s.not_after>now())) then 'employee' else null end;
$$;
create function lotus_private.is_operator() returns boolean
language sql stable security definer set search_path='' as $$select lotus_private.panel_role() is not null;$$;
revoke all on function lotus_private.panel_role(),lotus_private.is_operator() from public,anon,authenticated;
-- Keep original stock, quote, overlap and session validation. Broaden only
-- operational branches; editorial, financial and inventory privileges stay owner-only.
do $$declare definition text;sig text;old text;begin
 definition:=pg_get_functiondef('lotus_private.dispatch(text,jsonb)'::regprocedure);
 old:='admin boolean := lotus_private.is_admin();';
 if position(old in definition)=0 then raise exception 'Dispatcher authorization anchor missing';end if;
 definition:=replace(definition,old,'admin boolean := lotus_private.is_operator();');
 old:=$a$if op='session' then return jsonb_build_object('authenticated',admin); end if;$a$;
 if position(old in definition)=0 then raise exception 'Session authorization anchor missing';end if;
 definition:=replace(definition,old,$a$if op='session' then return jsonb_build_object('authenticated',admin,'role',lotus_private.panel_role()); end if;
  if lotus_private.panel_role()='employee' and op not in ('admin','catalog','availability','book','booking_status','save_package') then
   raise sqlstate 'PT403' using message='Seu perfil de funcionário não tem permissão para esta ação.';
  end if;$a$);
 execute definition;
 foreach sig in array array['lotus_private.assign_booking(jsonb)','lotus_private.bulk_bookings(jsonb)','lotus_private.admin_alert_dispatch(text,jsonb)','lotus_private.rate_dispatch(text,jsonb)','lotus_private.rate_matrix_dispatch(text,jsonb)','lotus_private.toggle_seasonal_rate(jsonb)','lotus_private.package_management_dispatch(text,jsonb)'] loop
  definition:=pg_get_functiondef(sig::regprocedure);
  if position('not lotus_private.is_admin()' in definition)=0 then raise exception 'Authorization anchor missing: %',sig;end if;
  definition:=replace(definition,'not lotus_private.is_admin()','not lotus_private.is_operator()');
  if sig='lotus_private.bulk_bookings(jsonb)' then
   definition:=replace(definition,$a$action:=d->>'action';$a$,$a$action:=d->>'action';
   if action='delete' and not lotus_private.is_admin() then raise sqlstate 'PT403' using message='Somente o administrador pode excluir reservas definitivamente.';end if;$a$);
  elsif sig='lotus_private.admin_alert_dispatch(text,jsonb)' then
   definition:=replace(definition,$a$if op='mark_read' then$a$,$a$if op='configure' and not lotus_private.is_admin() then raise sqlstate 'PT403' using message='Somente o administrador pode configurar os avisos.';end if;
 if op='mark_read' then$a$);
  elsif sig='lotus_private.package_management_dispatch(text,jsonb)' then
   definition:=replace(definition,$a$if op not in ('active','delete')$a$,$a$if op='delete' and not lotus_private.is_admin() then raise sqlstate 'PT403' using message='Somente o administrador pode excluir pacotes.';end if;
 if op not in ('active','delete')$a$);
  end if;
  execute definition;
 end loop;
end $$;

-- Append-only activity ledger. The actor always comes from the verified JWT and
-- live Auth session, never a name or role submitted in a request body.
create table lotus_private.activity_log (
 id bigint generated always as identity primary key,occurred_at timestamptz not null default clock_timestamp(),
 actor_id uuid,actor_name text not null,actor_email text not null,actor_role text not null,
 entity text not null,record_id text not null,operation text not null,reference text not null,changes jsonb not null
);
create index lotus_activity_newest on lotus_private.activity_log(id desc);
alter table lotus_private.activity_log enable row level security;
revoke all on lotus_private.activity_log from public,anon,authenticated;
create table lotus_private.activity_readers(user_id uuid primary key references auth.users(id),last_seen bigint not null default 0);
alter table lotus_private.activity_readers enable row level security;
revoke all on lotus_private.activity_readers from public,anon,authenticated;
create function lotus_private.record_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior jsonb:='{}';next jsonb:='{}';diff jsonb:='{}';k text;oldval jsonb;newval jsonb;role text;email text;name text;ref text;
begin
 role:=lotus_private.panel_role();
 if role is null then return null;end if;
 if tg_op<>'INSERT' then prior:=to_jsonb(old);end if;
 if tg_op<>'DELETE' then next:=to_jsonb(new);end if;
 for k in select key from jsonb_object_keys(prior||next) key loop
  if k in ('revision','updated_at','created','created_at','created_by','id') then continue;end if;
  oldval:=prior->k;newval:=next->k;
  if oldval is not distinct from newval then continue;end if;
  -- Avoid storing guest contact, photos, private instructions or credentials.
  if k in ('amount','price','total','status','room_id','room_assigned','active','start','end','floor','guests','nights','type','capacity','showcase_slug','example','email','name','title') then
   diff:=diff||jsonb_build_object(k,jsonb_build_object('before',oldval,'after',newval));
  else
   diff:=diff||jsonb_build_object(k,jsonb_build_object('changed',true));
  end if;
 end loop;
 if diff='{}'::jsonb and tg_op='UPDATE' then return null;end if;
 select u.email,coalesce(e.name,u.email) into email,name from auth.users u left join lotus_private.employee_access e on e.email=lower(u.email) where u.id=auth.uid();
 if tg_table_name='bookings' then
  select 'Reserva #'||coalesce(next->>'id',prior->>'id')||' · Quarto '||r.name into ref from lotus_private.rooms r where r.id=coalesce(next->>'room_id',prior->>'room_id')::bigint;
 elsif tg_table_name='occupancy_rates' then
  ref:=case coalesce(next->>'floor',prior->>'floor') when 'terreo' then 'Standard' else 'Superior' end||' · '||coalesce(next->>'guests',prior->>'guests')||' pessoa(s)'||case when coalesce(next->>'start',prior->>'start') is null then ' · diária padrão' else ' · temporada' end;
 else ref:=coalesce(next->>'name',prior->>'name',next->>'title',prior->>'title',tg_table_name);end if;
 insert into lotus_private.activity_log(actor_id,actor_name,actor_email,actor_role,entity,record_id,operation,reference,changes)
 values(auth.uid(),coalesce(name,'Administrador'),coalesce(email,''),role,tg_table_name,coalesce(next->>'id',prior->>'id',next->>'slug',prior->>'slug',next->>'room_id',prior->>'room_id','site'),tg_op,coalesce(ref,tg_table_name),diff);
 return null;
end $$;
revoke all on function lotus_private.record_activity() from public,anon,authenticated;
do $$declare target text;begin
 foreach target in array array['bookings','occupancy_rates','packages','rooms','room_showcases','room_content_links','site_content','property_policies','excursions','receipts','employee_access','reporting_settings','admin_ui_settings','admin_alert_settings','romance_products','romance_variants','romance_orders','romance_uploads'] loop
  if to_regclass('lotus_private.'||target) is not null then
   execute format('create trigger lotus_activity after insert or update or delete on lotus_private.%I for each row execute function lotus_private.record_activity()',target);
  end if;
 end loop;
end $$;
create function lotus_private.employee_dispatch(op text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare eid uuid;v_email text;v_name text;v_active boolean;seen bigint;maxid bigint;cursor bigint;result jsonb;
begin
 if op='eligible' then
  v_email:=lower(trim(d->>'email'));
  return jsonb_build_object('eligible',exists(select 1 from lotus_private.employee_access where email=v_email and active));
 end if;
 if not lotus_private.is_admin() then raise sqlstate 'PT403' using message='Somente o administrador pode gerenciar acessos e consultar o histórico.';end if;
 if op='save' then
  v_email:=lower(trim(lotus_private.text_value(d,'email',254)));v_name:=lotus_private.text_value(d,'name');
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise sqlstate 'PT400' using message='Informe um e-mail válido.';end if;
  if exists(select 1 from auth.users u join lotus_private.admin_users a on a.user_id=u.id where lower(u.email)=v_email) then raise sqlstate 'PT400' using message='Esta conta já é administradora.';end if;
  insert into lotus_private.employee_access(name,email,created_by) values(v_name,v_email,auth.uid());
 elsif op='active' then
  if jsonb_typeof(d->'active') is distinct from 'boolean' then raise sqlstate 'PT400' using message='Informe a situação do acesso.';end if;
  update lotus_private.employee_access set active=(d->>'active')::boolean,revision=revision+1 where id=(d->>'id')::uuid and revision=lotus_private.int_value(d,'revision');
  if not found then raise sqlstate 'PT409' using message='O acesso foi alterado. Atualize a lista.';end if;
 elsif op in ('audit','mark_read') then
  select coalesce(max(id),0) into maxid from lotus_private.activity_log;
  if op='mark_read' then
   seen:=least(maxid,greatest(0,(d->>'last_seen')::bigint));
   insert into lotus_private.activity_readers(user_id,last_seen) values(auth.uid(),seen) on conflict(user_id) do update set last_seen=greatest(activity_readers.last_seen,excluded.last_seen);
  end if;
  cursor:=nullif(d->>'before','')::bigint;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc),'[]') into result from (select * from lotus_private.activity_log where cursor is null or id<cursor order by id desc limit 50) a;
  return jsonb_build_object('events',result,'latest',maxid,'unread_count',(select count(*) from lotus_private.activity_log where id>coalesce((select last_seen from lotus_private.activity_readers where user_id=auth.uid()),0)));
 elsif op<>'read' then raise sqlstate 'PT404' using message='Operação não encontrada.';
 end if;
 return jsonb_build_object('employees',coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc) from lotus_private.employee_access e),'[]'));
exception when unique_violation then raise sqlstate 'PT409' using message='Este e-mail já está cadastrado. Ative o acesso existente.';
 when invalid_text_representation then raise sqlstate 'PT400' using message='Confira os dados informados.';
end $$;
revoke all on function lotus_private.employee_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function lotus_private.employee_dispatch(text,jsonb) to anon,authenticated;
create function public.lotus_employee_api(p_operation text,p_data jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$begin return lotus_private.employee_dispatch(p_operation,p_data);end $$;
revoke all on function public.lotus_employee_api(text,jsonb) from public;
grant execute on function public.lotus_employee_api(text,jsonb) to anon,authenticated;
-- Direct access is intentionally denied; authorized private RPCs remain the only entry points.
create policy lotus_no_direct_employee_access on lotus_private.employee_access as restrictive for all to anon,authenticated using(false) with check(false);
create policy lotus_no_direct_activity_log on lotus_private.activity_log as restrictive for all to anon,authenticated using(false) with check(false);
create policy lotus_no_direct_activity_readers on lotus_private.activity_readers as restrictive for all to anon,authenticated using(false) with check(false);
