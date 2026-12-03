begin;

-- Roles are company-owned catalog records, including administrator-created
-- custom roles. The obsolete five-name CHECK prevented valid staff creation.
-- Replace it with referential validation of the complete role identity.
-- Existing role synchronization, RLS, write guards and active-role checks stay
-- in force. Do not rewrite profile names or historical role assignments.
alter table public.roles
  add constraint roles_profile_identity_key unique (id, company_id, name);
alter table public.profiles
  add constraint profiles_company_role_identity_fkey
  foreign key (role_id, company_id, role_name)
  references public.roles (id, company_id, name)
  on update restrict on delete restrict;
alter table public.profiles drop constraint profiles_role_name_check;

commit;
