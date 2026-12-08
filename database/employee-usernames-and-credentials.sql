-- Auth owns password hashing. This table stores login identifiers, never passwords.
alter table lotus_private.employee_access add column username text unique;
alter table lotus_private.employee_access add column auth_user_id uuid unique references auth.users(id);
alter table lotus_private.employee_access add column password_changed_at timestamptz;
alter table lotus_private.employee_access add constraint lotus_employee_username check(username is null or (username ~ '^[a-z][a-z0-9._-]{2,39}$' and username not in ('admin','administrator','administrador','root','gerente')));
create function lotus_private.employee_credentials(op text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e lotus_private.employee_access;u auth.users;v_login text;v_email text;v_name text;actor_email text;
begin
 if not lotus_private.is_admin() then raise sqlstate 'PT403' using message='Somente o administrador pode criar usuários e redefinir senhas.';end if;
 if op in ('prepare','commit') then
  v_login:=lower(trim(d->>'username'));v_name:=lotus_private.text_value(d,'name');
  if v_login is null or v_login !~ '^[a-z][a-z0-9._-]{2,39}$' or v_login in ('admin','administrator','administrador','root','gerente') then raise sqlstate 'PT400' using message='Use um usuário de 3 a 40 caracteres, começando por uma letra, sem acentos ou espaços. Este nome não pode ser reservado à administração.';end if;
  v_email:=v_login||'@employees.flor-de-lotus.invalid';
  if exists(select 1 from lotus_private.employee_access where username=v_login or email=v_email) then raise sqlstate 'PT409' using message='Este usuário já está cadastrado. Escolha outro ou use o acesso existente.';end if;
  if op='prepare' then
   if exists(select 1 from auth.users where lower(email)=v_email) then raise sqlstate 'PT409' using message='Este usuário já existe. Escolha outro nome de usuário.';end if;
   select email into actor_email from auth.users where id=auth.uid();
   insert into lotus_private.activity_log(actor_id,actor_name,actor_email,actor_role,entity,record_id,operation,reference,changes)
   values(auth.uid(),coalesce(actor_email,'Administrador'),coalesce(actor_email,''),'admin','employee_access',v_login,'UPDATE','Funcionário '||v_name||' · usuário '||v_login,'{"login_requested":{"changed":true}}');
   return jsonb_build_object('email',v_email,'username',v_login);
  end if;
  select * into u from auth.users where id=(d->>'user_id')::uuid and lower(email)=v_email and email_confirmed_at is not null and deleted_at is null;
  if not found or exists(select 1 from lotus_private.admin_users where user_id=u.id) then raise sqlstate 'PT400' using message='Não foi possível vincular este usuário ao funcionário.';end if;
  insert into lotus_private.employee_access(name,email,username,auth_user_id,created_by,password_changed_at) values(v_name,v_email,v_login,u.id,auth.uid(),clock_timestamp()) returning * into e;
  return jsonb_build_object('id',e.id,'username',e.username,'name',e.name);
 elsif op in ('reset_target','reset_done') then
  select * into e from lotus_private.employee_access where id=(d->>'id')::uuid for update;
  if not found then raise sqlstate 'PT404' using message='Funcionário não encontrado. Atualize a lista.';end if;
  select * into u from auth.users where (id=e.auth_user_id or (e.auth_user_id is null and lower(email)=e.email)) and deleted_at is null;
  if not found then raise sqlstate 'PT409' using message='Este funcionário ainda não criou sua conta. Conclua o primeiro acesso antes de redefinir a senha.';end if;
  if exists(select 1 from lotus_private.admin_users where user_id=u.id) then raise sqlstate 'PT403' using message='O acesso do administrador não pode ser alterado como funcionário.';end if;
  if op='reset_target' then
   select email into actor_email from auth.users where id=auth.uid();
   insert into lotus_private.activity_log(actor_id,actor_name,actor_email,actor_role,entity,record_id,operation,reference,changes)
   values(auth.uid(),coalesce(actor_email,'Administrador'),coalesce(actor_email,''),'admin','employee_access',e.id::text,'UPDATE','Funcionário '||e.name||' · '||coalesce(e.username,e.email),'{"password_reset_requested":{"changed":true}}');
   return jsonb_build_object('user_id',u.id,'username',coalesce(e.username,e.email));
  end if;
  if u.id is distinct from (d->>'user_id')::uuid then raise sqlstate 'PT409' using message='O acesso foi alterado. Atualize a lista.';end if;
  -- Existing panel sessions must stop authorizing the employee after a reset.
  delete from auth.sessions where user_id=u.id;
  update lotus_private.employee_access set password_changed_at=clock_timestamp(),revision=revision+1 where id=e.id;
  return jsonb_build_object('ok',true);
 end if;
 raise sqlstate 'PT404' using message='Operação não encontrada.';
exception when unique_violation then raise sqlstate 'PT409' using message='Este usuário já existe. Escolha outro nome de usuário.';
 when invalid_text_representation then raise sqlstate 'PT400' using message='Confira os dados do funcionário.';
end $$;
revoke all on function lotus_private.employee_credentials(text,jsonb) from public,anon,authenticated;
grant execute on function lotus_private.employee_credentials(text,jsonb) to authenticated;
create function public.lotus_employee_credentials_api(p_operation text,p_data jsonb default '{}') returns jsonb
language plpgsql security invoker set search_path='' as $$begin return lotus_private.employee_credentials(p_operation,p_data);end $$;
revoke all on function public.lotus_employee_credentials_api(text,jsonb) from public,anon;
grant execute on function public.lotus_employee_credentials_api(text,jsonb) to authenticated;
-- Display a staff login instead of an internal Auth address in future activity.
do $$declare definition text;begin
 definition:=pg_get_functiondef('lotus_private.record_activity()'::regprocedure);
 definition:=replace(definition,'select u.email,coalesce(e.name,u.email)','select coalesce(e.username,u.email),coalesce(e.name,u.email)');
 definition:=replace(definition,$a$'email','name','title')$a$,$a$'email','name','title','username')$a$);
 definition:=replace(definition,$a$if diff='{}'::jsonb$a$,$a$if tg_table_name='employee_access' and coalesce(next->>'username',prior->>'username') is not null then diff:=diff-'email'-'auth_user_id';end if;
 if diff='{}'::jsonb$a$);
 execute definition;
end $$;
