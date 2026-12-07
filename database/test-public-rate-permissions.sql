-- Runs in a disposable database with actual caller roles, not the owner role.
set local role anon;
do $$
declare result jsonb;f text;
begin
 result:=public.lotus_rate_api('catalog','{}');
 assert jsonb_typeof(result->'rooms')='array','Anonymous catalog';
 for f in select unnest(array['terreo','superior']) loop
  result:=public.lotus_rate_api('availability',jsonb_build_object('start','2095-02-01','end','2095-02-03','floor',f,'guests',2,'party','[{"adults":2,"children_ages":[]}]'::jsonb));
  assert jsonb_typeof(result->'rooms')='array','Anonymous availability';
 end loop;
 begin perform public.lotus_rate_api('read','{}');raise exception 'Anonymous rates exposed';exception when sqlstate 'PT401' then null;end;
 begin perform public.lotus_rate_api('save','{"entries":[]}');raise exception 'Anonymous matrix accepted';exception when insufficient_privilege then null;end;
 begin perform public.lotus_rate_api('save','{"id":1,"revision":1,"active":false}');raise exception 'Anonymous toggle accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role authenticated;
do $$
begin
 assert jsonb_typeof(public.lotus_rate_api('catalog','{}')->'rooms')='array';
 begin perform public.lotus_rate_api('save','{"entries":[]}');raise exception 'Non-admin matrix accepted';exception when sqlstate 'PT401' then null;end;
 begin perform public.lotus_rate_api('save','{"id":1,"revision":1,"active":false}');raise exception 'Non-admin toggle accepted';exception when sqlstate 'PT401' then null;end;
end $$;
reset role;
