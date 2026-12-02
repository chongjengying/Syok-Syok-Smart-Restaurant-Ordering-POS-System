begin;

-- Fail rather than reassign existing ownership if data needs reconciliation.
do $$
begin
 if exists(select 1 from public.company_owners o left join public.profiles p on p.id=o.user_id where p.id is null or p.company_id is distinct from o.company_id) then
  raise exception 'OWNER_COMPANY_RECONCILIATION_REQUIRED';
 end if;
 if exists(select 1 from public.company_onboarding_requests r left join public.company_owners o on o.company_id=r.company_id and o.user_id=r.user_id where r.company_id is not null and o.user_id is null) then
  raise exception 'ONBOARDING_OWNER_RECONCILIATION_REQUIRED';
 end if;
 if exists(select 1 from public.company_onboarding_requests r left join public.branches b on b.id=r.branch_id where r.branch_id is not null and (b.id is null or b.company_id is distinct from r.company_id)) then
  raise exception 'ONBOARDING_BRANCH_RECONCILIATION_REQUIRED';
 end if;
end $$;

alter table public.profiles add constraint profiles_id_company_unique unique(id,company_id);
alter table public.company_owners add constraint company_owners_company_user_unique unique(company_id,user_id);
alter table public.company_owners add constraint company_owners_profile_company_fk
 foreign key(user_id,company_id) references public.profiles(id,company_id) on update restrict on delete restrict;
alter table public.company_onboarding_requests add constraint onboarding_company_owner_fk
 foreign key(company_id,user_id) references public.company_owners(company_id,user_id) on update restrict on delete restrict;
alter table public.company_onboarding_requests add constraint onboarding_branch_company_fk
 foreign key(company_id,branch_id) references public.branches(company_id,id) on update restrict on delete restrict;

commit;
