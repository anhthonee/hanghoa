-- Additive migration: registration intent and scoped approval. Existing signups
-- from main/tho remain unchanged when they omit the new metadata.
alter table public.app_users add column if not exists requested_manager_id uuid;

create or replace function public.hung_registration_managers()
returns table(user_id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select u.user_id, coalesce(nullif(trim(d.data->>'myName'),''),'Trưởng phòng')
  from public.app_users u
  join public.docs d on d.user_id=u.user_id and d.coll='settings' and d.id='main'
  where u.approved and not coalesce(u.rejected,false) and u.kind='staff'
    and d.data->>'role' in ('tpkd','gdkd')
    and nullif(trim(d.data->>'myName'),'') is not null
  order by 2,1
$$;
revoke all on function public.hung_registration_managers() from public;
grant execute on function public.hung_registration_managers() to anon,authenticated;

create or replace function public.hung_registration_capture()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare chosen uuid; raw text;
begin
  -- Metadata is registration intent only; never grants staff/admin privileges.
  if new.raw_user_meta_data->>'signup_kind'='client' then
    update public.app_users set kind='client', approved=true, rejected=false
    where user_id=new.id and not approved and not is_admin;
  elsif new.raw_user_meta_data->>'signup_kind'='staff' then
    raw:=new.raw_user_meta_data->>'signup_manager';
    if raw ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select m.user_id into chosen from public.hung_registration_managers() m where m.user_id=raw::uuid;
    end if;
    update public.app_users set requested_manager_id=chosen where user_id=new.id and not approved;
  end if;
  return new;
end $$;
revoke all on function public.hung_registration_capture() from public,anon,authenticated;
-- Alphabetical order: runs after existing on_auth_user_created trigger.
create trigger zz_hung_registration_capture after insert on auth.users
for each row execute function public.hung_registration_capture();

create or replace function public.hung_pending_staff()
returns table(user_id uuid,email text,created_at timestamptz, name text)
language sql stable security definer set search_path = ''
as $$
 select u.user_id,u.email,u.created_at,coalesce(a.raw_user_meta_data->>'full_name','')
 from public.app_users u join auth.users a on a.id=u.user_id
 where auth.uid() is not null and u.requested_manager_id=auth.uid()
 and u.kind='staff' and not u.approved and not coalesce(u.rejected,false)
 and exists(select 1 from public.hung_registration_managers() m where m.user_id=auth.uid())
 order by u.created_at
$$;
revoke all on function public.hung_pending_staff() from public,anon;
grant execute on function public.hung_pending_staff() to authenticated;

create or replace function public.hung_approve_staff(p_staff uuid,p_manager uuid default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare applicant public.app_users%rowtype; chosen uuid; is_web_admin boolean;
begin
  if auth.uid() is null or not public.is_staff() then raise exception 'not allowed'; end if;
  is_web_admin:=public.is_admin();
  select * into applicant from public.app_users where user_id=p_staff for update;
  if not found or applicant.approved or coalesce(applicant.rejected,false) or applicant.kind<>'staff' then raise exception 'not pending staff'; end if;
  if not is_web_admin then
    if applicant.requested_manager_id is distinct from auth.uid()
      or not exists(select 1 from public.hung_registration_managers() m where m.user_id=auth.uid())
      or (p_manager is not null and p_manager<>auth.uid()) then raise exception 'not allowed'; end if;
    chosen:=auth.uid();
  else
    chosen:=coalesce(p_manager,applicant.requested_manager_id);
  end if;
  if chosen is not null then
    if chosen=p_staff or not exists(select 1 from public.hung_registration_managers() m where m.user_id=chosen) then raise exception 'invalid manager'; end if;
    insert into public.team_links(manager_id,staff_id,manager_email,staff_email,status,kind,created_by)
      select u.user_id,p_staff,u.email,applicant.email,'active','nv',p_staff from public.app_users u where u.user_id=chosen
      on conflict(manager_id,staff_id) do update set status='active',kind='nv';
  end if;
  update public.app_users set approved=true,rejected=false,kind='staff',requested_manager_id=chosen where user_id=p_staff;
  return true;
end $$;
revoke all on function public.hung_approve_staff(uuid,uuid) from public,anon;
grant execute on function public.hung_approve_staff(uuid,uuid) to authenticated;

-- Employee may read only their own plan from managers with an active link.
create or replace function public.hung_assigned_targets(p_month text)
returns table(manager_id uuid, plan jsonb)
language sql stable security definer set search_path = ''
as $$
  select l.manager_id,
    jsonb_strip_nulls(jsonb_build_object('ds', r.data->'plan'->s.id->'ds',
      'tk',r.data->'plan'->s.id->'tk','a1',r.data->'plan'->s.id->'a1',
      'a2',r.data->'plan'->s.id->'a2','a3',r.data->'plan'->s.id->'a3'))
  from public.team_links l
  join public.docs s on s.user_id=l.manager_id and s.coll='staff' and s.data->>'uid'=auth.uid()::text
  join public.docs r on r.user_id=l.manager_id and r.coll='reports' and r.id=p_month
  where auth.uid() is not null and public.is_staff() and l.staff_id=auth.uid()
    and l.kind='nv' and l.status='active' and p_month ~ '^[0-9]{4}-[0-9]{2}$'
    and r.data->'plan'->s.id is not null
  order by l.created_at
$$;
revoke all on function public.hung_assigned_targets(text) from public,anon;
grant execute on function public.hung_assigned_targets(text) to authenticated;
