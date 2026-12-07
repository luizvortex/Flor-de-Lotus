-- Plan only the selected branch: SQL CASE checks EXECUTE on every referenced
-- function, including administrative helpers unavailable to anonymous visitors.
-- Keep SECURITY INVOKER and all existing grants and administrator checks.
create or replace function public.lotus_rate_api(p_operation text,p_data jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 if p_operation in ('save','delete') and p_data ? 'entries' then
  return lotus_private.rate_matrix_dispatch(p_operation,p_data);
 elsif p_operation='save' and p_data ? 'active' and not (p_data ? 'amount') then
  return lotus_private.toggle_seasonal_rate(p_data);
 else
  return lotus_private.party_rate_dispatch(p_operation,p_data);
 end if;
end $$;
revoke all on function public.lotus_rate_api(text,jsonb) from public;
grant execute on function public.lotus_rate_api(text,jsonb) to anon,authenticated;
