begin;

-- Category names belong to a company. Keep same-company uniqueness while
-- allowing independent restaurants to use common names such as "Drinks".
alter table public.categories
  add constraint categories_company_name_key unique (company_id, name);
alter table public.categories drop constraint categories_name_key;

commit;
