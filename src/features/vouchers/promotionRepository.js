import { supabase } from '../../infrastructure/supabase/client';
export const listPromotions = () => supabase.from('promotions').select('*,targets:promotion_targets(*)').order('priority', { ascending: false }).order('created_at', { ascending: false });
export const fetchPromotionChoices = async () => {
 const [products,categories,branches]=await Promise.all([supabase.from('products').select('id,product_name').order('product_name'),supabase.from('categories').select('id,name').order('name'),supabase.from('branches').select('id,name').eq('status','ACTIVE').order('name')]);
 return {data:{products:products.data||[],categories:categories.data||[],branches:branches.data||[]},error:products.error||categories.error||branches.error};
};
export const savePromotion = promotion => supabase.rpc('save_admin_promotion',{p_id:promotion.id||null,p_payload:promotion,p_targets:promotion.targets||[],p_expected_updated_at:promotion.updated_at||null});
export const setPromotionStatus = (id,status,expectedUpdatedAt) => {
 if (!expectedUpdatedAt) return Promise.resolve({data:null,error:new Error('Refresh this promotion before changing its status.')});
 return supabase.from('promotions').update({status,updated_at:new Date().toISOString()}).eq('id',id).eq('updated_at',expectedUpdatedAt).select('id,status').single().then(result => result.error?.code === 'PGRST116' ? {data:null,error:new Error('Promotion changed or is no longer accessible. Refresh before retrying.')} : result);
};
export const deletePromotion = id => supabase.rpc('archive_promotion_admin',{p_promotion_id:id});
