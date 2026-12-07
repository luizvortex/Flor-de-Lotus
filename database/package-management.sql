-- Package controls without changing bookings, quoted totals or historical links.
create or replace function lotus_private.package_management_dispatch(op text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pid bigint;p lotus_private.packages;next_active integer;expected integer;
begin
 if not lotus_private.is_admin() then raise sqlstate 'PT401' using message='Entre no painel para gerenciar pacotes.';end if;
 if op not in ('active','delete') or op is null then raise sqlstate 'PT400' using message='Ação de pacote inválida.';end if;
 pid:=lotus_private.int_value(d,'id');expected:=lotus_private.int_value(d,'expected_active',0,1);
 select * into p from lotus_private.packages where id=pid for update;
 if not found then raise sqlstate 'PT404' using message='Pacote não encontrado. Atualize o painel.';end if;
 if p.active<>expected then raise sqlstate 'PT409' using message='A situação do pacote mudou. Atualize o painel antes de continuar.';end if;
 if op='active' then
  next_active:=lotus_private.int_value(d,'active',0,1);
  update lotus_private.packages set active=next_active where id=pid;
 else
  if exists(select 1 from lotus_private.bookings where package_id=pid) then
   raise sqlstate 'PT409' using message='Este pacote está vinculado a reservas. Para preservar o histórico, use Desativar pacote.';
  end if;
  delete from lotus_private.packages where id=pid;
 end if;
 return jsonb_build_object('ok',true,'id',pid);
exception when foreign_key_violation then raise sqlstate 'PT409' using message='Este pacote está vinculado a reservas. Para preservar o histórico, use Desativar pacote.';
end $$;
revoke all on function lotus_private.package_management_dispatch(text,jsonb) from public,anon,authenticated;
grant execute on function lotus_private.package_management_dispatch(text,jsonb) to authenticated;
create or replace function public.lotus_package_management_api(p_operation text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select lotus_private.package_management_dispatch(p_operation,p_data);$$;
revoke all on function public.lotus_package_management_api(text,jsonb) from public,anon,authenticated;
grant execute on function public.lotus_package_management_api(text,jsonb) to authenticated;
