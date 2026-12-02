begin;

alter table public.company_onboarding_requests drop constraint company_onboarding_requests_check;
alter table public.company_onboarding_requests add constraint company_onboarding_stage_check check (
  (company_id is null and branch_id is null and completed_at is null) or
  (company_id is not null and branch_id is null and completed_at is null) or
  (company_id is not null and branch_id is not null and completed_at is not null)
);

-- Ownership is a separate protected identity; ADMIN remains the operational
-- permission role until the legacy role checks are migrated comprehensively.
create table public.company_owners (
  company_id uuid primary key references public.companies(id) on delete restrict,
  user_id uuid unique not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
alter table public.company_owners enable row level security;
revoke all on public.company_owners from public,anon,authenticated;

create function public.is_company_owner() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.company_owners o join public.profiles p on p.id=o.user_id and p.company_id=o.company_id and p.status='ACTIVE' where o.user_id=auth.uid() and o.company_id=public.current_user_company_id())
$$;
revoke all on function public.is_company_owner() from public,anon;
grant execute on function public.is_company_owner() to authenticated;

create function public.guard_company_owner_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.company_owners where user_id=old.id) and not public.is_platform_administrator()
    and (tg_op='DELETE' or new.company_id is distinct from old.company_id or new.role_name is distinct from old.role_name or new.role_id is distinct from old.role_id or new.status is distinct from old.status)
 then raise exception 'COMPANY_OWNER_PROTECTED'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger company_owner_profile_guard before update or delete on public.profiles for each row execute function public.guard_company_owner_profile();
revoke all on function public.guard_company_owner_profile() from public,anon,authenticated;

-- Preserve the creator's ownership for companies created by the previous flow.
insert into public.company_owners(company_id,user_id)
select r.company_id,r.user_id from public.company_onboarding_requests r
join public.profiles p on p.id=r.user_id and p.company_id=r.company_id and p.role_name='ADMIN' and p.status='ACTIVE'
where r.completed_at is not null on conflict do nothing;

create or replace function public.get_company_onboarding_status() returns text
language sql stable security definer set search_path=public,auth as $$
 select case when u.id is null or coalesce(u.is_anonymous,false) then 'UNAVAILABLE'
   when r.user_id is null then 'UNAVAILABLE'
   when u.email_confirmed_at is null then 'EMAIL_UNVERIFIED'
   when u.banned_until > now() then 'UNAVAILABLE'
   when r.completed_at is not null then 'COMPLETE'
   when r.company_id is not null and exists(select 1 from public.company_owners o join public.profiles p on p.id=o.user_id and p.company_id=o.company_id and p.status='ACTIVE' where o.user_id=u.id and o.company_id=r.company_id) then 'BRANCH_PENDING'
   when r.company_id is not null then 'UNAVAILABLE'
   else 'PENDING' end
 from auth.users u left join public.company_onboarding_requests r on r.user_id=u.id where u.id=auth.uid()
$$;

create or replace function public.get_company_onboarding_draft() returns jsonb
language plpgsql stable security definer set search_path=public,auth as $$
declare result jsonb;
begin
 if public.get_company_onboarding_status() not in ('PENDING','BRANCH_PENDING') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select draft into result from public.company_onboarding_requests where user_id=auth.uid() and completed_at is null;
 if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if; return result;
end $$;

