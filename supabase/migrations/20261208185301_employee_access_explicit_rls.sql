-- Direct access is intentionally denied; authorized private RPCs remain the only entry points.
create policy lotus_no_direct_employee_access on lotus_private.employee_access as restrictive for all to anon,authenticated using(false) with check(false);
create policy lotus_no_direct_activity_log on lotus_private.activity_log as restrictive for all to anon,authenticated using(false) with check(false);
create policy lotus_no_direct_activity_readers on lotus_private.activity_readers as restrictive for all to anon,authenticated using(false) with check(false);
