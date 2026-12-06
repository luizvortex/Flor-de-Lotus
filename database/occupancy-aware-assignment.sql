-- Administrative assignment follows the requested occupancy, not a larger room's spare beds.
-- This does not change public quotes, availability matching or any existing booking.
create or replace function lotus_private.assignment_category(r lotus_private.rooms,guests integer) returns text
language sql immutable security invoker set search_path='' as $$
 select case
  when guests not between 1 and 5 or r.capacity<guests or r.floor not in ('terreo','superior') then null
  when guests<=2 and r.capacity<=3 then case when r.floor='terreo' then 'duplo' else 'triplo' end
  when guests=3 and r.capacity=3 then case when r.floor='terreo' then 'triplo-standard' else 'triplo-superior' end
  when guests>=4 and r.capacity>=4 then case when r.floor='terreo' then 'familia' else 'familia-superior' end
  else null
 end;
$$;
revoke all on function lotus_private.assignment_category(lotus_private.rooms,integer) from public,anon,authenticated;

create or replace function lotus_private.assign_booking(d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b lotus_private.bookings;r lotus_private.rooms;rid bigint;bid bigint;category text;
begin
 if not lotus_private.is_admin() then raise sqlstate 'PT401' using message='Entre no painel para definir o quarto.';end if;
 bid:=lotus_private.int_value(d,'booking_id');rid:=lotus_private.int_value(d,'room_id');
 perform pg_advisory_xact_lock(hashtextextended('lotus.category.holds',0));
 select * into r from lotus_private.rooms where id=rid and active=1 for update;
 if not found then raise sqlstate 'PT400' using message='Selecione um quarto ativo.';end if;
 select * into b from lotus_private.bookings where id=bid for update;
 if not found or b.status not in ('pendente','confirmada') then raise sqlstate 'PT400' using message='Reserva indisponível para atribuição.';end if;
 -- guests includes every child, including children exempt from payment.
 category:=lotus_private.assignment_category(r,b.guests);
 if category is null then raise sqlstate 'PT400' using message='Escolha um quarto da categoria compatível com a quantidade de hóspedes do pedido.';end if;
 if exists(select 1 from lotus_private.bookings x where x.id<>bid and x.room_id=rid and x.status<>'cancelada' and daterange(x.start,x."end",'[)')&&daterange(b.start,b."end",'[)')) then
  raise sqlstate 'PT409' using message='Esse quarto não está disponível no período.';end if;
 -- The owner explicitly chooses the unit/floor. Preserve the original quote and dates.
 update lotus_private.bookings set room_id=rid,room_assigned=true,room_floor=r.floor,
  requested_category=case when b.requested_category is null then null else category end where id=bid;
 return jsonb_build_object('ok',true);
exception when exclusion_violation then raise sqlstate 'PT409' using message='Esse quarto acabou de ficar indisponível.';
end $$;
revoke all on function lotus_private.assign_booking(jsonb) from public,anon,authenticated;
grant execute on function lotus_private.assign_booking(jsonb) to authenticated;