create or replace function public.save_company_onboarding_draft(p_draft jsonb) returns void
language plpgsql security definer set search_path=public,auth as $$
declare field text; entry jsonb;
begin
 if public.get_company_onboarding_status() not in ('PENDING','BRANCH_PENDING') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if jsonb_typeof(p_draft) is distinct from 'object' then raise exception 'INVALID_DRAFT'; end if;
 for field,entry in select key,value from jsonb_each(p_draft) loop
  if field not in ('companyName','companyCode','businessType','country','registrationNo','branchName','branchCode') or jsonb_typeof(entry)<>'string'
   or length(entry #>> '{}') > (case when field in ('companyCode','branchCode') then 30 else 120 end) then raise exception 'INVALID_DRAFT'; end if;
 end loop;
 update public.company_onboarding_requests set draft=p_draft where user_id=auth.uid() and completed_at is null;
 if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
end $$;

create function public.create_onboarding_company(p_name text,p_code text,p_business_type text,p_country text,p_registration_no text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare request public.company_onboarding_requests%rowtype; account auth.users%rowtype; company_key uuid; admin_role uuid; owner_name text; code text:=upper(btrim(coalesce(p_code,''))); currency text; zone text;
begin
 if public.get_company_onboarding_status() not in ('PENDING','BRANCH_PENDING','COMPLETE') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select * into request from public.company_onboarding_requests where user_id=auth.uid() for update;
 if not found then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if request.company_id is not null then
  if not exists(select 1 from public.company_owners where company_id=request.company_id and user_id=auth.uid()) then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
  return jsonb_build_object('company_id',request.company_id);
 end if;
 select * into account from auth.users where id=auth.uid();
 if exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'MEMBERSHIP_ALREADY_EXISTS'; end if;
 owner_name:=btrim(coalesce(account.raw_user_meta_data->>'full_name',''));
 if length(owner_name) not between 1 and 120 or length(btrim(coalesce(p_name,''))) not between 1 and 120 or code !~ '^[A-Z0-9_-]{2,30}$'
 or p_business_type is null or p_business_type not in ('FOOD_BEVERAGE','RETAIL','SERVICES')
 or p_country is null or p_country not in ('Malaysia','Singapore','Thailand') or length(coalesce(p_registration_no,''))>120 then raise exception 'INVALID_COMPANY_INFORMATION'; end if;
 currency:=case p_country when 'Singapore' then 'SGD' when 'Thailand' then 'THB' else 'MYR' end;
 zone:=case p_country when 'Singapore' then 'Asia/Singapore' when 'Thailand' then 'Asia/Bangkok' else 'Asia/Kuala_Lumpur' end;
 insert into public.companies(code,name,business_type,country,registration_no,currency_code,timezone,tax_enabled,tax_type,default_tax_rate)
 values(code,btrim(p_name),p_business_type,p_country,nullif(btrim(p_registration_no),''),currency,zone,false,case p_country when 'Singapore' then 'GST_EXEMPT' when 'Thailand' then 'VAT_EXEMPT' else 'TAX_EXEMPT' end,0) returning id into company_key;
 select id into admin_role from public.roles where company_id=company_key and name='ADMIN' and scope='COMPANY' and is_active;
 if admin_role is null then raise exception 'ADMIN_ROLE_NOT_AVAILABLE'; end if;
 insert into public.profiles(id,company_id,role_id,role_name,name,username,email,password_hash,status)
 values(auth.uid(),company_key,admin_role,'ADMIN',owner_name,'owner_'||replace(auth.uid()::text,'-',''),account.email,'supabase_managed','ACTIVE');
 insert into public.company_owners(company_id,user_id) values(company_key,auth.uid());
 update public.company_onboarding_requests set company_id=company_key where user_id=auth.uid();
 insert into public.audit_logs(actor_id,actor_auth_user_id,company_id,action,entity_type,entity_id,metadata)
 values(auth.uid(),auth.uid(),company_key,'COMPANY_CREATED','COMPANY',company_key,jsonb_build_object('source','SELF_SERVICE','ownerId',auth.uid()));
 return jsonb_build_object('company_id',company_key);
exception when unique_violation then raise exception 'COMPANY_CODE_EXISTS';
end $$;

create function public.complete_onboarding_branch(p_name text,p_code text) returns jsonb
language plpgsql security definer set search_path=public,auth as $$
declare request public.company_onboarding_requests%rowtype; branch_key uuid; code text:=upper(btrim(coalesce(p_code,''))); company public.companies%rowtype;
begin
 if public.get_company_onboarding_status() not in ('BRANCH_PENDING','COMPLETE') then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 select * into request from public.company_onboarding_requests where user_id=auth.uid() for update;
 if not exists(select 1 from public.company_owners where company_id=request.company_id and user_id=auth.uid()) then raise exception 'ONBOARDING_NOT_AVAILABLE'; end if;
 if request.completed_at is not null then return jsonb_build_object('company_id',request.company_id,'branch_id',request.branch_id); end if;
 if length(btrim(coalesce(p_name,''))) not between 1 and 120 or code !~ '^[A-Z0-9_-]{2,30}$' then raise exception 'INVALID_BRANCH_INFORMATION'; end if;
 select * into company from public.companies where id=request.company_id and status='ACTIVE';
 if not found then raise exception 'COMPANY_NOT_AVAILABLE'; end if;
 insert into public.branches(company_id,code,name,currency_code,timezone,created_by) values(company.id,code,btrim(p_name),company.currency_code,company.timezone,auth.uid()) returning id into branch_key;
 perform set_config('app.admin_profile_write','allowed',true);
 update public.profiles set branch_id=branch_key where id=auth.uid() and company_id=company.id;
 update public.company_onboarding_requests set branch_id=branch_key,completed_at=now() where user_id=auth.uid();
 insert into public.audit_logs(actor_id,actor_auth_user_id,company_id,branch_id,action,entity_type,entity_id,metadata)
 values(auth.uid(),auth.uid(),company.id,branch_key,'BRANCH_CREATED','BRANCH',branch_key,jsonb_build_object('source','SELF_SERVICE'));
 return jsonb_build_object('company_id',company.id,'branch_id',branch_key);
exception when unique_violation then raise exception 'BRANCH_CODE_EXISTS';
end $$;

revoke all on function public.complete_company_onboarding(text,text,text,text) from public,anon,authenticated;
revoke all on function public.create_onboarding_company(text,text,text,text,text), public.complete_onboarding_branch(text,text) from public,anon;
grant execute on function public.create_onboarding_company(text,text,text,text,text), public.complete_onboarding_branch(text,text) to authenticated;
commit;
