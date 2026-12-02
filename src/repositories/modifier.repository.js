import { supabase } from '../infrastructure/supabase/client';
export const fetchModifiers = productId => supabase.from('product_option_groups').select('*,options:product_options(*)').eq('product_id',productId).order('sort_order').order('name');
export const persistModifier = (productId,group) => supabase.rpc('save_admin_modifier',{p_product_id:productId,p_group_id:group.id||null,p_payload:group,p_expected_updated_at:group.updated_at||null});
