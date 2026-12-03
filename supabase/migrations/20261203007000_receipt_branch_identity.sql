begin;
-- Resolve receipt identity from the order's actual company and branch.
do $migration$
declare
  definition text;
  original constant text := '''restaurant_info'', effective->''restaurant_info'',';
  replacement constant text := $patch$
   'restaurant_info', jsonb_build_object(
     'restaurantName',c.name,
     'name',c.name,
     'branchName',b.name,
     'branchCode',b.code,
     'registrationNumber',coalesce(b.registration_no,c.registration_no),
     'addressLine1',coalesce(b.address,c.address_line_1),
     'addressLine2',case when b.address is null then c.address_line_2 else null end,
     'city',c.city,'state',c.state,'postcode',c.postcode,'country',c.country,
     'phone',coalesce(b.phone,c.phone,c.contact_phone),
     'taxRegistrationNumber',coalesce(c.tax_registration_no,c.sst_registration_no)),
$patch$;
begin
 select pg_get_functiondef('public.issue_paid_order_receipt()'::regprocedure) into definition;
 if position(original in definition)=0 then raise exception 'Unexpected receipt snapshot identity; review required'; end if;
 execute replace(definition,original,replacement);

 select pg_get_functiondef('public.get_pos_display_settings()'::regprocedure) into definition;
 if position('''addressLine1'',c.address_line_1' in definition)=0
    or position('''phone'',coalesce(c.phone,c.contact_phone)' in definition)=0 then
   raise exception 'Unexpected POS display identity; review required';
 end if;
 definition:=replace(definition,'''addressLine1'',c.address_line_1', '''addressLine1'',coalesce(b.address,c.address_line_1)');
 definition:=replace(definition,'''addressLine2'',c.address_line_2', '''addressLine2'',case when b.address is null then c.address_line_2 else null end');
 definition:=replace(definition,'''phone'',coalesce(c.phone,c.contact_phone)', '''phone'',coalesce(b.phone,c.phone,c.contact_phone)');
 execute definition;
end $migration$;
commit;
