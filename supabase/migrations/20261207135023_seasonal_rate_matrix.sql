-- Atomic matrix save/delete using the existing validated tariff dispatch.
create or replace function lotus_private.rate_matrix_dispatch(op text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item jsonb;result jsonb;seen text[]:='{}';key text;f text;g integer;period_key text;first_period text;stored lotus_private.occupancy_rates;
begin
 if not lotus_private.is_admin() then raise sqlstate 'PT401' using message='Entre no painel para editar valores.';end if;
 if op not in ('save','delete') or jsonb_typeof(d->'entries') is distinct from 'array' then raise sqlstate 'PT400' using message='Confira a tabela de valores.';end if;
 if jsonb_array_length(d->'entries') not between 1 and 10 then raise sqlstate 'PT400' using message='Selecione de 1 a 10 valores para salvar.';end if;
 perform pg_advisory_xact_lock(hashtextextended('lotus.category.holds',0));
 for item in select value from jsonb_array_elements(d->'entries') loop
  f:=item->>'floor';g:=lotus_private.int_value(item,'guests',1,5);
  if f is null or f not in ('terreo','superior') then raise sqlstate 'PT400' using message='Selecione Standard ou Superior.';end if;
  key:=f||':'||g;
  if key=any(seen) then raise sqlstate 'PT400' using message='Há uma acomodação repetida na tabela.';end if;
  seen:=array_append(seen,key);
  if item->>'id' is not null then
   select * into stored from lotus_private.occupancy_rates where id=lotus_private.int_value(item,'id') for update;
   if not found or stored.floor<>f or stored.guests<>g then raise sqlstate 'PT409' using message='O preço foi alterado. Atualize o painel.';end if;
  end if;
  if op='delete' then
   if item->>'id' is null or stored.start is null then raise sqlstate 'PT400' using message='Somente valores de temporada podem ser excluídos pelo período.';end if;
   period_key:=stored.start::text||'/'||stored."end"::text;
  else
   period_key:=coalesce(item->>'start','base')||'/'||coalesce(item->>'end','base');
  end if;
  if first_period is null then first_period:=period_key;
  elsif first_period<>period_key then raise sqlstate 'PT400' using message='Todos os valores devem pertencer ao mesmo período.';end if;
  result:=lotus_private.rate_dispatch(op,item);
 end loop;
 return result;
end $$;
revoke all on function lotus_private.rate_matrix_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function lotus_private.rate_matrix_dispatch(text,jsonb) to authenticated;
create or replace function public.lotus_rate_api(p_operation text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
 select case when p_operation in ('save','delete') and p_data ? 'entries'
  then lotus_private.rate_matrix_dispatch(p_operation,p_data)
  else lotus_private.party_rate_dispatch(p_operation,p_data) end;
$$;
revoke all on function public.lotus_rate_api(text,jsonb) from public;
grant execute on function public.lotus_rate_api(text,jsonb) to anon,authenticated;
